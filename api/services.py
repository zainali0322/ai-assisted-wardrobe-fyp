# services.py - bahar ki cheezein: Supabase (login check, DB, photos), Gemini, Open-Meteo (weather)
import json, os, time, uuid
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


def get_profile(uid):
    rows = _rest("GET", "profiles?id=eq.%s&select=*" % uid) or []
    return rows[0] if rows else None


def upsert_profile(uid, data):
    payload = {"id": uid, **data}
    rows = _rest("POST", "profiles", json=payload,
                 headers={"Prefer": "resolution=merge-duplicates,return=representation"}) or []
    return rows[0] if rows else payload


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
        # GEMINI_API_KEY environment se. 35s timeout taake multi-garment vision prompts slow network par na katen.
        _client_cache.append(genai.Client(http_options=types.HttpOptions(timeout=35000)))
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


def _generate(contents, config, budget=45.0):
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


def as_object(x):
    """Gemini kabhi {...} deta hai, kabhi [{...}]. Hamesha ek dict wapas do (khali ho sakta hai)."""
    if isinstance(x, dict):
        return x
    if isinstance(x, list):
        return next((i for i in x if isinstance(i, dict)), {})
    return {}


def as_list(x):
    """None -> [], "blue" -> ["blue"], list -> list."""
    if isinstance(x, list):
        return x
    if x is None or x == "":
        return []
    return [x]


def as_string_list(x):
    """explain() ke liye: ["line", ...] chahiye, chahe Gemini {"why": [...]} ya [{"why": "..."}] de."""
    if isinstance(x, dict):
        x = next((v for v in x.values() if isinstance(v, list)), [])
    out = []
    for item in as_list(x):
        if isinstance(item, dict):
            item = next((v for v in item.values() if isinstance(v, str)), "")
        out.append(str(item))
    return out


def embed_texts(texts, task):
    """Texts ko vectors banao (task: RETRIEVAL_DOCUMENT ya RETRIEVAL_QUERY)."""
    res = _client().models.embed_content(
        model=EMBED_MODEL, contents=texts,
        config=types.EmbedContentConfig(task_type=task, output_dimensionality=768))
    return [list(e.values) for e in res.embeddings]


def tag_garment(data, mime):
    """Photo se tags nikalo. Fail ho to khali tags, user app mein khud theek karega."""
    default = {"category": "unknown", "colors": [], "pattern": "other",
               "formality": 2, "seasons": [], "box": None, "is_clothing": True}
    try:
        prompt = ('Look at this photo and answer with JSON only: {"is_clothing": true or false, '
                  '"category": one word from: shirt, t-shirt, polo, kurta, kameez, blouse, sweater, hoodie, jacket, coat, '
                  'blazer, cardigan, jeans, trousers, pants, chinos, joggers, cargo pants, leggings, shalwar, skirt, '
                  'shorts, dress, suit, shoes, sneakers, sandals, heels, boots (use the MOST SPECIFIC word: "pants" for '
                  'casual cotton pants, "trousers" only for formal dress trousers), '
                  '"colors": ["main colour first"], "pattern": "solid|striped|checked|printed|other", '
                  '"formality": 1-5, "seasons": ["spring","summer","autumn","winter"], '
                  '"box": [ymin, xmin, ymax, xmax]}. "is_clothing" is true only if the main object is a piece of '
                  'clothing or footwear. "box" is that single main garment, each number from 0 to 1000 '
                  '(fraction of the image height / width x 1000).')
        res = _generate([types.Part.from_bytes(data=data, mime_type=mime), prompt],
                        types.GenerateContentConfig(response_mime_type="application/json"))
        t = as_object(json.loads(res.text))
        if not t:
            raise ValueError("Gemini returned no usable object: " + res.text[:120])
        box = as_list(t.get("box"))
        return {
            "category": str(t.get("category") or "unknown").lower()[:30],
            "colors": [str(c).lower() for c in as_list(t.get("colors"))][:3],
            "pattern": t.get("pattern") if t.get("pattern") in PATTERNS else "other",
            "formality": max(1, min(5, int(t.get("formality") or 2))),
            "seasons": [s for s in as_list(t.get("seasons")) if s in SEASONS],
            "box": box if len(box) == 4 else None,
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
        out = as_string_list(llm_json(prompt))
        return out[:len(outfits)] if len(out) >= len(outfits) else fallback
    except Exception as e:
        log_err("gemini explain failed", e)
        return fallback


# ---------- Weather (Open-Meteo) ----------
GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"


def get_weather(city, iso_datetime=None, lat=None, lon=None):
    """Open-Meteo se mausam. Hamesha dict deta hai. "ok": False ho to default 25 C aur wajah terminal mein.
    iso_datetime=None ka matlab "aaj" (us shehar ke apne waqt ke hisab se)."""
    if lat is None or lon is None:
        parsed_place, parsed_lat, parsed_lon = parse_location_input(city, fallback_city="")
        if parsed_lat is not None and parsed_lon is not None:
            city, lat, lon = parsed_place, parsed_lat, parsed_lon
    place = (city or "").strip() or "Lahore"
    default = {"temp": 25.0, "tmax": 25.0, "tmin": 25.0, "rain": 0, "code": None,
               "condition": "Weather unavailable", "summary": "%s \u00b7 Weather unavailable" % place,
               "ok": False, "place": city}
    try:
        if lat is not None and lon is not None:
            geo_lat, geo_lon = lat, lon
            place_name = place
        else:
            names = [n for n in dict.fromkeys([(city or "").strip(), (city or "").split(",")[0].strip()]) if n]
            geo = None
            for name in names:                                # "Lahore, Pakistan" na mile to sirf "Lahore"
                found = httpx.get(GEO_URL, params={"name": name, "count": 1, "language": "en"}, timeout=8).json()
                if found.get("results"):
                    geo = found["results"][0]
                    break
            if not geo:
                raise ValueError("city not found: %r" % city)
            geo_lat, geo_lon = geo["latitude"], geo["longitude"]
            place_name = geo.get("name") or city
        params = {"latitude": geo_lat, "longitude": geo_lon, "timezone": "auto",
                  "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code"}
        if iso_datetime:
            params.update({"start_date": iso_datetime[:10], "end_date": iso_datetime[:10]})
        else:
            params["forecast_days"] = 1
        data = httpx.get(FORECAST_URL, params=params, timeout=8).json()
        if "daily" not in data:                           # jaise 16 din se aage ya guzri hui tarikh
            raise ValueError("no forecast: " + str(data)[:150])
        d = data["daily"]
        tmax, tmin = float(d["temperature_2m_max"][0]), float(d["temperature_2m_min"][0])
        temp = (tmax + tmin) / 2
        rain = int(d["precipitation_probability_max"][0] or 0)
        codes = d.get("weather_code") or []
        code = int(codes[0]) if codes and codes[0] is not None else None
        condition = describe_weather(temp, rain, code)
        summary = "%s \u00b7 %s \u00b7 %d-%d\u00b0C" % (place_name, condition, round(tmin), round(tmax))
        return {"temp": temp, "tmax": tmax, "tmin": tmin, "rain": rain,
                "code": code, "condition": condition, "summary": summary,
                "ok": True, "place": place_name}
    except Exception as e:
        log_err("weather failed for %r (assuming 25 C)" % city, e)
        return default


def weather_text(w):
    """Insaan ke padhne wali line, jaise "Lahore: Partly cloudy, high 20 C, low 9 C, rain chance 10%"."""
    if not w:
        return "not given"
    if not w.get("ok", True):
        return "Weather could not be loaded (assumed %d C)" % round(w.get("temp", 25))
    hi, lo = w.get("tmax"), w.get("tmin")
    temp = "high %d C, low %d C" % (round(hi), round(lo)) if hi is not None and lo is not None else "%d C" % round(w["temp"])
    place = "%s: " % w["place"] if w.get("place") else ""
    cond = "%s, " % w["condition"] if w.get("condition") else ""
    return "%s%s%s, rain chance %d%%" % (place, cond, temp, w.get("rain", 0))


def row_to_garment(r):
    return {"id": r["id"], "imageUrl": r["image_url"], "category": r["category"],
            "colors": r["colors"], "pattern": r["pattern"], "formality": r["formality"],
            "seasons": r["seasons"], "isAvailable": r["is_available"],
            "userVerified": r["user_verified"]}
# ---------- Extended Features: Multi-Garment, Weather Status & Try-On ----------
import re
import tempfile
from io import BytesIO
from PIL import Image

MULTI_GARMENT_PROMPT = (
    'Analyze this image for a wardrobe app. Return JSON only: '
    '{"is_clothing": true or false, "reason": "short reason if false", '
    '"items": [{"category": "shirt|t-shirt|polo|kurta|kameez|blouse|sweater|hoodie|jacket|coat|'
    'blazer|cardigan|jeans|trousers|pants|chinos|joggers|cargo pants|leggings|shalwar|skirt|'
    'shorts|dress|suit|shoes|sneakers|sandals|heels|boots", '
    '"colors": ["main colour first"], "pattern": "solid|striped|checked|printed|other", '
    '"formality": 1-5, "seasons": ["spring","summer","autumn","winter"], '
    '"box": [ymin, xmin, ymax, xmax]}]}. '
    'Set "is_clothing": false for cats, dogs, cups, pots, furniture, food, or non-wearable objects. '
    'If a person wears multiple items (e.g., shirt + pants), include each one in "items" with its own 0-1000 box.'
)

WEATHER_CONDITIONS = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Fog",
    51: "Light drizzle",
    53: "Drizzle",
    55: "Heavy drizzle",
    61: "Light rain",
    63: "Rain",
    65: "Heavy rain",
    71: "Light snow",
    80: "Rain showers",
    81: "Rain showers",
    82: "Heavy rain showers",
    95: "Thunderstorm",
}


def describe_weather(temp_c, rain_prob=0, code=None):
    """Human-readable status like 'Partly cloudy (35% rain chance)' or 'Rain'."""
    rain = rain_prob or 0
    if code in WEATHER_CONDITIONS:
        label = WEATHER_CONDITIONS[code]
    elif rain >= 60:
        label = "Rain likely"
    elif rain >= 30:
        label = "Chance of rain"
    elif temp_c >= 34:
        label = "Hot and sunny"
    elif temp_c <= 14:
        label = "Chilly"
    else:
        label = "Pleasant"

    if rain >= 30 and not any(w in label.lower() for w in ("rain", "drizzle", "shower", "thunder")):
        return f"{label} ({rain}% rain chance)"
    return label


_COORD_RE = re.compile(r"^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$")
_GMAPS_AT_RE = re.compile(r"@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)")
_GMAPS_Q_RE = re.compile(r"[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)")
_GMAPS_3D4D_RE = re.compile(r"!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)")


def parse_location_input(raw_value, fallback_city="Lahore"):
    """Accepts a city name, 'lat,lon', or a Google Maps URL and returns (city, lat, lon)."""
    text = (raw_value or "").strip()
    if not text:
        return fallback_city, None, None

    m = _COORD_RE.match(text)
    if m:
        lat, lon = float(m.group(1)), float(m.group(2))
        return f"{lat:.4f}, {lon:.4f}", lat, lon

    for pat in (_GMAPS_AT_RE, _GMAPS_Q_RE, _GMAPS_3D4D_RE):
        gm = pat.search(text)
        if gm:
            lat, lon = float(gm.group(1)), float(gm.group(2))
            return f"{lat:.4f}, {lon:.4f}", lat, lon

    return text, None, None


def extract_city_from_prompt(prompt, fallback_city="Lahore"):
    """Extract destination city from text like 'Kal Islamabad ja raha hoon'."""
    if not prompt or not prompt.strip():
        return fallback_city
    patterns = [
        r"(?i:\b(?:going to|visiting|trip to|traveling to|travelling to|flying to|heading to))\s+([A-Z][a-zA-Z]{2,20})\b",
        r"\b([A-Z][a-zA-Z]{2,20})\s+(?i:ja raha|ja rahi|jana|jaungi|jaunga|ka mausam|ka weather|mein)\b",
    ]
    skip = {"today", "tomorrow", "tonight", "kal", "aaj", "kya", "the", "office", "university",
            "party", "wedding", "shaadi", "winter", "summer", "spring", "autumn"}
    for pat in patterns:
        m = re.search(pat, prompt)
        if m:
            cand = m.group(1).strip()
            if cand.lower() not in skip:
                return cand
    return fallback_city


def get_live_weather(city="Lahore", lat=None, lon=None):
    """Fetch current weather + human-readable condition for city or GPS coordinates."""
    place_name = (city or "Lahore").strip()
    try:
        with httpx.Client(timeout=8.0) as client:
            if lat is None or lon is None:
                geo = client.get(
                    GEO_URL,
                    params={"name": place_name, "count": 1, "language": "en"},
                ).json()
                results = geo.get("results") or []
                if not results:
                    raise ValueError(f"city not found: {place_name!r}")
                lat = results[0]["latitude"]
                lon = results[0]["longitude"]
                place_name = results[0].get("name") or place_name

            fc = client.get(
                FORECAST_URL,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "current": "temperature_2m,weather_code,precipitation_probability",
                    "timezone": "auto",
                    "forecast_days": 1,
                },
            ).json()
            cur = fc.get("current") or {}
            temp = round(float(cur.get("temperature_2m", 25.0)), 1)
            code = cur.get("weather_code")
            rain = int(cur.get("precipitation_probability") or 0)
            condition = describe_weather(temp, rain, code)
            return {
                "city": place_name,
                "temp": temp,
                "rain": rain,
                "weather_code": code,
                "condition": condition,
                "ok": True,
                "summary": f"{place_name}: {temp}°C · {condition}",
            }
    except Exception as e:
        log_err(f"live weather failed for {place_name!r}", e)
        return {
            "city": place_name,
            "temp": 25.0,
            "rain": 0,
            "weather_code": 2,
            "condition": "Cloudy outside",
            "ok": False,
            "summary": f"{place_name}: 25°C · Cloudy outside",
        }


def _prep_vision_bytes(data: bytes, max_dim: int = 768, quality: int = 78) -> bytes:
    img = Image.open(BytesIO(data)).convert("RGB")
    w, h = img.size
    scale = min(1.0, max_dim / float(max(w, h)))
    if scale < 1.0:
        img = img.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def analyze_garment_image(data, mime="image/jpeg"):
    """Rejects non-clothing images and returns list of detected garments + cropped bytes."""
    import imaging
    photo = imaging.normalize(data)
    if photo is None:
        return {"is_clothing": False, "reason": "Unsupported or corrupted image.", "items": []}
    try:
        vision_bytes = _prep_vision_bytes(photo)
        res = _generate(
            [types.Part.from_bytes(data=vision_bytes, mime_type="image/jpeg"), MULTI_GARMENT_PROMPT],
            types.GenerateContentConfig(response_mime_type="application/json"),
            budget=45.0,
        )
        parsed = as_object(json.loads(res.text))
        if not parsed:
            raise ValueError("Gemini returned empty object")

        if parsed.get("is_clothing") is False:
            return {
                "is_clothing": False,
                "reason": parsed.get("reason") or "This does not look like clothing.",
                "items": [],
            }

        raw_items = as_list(parsed.get("items"))
        items = []

        for raw in raw_items:
            d = as_object(raw)
            if not d:
                continue
            box = d.get("box")
            item_bytes = imaging.crop_to_box(photo, box)
            items.append({
                "category": str(d.get("category") or "unknown").lower()[:30],
                "colors": [str(c).lower() for c in as_list(d.get("colors"))][:3],
                "pattern": d.get("pattern") if d.get("pattern") in PATTERNS else "other",
                "formality": max(1, min(5, int(d.get("formality") or 2))),
                "seasons": [s for s in as_list(d.get("seasons")) if s in SEASONS],
                "box": box if isinstance(box, list) and len(box) == 4 else None,
                "image_bytes": item_bytes,
            })

        if not items:
            items.append({
                "category": "unknown",
                "colors": [],
                "pattern": "other",
                "formality": 2,
                "seasons": [],
                "box": None,
                "image_bytes": photo,
            })

        return {"is_clothing": True, "reason": "", "items": items}
    except Exception as e:
        log_err("analyze_garment_image failed", e)
        return {
            "is_clothing": True,
            "reason": "",
            "items": [{
                "category": "unknown",
                "colors": [],
                "pattern": "other",
                "formality": 2,
                "seasons": [],
                "box": None,
                "image_bytes": photo,
            }],
        }

IMAGE_GEN_MODELS = [
    m.strip()
    for m in os.environ.get(
        "IMAGE_GEN_MODELS",
        "gemini-2.5-flash-image",
    ).split(",")
    if m.strip()
]

def _extract_image_bytes(res) -> bytes | None:
    """Gemini response candidates se generated image bytes nikalta hai."""
    for cand in getattr(res, "candidates", None) or []:
        content = getattr(cand, "content", None)
        for part in getattr(content, "parts", None) or []:
            inline = getattr(part, "inline_data", None)
            if inline and getattr(inline, "data", None):
                raw = inline.data
                if isinstance(raw, (bytes, bytearray)):
                    return bytes(raw)
                if isinstance(raw, str):
                    import base64
                    return base64.b64decode(raw)
    return None


def _run_gemini_tryon(person_bytes: bytes, garment_list: list[bytes]) -> bytes:
    """Free Gemini API se single ya complete outfit try-on image generate karta hai."""
    person_small = _prep_vision_bytes(person_bytes, max_dim=896, quality=85)
    garment_parts = [
        types.Part.from_bytes(
            data=_prep_vision_bytes(g, max_dim=768, quality=82),
            mime_type="image/jpeg",
        )
        for g in garment_list[:3]
    ]

    item_desc = (
        "this clothing item"
        if len(garment_parts) == 1
        else f"all {len(garment_parts)} clothing items together as a complete outfit"
    )
    prompt = (
        f"Generate a realistic virtual try-on photo of the exact same person from the first image "
        f"wearing {item_desc} shown in the following garment image(s). "
        f"Keep the person's face, skin tone, hair, body pose, and background completely unchanged. "
        f"Fit the garment(s) naturally with realistic fabric folds, shadows, and lighting. "
        f"Output only the edited photo."
    )

    contents = [types.Part.from_bytes(data=person_small, mime_type="image/jpeg"), *garment_parts, prompt]
    last_err = None
    for model in IMAGE_GEN_MODELS:
        try:
            res = _client().models.generate_content(
                model=model,
                contents=contents,
                config=types.GenerateContentConfig(response_modalities=["IMAGE"]),
            )
            img_bytes = _extract_image_bytes(res)
            if img_bytes:
                return img_bytes
            last_err = RuntimeError(f"{model} returned no image bytes")
        except Exception as e:
            last_err = e
            log_err(f"gemini try-on model {model} failed", e)
    raise last_err or RuntimeError("Gemini image generation failed")


def _run_hf_kolors_tryon(person_bytes: bytes, garment_bytes: bytes) -> bytes:
    """Fallback: Free Hugging Face Kolors Space via gradio_client."""
    from gradio_client import Client, handle_file

    hf_token = os.environ.get("HF_TOKEN") or None
    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as pf, \
         tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as gf:
        pf.write(person_bytes)
        gf.write(garment_bytes)
        person_path, garment_path = pf.name, gf.name

    try:
        client = Client("Kwai-Kolors/Kolors-Virtual-Try-On", hf_token=hf_token)
        result = client.predict(
            person_img=handle_file(person_path),
            garment_img=handle_file(garment_path),
            seed=42,
            randomize_seed=True,
            api_name="/tryon",
        )
        out_path = result[0] if isinstance(result, (list, tuple)) else result
        with open(out_path, "rb") as f:
            return f.read()
    finally:
        for p in (person_path, garment_path):
            if os.path.exists(p):
                os.remove(p)


def run_free_photo_tryon(person_bytes: bytes, garment_list: list[bytes]) -> bytes:
    """Primary: Gemini free image try-on (supports full outfit in 1 call). Fallback: HF Kolors."""
    try:
        return _run_gemini_tryon(person_bytes, garment_list)
    except Exception as gemini_err:
        log_err("falling back from Gemini try-on to HF Kolors", gemini_err)
        current = person_bytes
        for g_bytes in garment_list[:3]:
            current = _run_hf_kolors_tryon(current, g_bytes)
        return current