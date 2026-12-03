# services.py - bahar ki cheezein: Supabase (login check, DB, photos), Gemini, Open-Meteo (weather)
from io import BytesIO
import json, os, time, uuid
from PIL import Image
import httpx
from google import genai
from google.genai import types

SB_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SB_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")      # SIRF server pe, app mein kabhi nahi
# Gemini model names change (the 2.5 models now answer 404). GEN_MODELS is tried in order; a model that answers
# 404 is skipped from then on, and a busy one (503) just hands over to the next. Override in .env / Render:
#   GEN_MODELS=gemini-3.5-flash-lite,gemini-3.5-flash       (note the name: GEN_MODELS, not GEMINI_MODEL)
GEN_MODELS = [m.strip() for m in os.environ.get(
    "GEN_MODELS", os.environ.get("GEN_MODEL", "gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.6-flash")
).split(",") if m.strip()]
EMBED_MODEL = os.environ.get("EMBED_MODEL", "gemini-embedding-001")
BUCKET = "garments"


def _auth_headers():
    """Naye Supabase keys (sb_secret_...) JWT nahi hain: sirf apikey header. Purani service_role key: dono."""
    if SB_KEY.startswith("sb_"):
        return {"apikey": SB_KEY}
    return {"apikey": SB_KEY, "Authorization": "Bearer " + SB_KEY}


HDR = _auth_headers()
LIST_COLS = ("id,image_url,storage_path,category,colors,pattern,formality,seasons,"
             "is_available,user_verified,created_at")
PATTERNS = {"solid", "striped", "checked", "printed", "other"}
SEASONS = {"spring", "summer", "autumn", "winter"}


# ---------- Login check ----------
_tokens = {}                                             # token -> (user_id, expiry)


def verify_token(token):
    """App ka Supabase login token check karo, user id wapas do. 5 minute cache."""
    now = time.time()
    hit = _tokens.get(token)
    if hit and hit[1] > now:
        return hit[0]
    r = httpx.get(SB_URL + "/auth/v1/user", timeout=8,
                  headers={"apikey": SB_KEY, "Authorization": "Bearer " + token})
    if r.status_code != 200:
        raise ValueError("bad token")
    uid = r.json()["id"]
    if len(_tokens) > 500:
        _tokens.clear()
    _tokens[token] = (uid, now + 300)
    return uid


# ---------- Supabase (REST, HTTPS) ----------
def _rest(method, path, **kw):
    r = httpx.request(method, SB_URL + "/rest/v1/" + path,
                      headers={**HDR, **kw.pop("headers", {})}, timeout=10, **kw)
    r.raise_for_status()
    return r.json() if r.content else None


def db_ping():
    _rest("GET", "garments?select=id&limit=1")           # Supabase ko "active" rakhta hai


def list_rows(uid, with_embedding=False):
    cols = LIST_COLS + (",embedding" if with_embedding else "")
    return _rest("GET", "garments?select=%s&user_id=eq.%s&order=created_at.desc" % (cols, uid))


def insert_row(row):
    return _rest("POST", "garments", json=row, headers={"Prefer": "return=representation"})[0]


def update_row(uid, gid, patch):
    rows = _rest("PATCH", "garments?id=eq.%s&user_id=eq.%s" % (gid, uid), json=patch,
                 headers={"Prefer": "return=representation"})
    return rows[0] if rows else None


def delete_rows(uid, gid=None):
    q = "garments?user_id=eq.%s" % uid + ("&id=eq.%s" % gid if gid else "")
    rows = _rest("DELETE", q, headers={"Prefer": "return=representation"}) or []
    paths = [r["storage_path"] for r in rows if r.get("storage_path")]
    if paths:                                            # photos bhi hatao (best effort)
        try:
            httpx.request("DELETE", SB_URL + "/storage/v1/object/" + BUCKET, headers=HDR,
                          json={"prefixes": paths}, timeout=10)
        except Exception as e:
            log_err("could not delete photo files (row already deleted)", e)
    return len(rows)


def upload_image(uid, data, mime):
    path = "%s/%s.jpg" % (uid, uuid.uuid4())
    r = httpx.post(SB_URL + "/storage/v1/object/%s/%s" % (BUCKET, path),
                   headers={**HDR, "Content-Type": mime}, content=data, timeout=20)
    r.raise_for_status()
    return path, SB_URL + "/storage/v1/object/public/%s/%s" % (BUCKET, path)


def list_saved(uid):
    return _rest("GET", "saved_outfits?user_id=eq.%s&order=created_at.desc" % uid)


def insert_saved(row):
    return _rest("POST", "saved_outfits", json=row, headers={"Prefer": "return=representation"})[0]


def delete_saved(uid, sid):
    rows = _rest("DELETE", "saved_outfits?id=eq.%s&user_id=eq.%s" % (sid, uid),
                 headers={"Prefer": "return=representation"}) or []
    return len(rows)


def delete_account(uid):
    """Play Store ke liye: user ka sab data aur login account hata do."""
    delete_rows(uid)
    _rest("DELETE", "saved_outfits?user_id=eq.%s" % uid)
    r = httpx.delete(SB_URL + "/auth/v1/admin/users/" + uid, headers=HDR, timeout=10)
    r.raise_for_status()


# ---------- Gemini ----------
_client_cache = []


def _client():
    """EK hi Gemini client banao aur sambhal ke rakho.
    Pehle har call pe naya Client banta tha jo turant garbage ho kar band ho jata tha, aur request fail hoti thi
    ("Cannot send a request, as the client has been closed"). Isi wajah se AI kabhi chala hi nahi."""
    if not _client_cache:
        # GEMINI_API_KEY environment se. 20 second ki had: Gemini atak jaye to request latak kar nahi rehti.
        _client_cache.append(genai.Client(http_options=types.HttpOptions(timeout=20000)))
    return _client_cache[0]


def log_err(where, e):
    """Server ke terminal mein asli wajah likho (pehle ye errors chup chap nigal liye jate the)."""
    print("   [!] %s: %s" % (where, repr(e)[:400]), flush=True)


_good_model = {"name": None}
_dead_models = set()          # jin models ne 404 diya: is server run mein dobara nahi poochte


def _model_missing(e):
    text = str(e).lower()
    return getattr(e, "code", None) == 404 or "not_found" in text or "not found" in text or "no longer available" in text


def _busy(e):
    """Model mojood hai lekin abhi jawab nahi de sakta (high demand, quota, timeout): agla model try karo."""
    text = str(e).lower()
    return (getattr(e, "code", None) in (429, 500, 502, 503, 504)
            or any(w in text for w in ("unavailable", "high demand", "overloaded", "resource_exhausted",
                                       "timed out", "timeout", "readtimeout")))


def _generate(contents, config, budget=30.0):
    """generate_content with fallbacks. Order: last good model first, then GEN_MODELS.
    404 -> model skipped for good. 503/429/timeout -> next model; after the whole list, one more round."""
    started = time.time()
    order = ([_good_model["name"]] if _good_model["name"] else []) + [m for m in GEN_MODELS if m != _good_model["name"]]
    order = [m for m in order if m not in _dead_models] or list(GEN_MODELS)
    last = None
    for round_no in range(2):
        for model in order:
            if time.time() - started > budget:
                break
            try:
                res = _client().models.generate_content(model=model, contents=contents, config=config)
                _good_model["name"] = model
                return res
            except Exception as e:
                last = e
                if _model_missing(e):
                    _dead_models.add(model)
                    log_err("gemini model %s does not exist, skipping it from now on" % model, e)
                elif _busy(e):
                    log_err("gemini model %s is busy, trying the next one" % model, e)
                else:
                    raise
        if round_no == 0 and time.time() - started < budget:
            time.sleep(1.5)                            # thori der ruk kar poori list dobara
    raise last or RuntimeError("no Gemini model answered in time")


def llm_json(prompt):
    """Gemini se JSON jawab. Fail ho to exception, caller fallback sambhalta hai."""
    res = _generate(prompt, types.GenerateContentConfig(response_mime_type="application/json"))
    return json.loads(res.text)


def embed_texts(texts, task):
    """Texts ko vectors banao (task: RETRIEVAL_DOCUMENT ya RETRIEVAL_QUERY)."""
    res = _client().models.embed_content(
        model=EMBED_MODEL, contents=texts,
        config=types.EmbedContentConfig(task_type=task, output_dimensionality=768))
    return [list(e.values) for e in res.embeddings]


def _shrink_for_vision(data, mime, max_bytes=350_000):
    if len(data) <= max_bytes:
        return data, mime
    try:
        im = Image.open(BytesIO(data)).convert("RGB")
        im.thumbnail((1024, 1024))
        for q in (80, 65, 50):
            buf = BytesIO()
            im.save(buf, format="JPEG", quality=q, optimize=True)
            out = buf.getvalue()
            if len(out) <= max_bytes or q == 50:
                return out, "image/jpeg"
    except Exception:
        pass
    return data, mime


def tag_garment(data, mime):
    """Photo se tags nikalo. Fail ho to khali tags, user app mein khud theek karega."""
    default = {"category": "unknown", "colors": [], "pattern": "other",
               "formality": 2, "seasons": [], "box": None, "is_clothing": True}
    try:
        prompt = ('Look at this photo and answer with JSON only: {"is_clothing": true or false, '
                  '"category": "shirt|t-shirt|jeans|trousers|shoes|jacket|dress|kurta|...", '
                  '"colors": ["main colour first"], "pattern": "solid|striped|checked|printed|other", '
                  '"formality": 1-5, "seasons": ["spring","summer","autumn","winter"], '
                  '"box": [ymin, xmin, ymax, xmax]}. "is_clothing" is true only if the main object is a piece of '
                  'clothing or footwear. "box" is that single main garment, each number from 0 to 1000 '
                  '(fraction of the image height / width x 1000).')
        v_data, v_mime = _shrink_for_vision(data, mime)
        res = _generate([types.Part.from_bytes(data=v_data, mime_type=v_mime), prompt],
                        types.GenerateContentConfig(response_mime_type="application/json"))
        t = json.loads(res.text)
        if isinstance(t, list):
            t = next((item for item in t if isinstance(item, dict)), {})
        if not isinstance(t, dict):
            t = {}
        return {
            "category": str(t.get("category", "unknown")).lower()[:30],
            "colors": [str(c).lower() for c in t.get("colors", [])][:3],
            "pattern": t.get("pattern") if t.get("pattern") in PATTERNS else "other",
            "formality": max(1, min(5, int(t.get("formality", 2)))),
            "seasons": [s for s in t.get("seasons", []) if s in SEASONS],
            "box": t.get("box") if isinstance(t.get("box"), list) and len(t["box"]) == 4 else None,
            "is_clothing": t.get("is_clothing") is not False,
        }
    except Exception as e:
        log_err("gemini tagging failed (tags will be 'unknown')", e)
        return default


def explain(outfits, event, weather):
    """Har outfit ke liye 1 line Roman Urdu 'why'. Fail ho to template."""
    fallback = ["%s ke liye formality aur mausam dono match karte hain." % event] * len(outfits)
    try:
        brief = [[g["category"] + " (" + ",".join(g["colors"]) + ")" for g in o["items"]]
                 for o in outfits]
        prompt = ("Event: %s, mausam: %s. Har outfit ke liye 1 chhoti Roman Urdu line likho "
                  "ke ye kyun suit karta hai. Sirf JSON list of strings do, outfits ki tarteeb mein: %s"
                  % (event, weather, json.dumps(brief)))
        out = llm_json(prompt)
        return [str(x) for x in out][:len(outfits)] if len(out) >= len(outfits) else fallback
    except Exception as e:
        log_err("gemini explain failed", e)
        return fallback


# ---------- Weather (Open-Meteo) ----------
def get_weather(city, iso_datetime):
    try:
        geo = httpx.get("https://geocoding-api.open-meteo.com/v1/search",
                        params={"name": city, "count": 1}, timeout=5).json()["results"][0]
        day = iso_datetime[:10]
        w = httpx.get("https://api.open-meteo.com/v1/forecast", timeout=5, params={
            "latitude": geo["latitude"], "longitude": geo["longitude"], "timezone": "auto",
            "daily": "temperature_2m_max,precipitation_probability_max",
            "start_date": day, "end_date": day}).json()["daily"]
        return {"temp": float(w["temperature_2m_max"][0]),
                "rain": int(w["precipitation_probability_max"][0] or 0)}
    except Exception:
        return {"temp": 25.0, "rain": 0}                 # default, app crash nahi hogi


def row_to_garment(r):
    return {"id": r["id"], "imageUrl": r["image_url"], "category": r["category"],
            "colors": r["colors"], "pattern": r["pattern"], "formality": r["formality"],
            "seasons": r["seasons"], "isAvailable": r["is_available"],
            "userVerified": r["user_verified"]}
