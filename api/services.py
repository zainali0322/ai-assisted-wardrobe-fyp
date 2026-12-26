# services.py - Supabase (login check, DB, photos), Gemini, Open-Meteo (weather), Free Try-On
import base64
import concurrent.futures
import json
import os
import re
import tempfile
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import BytesIO

import httpx
from google import genai
from google.genai import types
from PIL import Image, ImageFilter, ImageOps

from fit_engine import build_outfit_fit_notes, build_tryon_fit_context

SB_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SB_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
GEN_MODELS = [
    m.strip()
    for m in os.environ.get(
        "GEN_MODELS",
        os.environ.get("GEN_MODEL", "gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.6-flash"),
    ).split(",")
    if m.strip()
]
EMBED_MODEL = os.environ.get("EMBED_MODEL", "gemini-embedding-001")
BUCKET = "garments"

GEMINI_KEYS = [
    k.strip()
    for k in (
        os.environ.get("GEMINI_API_KEY", ""),
        os.environ.get("GEMINI_API_KEY_2", ""),
        os.environ.get("GEMINI_API_KEY_3", ""),
    )
    if k.strip()
]


def _auth_headers():
    if SB_KEY.startswith("sb_"):
        return {"apikey": SB_KEY}
    return {"apikey": SB_KEY, "Authorization": "Bearer " + SB_KEY}


HDR = _auth_headers()
LIST_COLS = (
    "id,image_url,storage_path,category,colors,pattern,formality,seasons,size,"
    "is_available,user_verified,last_worn_at,created_at"
)
PATTERNS = {"solid", "striped", "checked", "printed", "other"}
SEASONS = {"spring", "summer", "autumn", "winter"}
FOOTWEAR_WORDS = (
    "shoe",
    "sneaker",
    "sandal",
    "heel",
    "boot",
    "loafer",
    "slipper",
    "khussa",
    "footwear",
    "chappal",
)
_BOTTOM_WORDS = (
    "pant",
    "pants",
    "trouser",
    "trousers",
    "jeans",
    "chino",
    "chinos",
    "jogger",
    "cargo",
    "short",
    "shorts",
    "skirt",
    "legging",
    "palazzo",
    "shalwar",
    "salwar",
    "pajama",
    "pyjama",
    "tights",
    "culotte",
)

# One-piece / full-length garments: they replace both top and bottom.
_FULL_WORDS = (
    "dress",
    "suit",
    "abaya",
    "burqa",
    "jilbab",
    "gown",
    "saree",
    "sari",
    "lehnga",
    "lehenga",
    "sherwani",
    "jumpsuit",
    "romper",
)
_TOP_WORDS = (
    "shirt",
    "t-shirt",
    "tshirt",
    "tee",
    "kurta",
    "hoodie",
    "jacket",
    "sweater",
    "top",
    "polo",
    "coat",
    "blouse",
    "kameez",
    "blazer",
    "cardigan",
    "tunic",
    "sweatshirt",
    "waistcoat",
)

_tokens = {}


def verify_token(token):
    now = time.time()
    hit = _tokens.get(token)
    if hit and hit[1] > now:
        return hit[0]
    r = httpx.get(
        SB_URL + "/auth/v1/user",
        timeout=8,
        headers={"apikey": SB_KEY, "Authorization": "Bearer " + token},
    )
    if r.status_code != 200:
        raise ValueError("bad token")
    uid = r.json()["id"]
    if len(_tokens) > 500:
        _tokens.clear()
    _tokens[token] = (uid, now + 300)
    return uid


def _rest(method, path, **kw):
    r = httpx.request(
        method,
        SB_URL + "/rest/v1/" + path,
        headers={**HDR, **kw.pop("headers", {})},
        timeout=10,
        **kw,
    )
    r.raise_for_status()
    return r.json() if r.content else None


def db_ping():
    _rest("GET", "garments?select=id&limit=1")


def list_rows(uid, with_embedding=False):
    cols = LIST_COLS + (",embedding" if with_embedding else "")
    return _rest("GET", "garments?select=%s&user_id=eq.%s&order=created_at.desc" % (cols, uid))


def insert_row(row):
    return _rest("POST", "garments", json=row, headers={"Prefer": "return=representation"})[0]


def update_row(uid, gid, patch):
    rows = _rest(
        "PATCH",
        "garments?id=eq.%s&user_id=eq.%s" % (gid, uid),
        json=patch,
        headers={"Prefer": "return=representation"},
    )
    return rows[0] if rows else None


def delete_rows(uid, gid=None):
    q = "garments?user_id=eq.%s" % uid + ("&id=eq.%s" % gid if gid else "")
    rows = _rest("DELETE", q, headers={"Prefer": "return=representation"}) or []
    paths = [r["storage_path"] for r in rows if r.get("storage_path")]
    if paths:
        try:
            httpx.request(
                "DELETE",
                SB_URL + "/storage/v1/object/" + BUCKET,
                headers=HDR,
                json={"prefixes": paths},
                timeout=10,
            )
        except Exception as e:
            log_err("could not delete photo files (row already deleted)", e)
    return len(rows)


def upload_image(uid, data, mime):
    path = "%s/%s.jpg" % (uid, uuid.uuid4())
    r = httpx.post(
        SB_URL + "/storage/v1/object/%s/%s" % (BUCKET, path),
        headers={**HDR, "Content-Type": mime},
        content=data,
        timeout=20,
    )
    r.raise_for_status()
    return path, SB_URL + "/storage/v1/object/public/%s/%s" % (BUCKET, path)


def list_saved(uid):
    return _rest("GET", "saved_outfits?user_id=eq.%s&order=created_at.desc" % uid)


def insert_saved(row):
    return _rest("POST", "saved_outfits", json=row, headers={"Prefer": "return=representation"})[0]


def delete_saved(uid, sid):
    rows = (
        _rest(
            "DELETE",
            "saved_outfits?id=eq.%s&user_id=eq.%s" % (sid, uid),
            headers={"Prefer": "return=representation"},
        )
        or []
    )
    return len(rows)


def mark_worn(uid: str, item_ids: list) -> int:
    """Insert wear log rows. Supabase trigger updates last_worn_at automatically."""
    rows = [{"item_id": i, "user_id": uid} for i in item_ids]
    res = _rest(
        "POST",
        "wear_logs",
        json=rows,
        headers={"Prefer": "return=representation"},
    )
    return len(res or [])


def days_since_worn(g: dict) -> int:
    """Kitne din se ye kapda nahi pehna gaya. None = kabhi nahi = 9999."""
    last = g.get("last_worn_at")
    if not last:
        return 9999
    try:
        dt = datetime.fromisoformat(str(last).replace("Z", "+00:00"))
        return max(0, (datetime.now(timezone.utc) - dt).days)
    except Exception:
        return 9999


def get_profile(uid):
    rows = _rest("GET", "profiles?id=eq.%s&select=*" % uid) or []
    return rows[0] if rows else None


def upsert_profile(uid, data):
    payload = {"id": uid, **data}
    rows = (
        _rest(
            "POST",
            "profiles",
            json=payload,
            headers={"Prefer": "resolution=merge-duplicates,return=representation"},
        )
        or []
    )
    return rows[0] if rows else payload


def delete_account(uid):
    delete_rows(uid)
    _rest("DELETE", "saved_outfits?user_id=eq.%s" % uid)
    r = httpx.delete(SB_URL + "/auth/v1/admin/users/" + uid, headers=HDR, timeout=10)
    r.raise_for_status()


_key_idx = 0
_client_cache = []


def _client(rotate: bool = False):
    global _key_idx
    if not GEMINI_KEYS:
        if not _client_cache:
            _client_cache.append(genai.Client(http_options=types.HttpOptions(timeout=35000)))
        return _client_cache[0]
    if rotate and len(GEMINI_KEYS) > 1:
        _key_idx = (_key_idx + 1) % len(GEMINI_KEYS)
        _client_cache.clear()
    if not _client_cache:
        _client_cache.append(
            genai.Client(
                api_key=GEMINI_KEYS[_key_idx],
                http_options=types.HttpOptions(timeout=35000),
            )
        )
    return _client_cache[0]


def log_err(where, e):
    print("   [!] %s: %s" % (where, repr(e)[:400]), flush=True)


_good_model = {"name": None}
_dead_models = set()


def _model_missing(e):
    text = str(e).lower()
    return (
        getattr(e, "code", None) == 404
        or "not_found" in text
        or "not found" in text
        or "no longer available" in text
    )


def _busy(e):
    text = str(e).lower()
    return (
        getattr(e, "code", None) in (429, 500, 502, 503, 504)
        or any(
            w in text
            for w in (
                "unavailable",
                "high demand",
                "overloaded",
                "resource_exhausted",
                "timed out",
                "timeout",
                "readtimeout",
            )
        )
    )


def _generate(contents, config, budget=45.0):
    started = time.time()
    order = ([_good_model["name"]] if _good_model["name"] else []) + [
        m for m in GEN_MODELS if m != _good_model["name"]
    ]
    order = [m for m in order if m not in _dead_models] or list(GEN_MODELS)
    last = None
    rounds = max(2, len(GEMINI_KEYS))
    for round_no in range(rounds):
        client = _client(rotate=(round_no > 0))
        for model in order:
            if time.time() - started > budget:
                break
            try:
                res = client.models.generate_content(
                    model=model, contents=contents, config=config
                )
                _good_model["name"] = model
                return res
            except Exception as e:
                last = e
                if _model_missing(e):
                    _dead_models.add(model)
                    log_err("gemini model %s does not exist, skipping it from now on" % model, e)
                elif _busy(e):
                    log_err(
                        "gemini model %s (key #%d) is busy, trying next"
                        % (model, _key_idx + 1),
                        e,
                    )
                else:
                    raise
        if round_no == 0 and len(GEMINI_KEYS) <= 1 and time.time() - started < budget:
            time.sleep(1.5)
    raise last or RuntimeError("no Gemini model answered in time")


def llm_json(prompt):
    res = _generate(prompt, types.GenerateContentConfig(response_mime_type="application/json"))
    return json.loads(res.text)


def validate_vton_person_photo(data: bytes) -> dict:
    """Check that the portrait is a full-body photo without a 2nd outer layer (chaddar, jacket, cap, etc.)."""
    prompt = (
        "Check if this photo is suitable for Virtual Try-On.\n"
        "Return JSON only:\n"
        '{"is_full_body": true or false, '
        '"has_outer_layer": true or false, '
        '"reason": "short clear message if invalid, else empty string"}\n'
        "Rules:\n"
        "- is_full_body is false if the photo is a close-up selfie, waist-up only, sitting curled up, or no person is visible.\n"
        "- has_outer_layer is true if the person is wearing a 2nd layer or obstruction such as a jacket, coat, blazer, chaddar, shawl, dupatta covering the torso, cap, or hat."
    )
    try:
        res = _generate(
            [types.Part.from_bytes(data=data, mime_type="image/jpeg"), prompt],
            types.GenerateContentConfig(response_mime_type="application/json"),
            budget=15.0,
        )
        raw = as_object(json.loads(res.text))
        if not raw:
            return {"ok": True, "reason": ""}
        if raw.get("is_full_body") is False:
            return {
                "ok": False,
                "reason": str(raw.get("reason") or "Please upload a full-body standing photo (head to knees/feet)."),
            }
        if raw.get("has_outer_layer") is True:
            return {
                "ok": False,
                "reason": str(
                    raw.get("reason")
                    or "Please remove outer layers (jacket, chaddar/shawl, or cap) so clothes fit accurately."
                ),
            }
        return {"ok": True, "reason": ""}
    except Exception as e:
        log_err("vton person validation skipped", e)
        return {"ok": True, "reason": ""}


def estimate_body_measurements(data: bytes) -> dict:
    """Estimate approximate body measurements (cm) and shirt size from a full-body photo using Gemini Vision."""
    prompt = (
        "Analyze this person's full-body photo and estimate approximate clothing measurements in centimeters.\n"
        "Return JSON only with keys:\n"
        '{"height_cm": number (140-210), "shoulder_cm": number (34-58), "chest_cm": number (74-130), '
        '"waist_cm": number (58-120), "hip_cm": number (76-135), "shirt_size": "XS"|"S"|"M"|"L"|"XL"|"XXL", '
        '"note": "short 1-line note"}'
    )
    res = _generate(
        [types.Part.from_bytes(data=data, mime_type="image/jpeg"), prompt],
        types.GenerateContentConfig(response_mime_type="application/json"),
    )
    raw = as_object(json.loads(res.text))

    def _clamp(key, lo, hi):
        try:
            v = float(raw.get(key))
            return round(max(lo, min(hi, v)), 1)
        except Exception:
            return None

    size = str(raw.get("shirt_size") or "").strip().upper()
    if size not in ("XS", "S", "M", "L", "XL", "XXL"):
        size = None
    return {
        "height_cm": _clamp("height_cm", 140, 210),
        "shoulder_cm": _clamp("shoulder_cm", 34, 58),
        "chest_cm": _clamp("chest_cm", 74, 130),
        "waist_cm": _clamp("waist_cm", 58, 120),
        "hip_cm": _clamp("hip_cm", 76, 135),
        "shirt_size": size,
        "note": str(raw.get("note") or "Estimated from photo — edit any value if needed."),
    }


def as_object(x):
    if isinstance(x, dict):
        return x
    if isinstance(x, list):
        return next((i for i in x if isinstance(i, dict)), {})
    return {}


def as_list(x):
    if isinstance(x, list):
        return x
    if x is None or x == "":
        return []
    return [x]


def as_string_list(x):
    if isinstance(x, dict):
        x = next((v for v in x.values() if isinstance(v, list)), [])
    out = []
    for item in as_list(x):
        if isinstance(item, dict):
            item = next((v for v in item.values() if isinstance(v, str)), "")
        out.append(str(item))
    return out


def embed_texts(texts, task):
    res = _client().models.embed_content(
        model=EMBED_MODEL,
        contents=texts,
        config=types.EmbedContentConfig(task_type=task, output_dimensionality=768),
    )
    return [list(e.values) for e in res.embeddings]


CATEGORY_LIST = (
    "shirt|t-shirt|polo|kurta|kameez|blouse|sweater|hoodie|jacket|coat|blazer|cardigan|jeans|trousers|pants|chinos|"
    "joggers|cargo pants|leggings|shalwar|skirt|shorts|dress|suit|shoes|sneakers|sandals|heels|boots|"
    "haar|necklace|watch|bracelet|ring"
)
ACCESSORY_WORDS = ("watch", "bracelet", "haar", "necklace", "jewelry", "jewellery", "ring", "chain", "pendant")

MULTI_GARMENT_PROMPT = (
    "Analyze this image for a wardrobe app. Return JSON only: "
    '{"is_clothing": true or false, "reason": "short reason if false", "person_visible": true or false, '
    '"items": [{"category": "' + CATEGORY_LIST + '", '
    '"colors": ["main colour first"], "pattern": "solid|striped|checked|printed|other", '
    '"formality": 1-5, "seasons": ["spring","summer","autumn","winter"], '
    '"box_2d": [ymin, xmin, ymax, xmax]}]}. '
    'Set "is_clothing": false for cats, dogs, cups, pots, furniture, food, or non-wearable objects '
    "(jewelry like haar/necklace/bracelet/ring and watches ARE valid). "
    "If a person wears several items, return EACH one as its own entry (shirt, sweater, pants, shoes ...). "
    'Each "box_2d" must tightly enclose ONLY that item (for a sweater: shoulders to hem including sleeves, NOT the head, '
    "legs or background), integers 0-1000 (fraction of image height/width x 1000). Never return a box that covers the whole image. "
    "ACCESSORIES ARE EASY TO MISS, so ALWAYS check these places before you answer: "
    '1) both WRISTS and HANDS for a wristwatch ("watch") or a "bracelet"; '
    '2) the NECK and upper CHEST, also under an open collar, for a necklace, chain or pendant ("haar" for a traditional or long haar, otherwise "necklace"); '
    '3) the fingers for a "ring". '
    'If one is visible add it as its OWN entry with a TIGHT box_2d around just that accessory (a watch box is small, '
    "roughly 30-100 units wide) - never the whole arm or body. Do not invent accessories that are not clearly visible."
)

ACCESSORY_PROMPT = (
    "This photo shows a person. Look ONLY for accessories: "
    "1) a wristwatch or bracelet on either WRIST or HAND, 2) a necklace, chain, pendant or haar on the NECK or CHEST "
    "(also under an open collar), 3) a ring on a finger. "
    'Return JSON only: {"items": [{"category": "watch|bracelet|haar|necklace|ring", "colors": ["main colour first"], '
    '"pattern": "solid|striped|checked|printed|other", "formality": 1-5, '
    '"seasons": ["spring","summer","autumn","winter"], "box_2d": [ymin, xmin, ymax, xmax]}]}. '
    "box_2d is a TIGHT box (integers 0-1000) around only that accessory, never the whole arm or body. "
    "Return an empty list if no accessory is clearly visible. Do not guess."
)


def tag_garment(data, mime):
    default = {
        "category": "unknown",
        "colors": [],
        "pattern": "other",
        "formality": 2,
        "seasons": [],
        "box": None,
        "is_clothing": True,
        "is_full_piece": True,
    }
    try:
        prompt = (
            'Look at this photo and answer with JSON only: {"is_clothing": true or false, '
            '"is_full_piece": true or false, '
            '"category": one word from: ' + CATEGORY_LIST.replace("|", ", ") + ' '
            '(use "haar" for a traditional/long haar, "necklace" for a chain or pendant, "watch" for a wristwatch, '
            '"pants" for casual cotton pants, "trousers" only for formal dress trousers), '
            '"colors": ["main colour first"], "pattern": "solid|striped|checked|printed|other", '
            '"formality": 1-5, "seasons": ["spring","summer","autumn","winter"], '
            '"box_2d": [ymin, xmin, ymax, xmax]}. "is_clothing" is true if the main object is clothing, footwear, '
            "a watch, bracelet, ring, or haar/necklace. "
            '"is_full_piece" is true if the whole item is clearly visible (not folded in a pile, mostly cut off, or hidden). '
            "If the photo shows a hand or wrist with a watch, or a neck with a "
            "necklace, the main item is THAT accessory: answer with its category and a TIGHT box_2d around just the accessory. "
            '"box_2d" is the single main item, each number 0-1000 (fraction of the image height / width x 1000), '
            "never the whole image unless the item fills it."
        )
        res = _generate(
            [types.Part.from_bytes(data=data, mime_type=mime), prompt],
            types.GenerateContentConfig(response_mime_type="application/json"),
        )
        t = as_object(json.loads(res.text))
        if not t:
            raise ValueError("Gemini returned no usable object: " + res.text[:120])
        box = as_list(t.get("box_2d") or t.get("box"))
        return {
            "category": str(t.get("category") or "unknown").lower()[:30],
            "colors": [str(c).lower() for c in as_list(t.get("colors"))][:3],
            "pattern": t.get("pattern") if t.get("pattern") in PATTERNS else "other",
            "formality": max(1, min(5, int(t.get("formality") or 2))),
            "seasons": [s for s in as_list(t.get("seasons")) if s in SEASONS],
            "box": box if len(box) == 4 else None,
            "is_clothing": t.get("is_clothing") is not False,
            "is_full_piece": t.get("is_full_piece") is not False,
        }
    except Exception as e:
        log_err("gemini tagging failed (tags will be 'unknown')", e)
        return default


def explain(outfits, event, weather):
    fallback = ["%s ke liye formality aur mausam dono match karte hain." % event] * len(outfits)
    try:
        brief = [
            [g["category"] + " (" + ",".join(g["colors"]) + ")" for g in o["items"]]
            for o in outfits
        ]
        prompt = (
            "Event: %s, mausam: %s. Har outfit ke liye 1 chhoti Roman Urdu line likho "
            "ke ye kyun suit karta hai. Sirf JSON list of strings do, outfits ki tarteeb mein: %s"
            % (event, weather, json.dumps(brief))
        )
        out = as_string_list(llm_json(prompt))
        return out[: len(outfits)] if len(out) >= len(outfits) else fallback
    except Exception as e:
        log_err("gemini explain failed", e)
        return fallback


GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"


_WEATHER_CACHE: dict = {}
_WEATHER_OK_TTL = 15 * 60     # a forecast for one day does not change every minute
_WEATHER_FAIL_TTL = 60        # a failed lookup is not retried on every request (each wait was ~10 s)


def get_weather(city, iso_datetime=None, lat=None, lon=None):
    key = ((city or "").strip().lower(), iso_datetime[:10] if iso_datetime else "", lat, lon)
    hit = _WEATHER_CACHE.get(key)
    if hit and hit[0] > time.time():
        return hit[1]
    w = _get_weather_uncached(city, iso_datetime, lat, lon)
    _WEATHER_CACHE[key] = (time.time() + (_WEATHER_OK_TTL if w.get("ok") else _WEATHER_FAIL_TTL), w)
    if len(_WEATHER_CACHE) > 200:
        _WEATHER_CACHE.clear()
    return w


def _get_weather_uncached(city, iso_datetime=None, lat=None, lon=None):
    if lat is None or lon is None:
        parsed_place, parsed_lat, parsed_lon = parse_location_input(city, fallback_city="")
        if parsed_lat is not None and parsed_lon is not None:
            city, lat, lon = parsed_place, parsed_lat, parsed_lon
    place = (city or "").strip() or "Lahore"
    default = {
        "temp": 25.0,
        "tmax": 25.0,
        "tmin": 25.0,
        "rain": 0,
        "code": None,
        "condition": "Weather unavailable",
        "summary": "%s \u00b7 Weather unavailable" % place,
        "ok": False,
        "place": city,
    }
    try:
        if lat is not None and lon is not None:
            geo_lat, geo_lon = lat, lon
            place_name = place
        else:
            names = [
                n
                for n in dict.fromkeys([(city or "").strip(), (city or "").split(",")[0].strip()])
                if n
            ]
            geo = None
            for name in names:
                found = httpx.get(
                    GEO_URL, params={"name": name, "count": 1, "language": "en"}, timeout=8
                ).json()
                if found.get("results"):
                    geo = found["results"][0]
                    break
            if not geo:
                raise ValueError("city not found: %r" % city)
            geo_lat, geo_lon = geo["latitude"], geo["longitude"]
            place_name = geo.get("name") or city
        params = {
            "latitude": geo_lat,
            "longitude": geo_lon,
            "timezone": "auto",
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
        }
        if iso_datetime:
            params.update({"start_date": iso_datetime[:10], "end_date": iso_datetime[:10]})
        else:
            params["forecast_days"] = 1
        data = httpx.get(FORECAST_URL, params=params, timeout=8).json()
        if "daily" not in data:
            raise ValueError("no forecast: " + str(data)[:150])
        d = data["daily"]
        tmax, tmin = float(d["temperature_2m_max"][0]), float(d["temperature_2m_min"][0])
        temp = (tmax + tmin) / 2
        rain = int(d["precipitation_probability_max"][0] or 0)
        codes = d.get("weather_code") or []
        code = int(codes[0]) if codes and codes[0] is not None else None
        condition = describe_weather(temp, rain, code)
        summary = "%s \u00b7 %s \u00b7 %d-%d\u00b0C" % (
            place_name,
            condition,
            round(tmin),
            round(tmax),
        )
        return {
            "temp": temp,
            "tmax": tmax,
            "tmin": tmin,
            "rain": rain,
            "code": code,
            "condition": condition,
            "summary": summary,
            "ok": True,
            "place": place_name,
        }
    except Exception as e:
        log_err("weather failed for %r (assuming 25 C)" % city, e)
        return default


def weather_text(w):
    if not w:
        return "not given"
    if not w.get("ok", True):
        return "Weather could not be loaded (assumed %d C)" % round(w.get("temp", 25))
    hi, lo = w.get("tmax"), w.get("tmin")
    temp = (
        "high %d C, low %d C" % (round(hi), round(lo))
        if hi is not None and lo is not None
        else "%d C" % round(w["temp"])
    )
    place = "%s: " % w["place"] if w.get("place") else ""
    cond = "%s, " % w["condition"] if w.get("condition") else ""
    return "%s%s%s, rain chance %d%%" % (place, cond, temp, w.get("rain", 0))


def row_to_garment(r):
    return {
        "id": r["id"],
        "imageUrl": r["image_url"],
        "category": r["category"],
        "colors": r["colors"],
        "pattern": r["pattern"],
        "formality": r["formality"],
        "seasons": r["seasons"],
        "size": r.get("size"),
        "isAvailable": r["is_available"],
        "userVerified": r["user_verified"],
        "last_worn_at": r.get("last_worn_at"),
        "daysSinceWorn": days_since_worn(r),
    }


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
    if not prompt or not prompt.strip():
        return fallback_city
    patterns = [
        r"(?i:\b(?:going to|visiting|trip to|traveling to|travelling to|flying to|heading to))\s+([A-Z][a-zA-Z]{2,20})\b",
        r"\b([A-Z][a-zA-Z]{2,20})\s+(?i:ja raha|ja rahi|jana|jaungi|jaunga|ka mausam|ka weather|mein)\b",
    ]
    skip = {
        "today",
        "tomorrow",
        "tonight",
        "kal",
        "aaj",
        "kya",
        "the",
        "office",
        "university",
        "party",
        "wedding",
        "shaadi",
        "winter",
        "summer",
        "spring",
        "autumn",
    }
    for pat in patterns:
        m = re.search(pat, prompt)
        if m:
            cand = m.group(1).strip()
            if cand.lower() not in skip:
                return cand
    return fallback_city


def get_live_weather(city="Lahore", lat=None, lon=None):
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


def _is_accessory_cat(cat) -> bool:
    c = str(cat or "").lower()
    return any(w in c for w in ACCESSORY_WORDS)


def _items_from(parsed) -> list:
    raw = parsed if isinstance(parsed, list) else (parsed.get("items") if isinstance(parsed, dict) else [])
    return [r for r in as_list(raw) if isinstance(r, dict)]


def _second_pass_accessories(photo: bytes) -> list:
    try:
        res = _generate(
            [
                types.Part.from_bytes(data=_prep_vision_bytes(photo, max_dim=1280, quality=88), mime_type="image/jpeg"),
                ACCESSORY_PROMPT,
            ],
            types.GenerateContentConfig(response_mime_type="application/json"),
            budget=30.0,
        )
        found = [d for d in _items_from(json.loads(res.text)) if _is_accessory_cat(d.get("category"))]
        print("[smart-upload] accessory 2nd pass:", [(d.get("category"), d.get("box_2d") or d.get("box")) for d in found], flush=True)
        return found
    except Exception as e:
        log_err("accessory second pass failed", e)
        return []


def _iou(a, b) -> float:
    ya, xa, yb, xb = a
    yc, xc, yd, xd = b
    iy = max(0.0, min(yb, yd) - max(ya, yc))
    ix = max(0.0, min(xb, xd) - max(xa, xc))
    inter = iy * ix
    union = (yb - ya) * (xb - xa) + (yd - yc) * (xd - xc) - inter
    return inter / union if union > 0 else 0.0


def _dedupe(entries: list) -> list:
    kept = []
    for e in entries:
        box = e.get("_nb")
        dup = False
        for k in kept:
            same_kind = k["_cat"] == e["_cat"] or (k["_acc"] and e["_acc"])
            if box and k.get("_nb") and same_kind and _iou(box, k["_nb"]) > 0.5:
                dup = True
                break
        if not dup:
            kept.append(e)
    return kept


def analyze_garment_image(data, mime="image/jpeg"):
    import imaging

    photo = imaging.normalize(data, bg=imaging.STUDIO_BG)
    if photo is None:
        return {"is_clothing": False, "reason": "Unsupported or corrupted image.", "items": []}
    hi = imaging.normalize(data, bg=imaging.STUDIO_BG, max_side=imaging.HI_SIDE) or photo
    try:
        res = _generate(
            [
                types.Part.from_bytes(data=_prep_vision_bytes(photo, max_dim=1280, quality=85), mime_type="image/jpeg"),
                MULTI_GARMENT_PROMPT,
            ],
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

        found = _items_from(parsed)
        print("[smart-upload] AI items:", [(d.get("category"), d.get("box_2d") or d.get("box")) for d in found], flush=True)
        clothes = [d for d in found if not _is_accessory_cat(d.get("category"))]
        person = parsed.get("person_visible") is True or len(clothes) >= 2
        if person and len(found) == len(clothes):
            found += _second_pass_accessories(photo)

        W, H = Image.open(BytesIO(hi)).size
        entries = []
        for d in found:
            cat = str(d.get("category") or "unknown").lower()[:30]
            box = d.get("box_2d") or d.get("box")
            entries.append({"d": d, "_cat": cat, "_acc": _is_accessory_cat(cat), "_box": box, "_nb": imaging.normalize_box(box, W, H)})
        entries = _dedupe(entries)

        jobs = []
        for e in entries:
            usable = e["_nb"] is not None and imaging.valid_box(
                e["_nb"], min_side=imaging.ACC_MIN_SIDE if e["_acc"] else 60.0
            )
            if e["_acc"] and person and not usable:
                print("[smart-upload] skipped %s: no usable box %r" % (e["_cat"], e["_box"]), flush=True)
                continue
            if not usable and not e["_acc"]:
                print("[smart-upload] WARNING %s has no usable box %r: the whole photo will be its picture" % (e["_cat"], e["_box"]), flush=True)
            jobs.append(e)

        def _crop(e):
            try:
                return imaging.crop_to_box(hi, e["_box"], clean_bg=True, label=e["_cat"])
            except Exception as ex:
                log_err("crop failed for %s, keeping the full photo" % e["_cat"], ex)
                return photo

        with ThreadPoolExecutor(max_workers=3) as pool:
            crops = list(pool.map(_crop, jobs))

        items = []
        for e, item_bytes in zip(jobs, crops):
            d = e["d"]
            items.append(
                {
                    "category": e["_cat"],
                    "colors": [str(c).lower() for c in as_list(d.get("colors"))][:3],
                    "pattern": d.get("pattern") if d.get("pattern") in PATTERNS else "other",
                    "formality": max(1, min(5, int(d.get("formality") or 2))),
                    "seasons": [s for s in as_list(d.get("seasons")) if s in SEASONS],
                    "box": e["_box"] if isinstance(e["_box"], list) and len(e["_box"]) == 4 else None,
                    "image_bytes": item_bytes,
                }
            )

        if not items:
            items.append(
                {
                    "category": "unknown",
                    "colors": [],
                    "pattern": "other",
                    "formality": 2,
                    "seasons": [],
                    "box": None,
                    "image_bytes": photo,
                }
            )

        return {"is_clothing": True, "reason": "", "items": items}
    except Exception as e:
        log_err("analyze_garment_image failed", e)
        return {
            "is_clothing": True,
            "reason": "",
            "items": [
                {
                    "category": "unknown",
                    "colors": [],
                    "pattern": "other",
                    "formality": 2,
                    "seasons": [],
                    "box": None,
                    "image_bytes": photo,
                }
            ],
        }


IMAGE_GEN_MODELS = [
    m.strip()
    for m in os.environ.get(
        "IMAGE_GEN_MODELS",
        "gemini-2.5-flash-image",
    ).split(",")
    if m.strip()
]
_dead_image_models: set[str] = set()
_gemini_image_blocked_until: float = 0.0


def _extract_image_bytes(res) -> bytes | None:
    for cand in getattr(res, "candidates", None) or []:
        content = getattr(cand, "content", None)
        for part in getattr(content, "parts", None) or []:
            inline = getattr(part, "inline_data", None)
            if inline and getattr(inline, "data", None):
                raw = inline.data
                if isinstance(raw, (bytes, bytearray)):
                    return bytes(raw)
                if isinstance(raw, str):
                    return base64.b64decode(raw)
    return None


def _build_tryon_prompt(
    garment_count: int,
    profile: dict | None = None,
    garment_categories: list[str] | None = None,
    garment_sizes: list[str | None] | None = None,
) -> tuple[str, list[dict]]:
    fit_contexts: list[dict] = []
    fit_hints: list[str] = []
    cats = garment_categories or []
    sizes = garment_sizes or []

    for idx in range(garment_count):
        cat = cats[idx] if idx < len(cats) else ""
        sz = sizes[idx] if idx < len(sizes) else None
        ctx = build_tryon_fit_context(profile=profile or {}, category=cat, garment_size=sz)
        fit_contexts.append(ctx)
        hint = (ctx.get("tryon_hint") or "").strip()
        if hint:
            label = cat or f"garment {idx + 1}"
            fit_hints.append(f"{label}: {hint}")

    clean_cats = [(c or "").strip().lower() for c in cats if (c or "").strip()]
    has_bottom = any(any(w in c for w in _BOTTOM_WORDS) for c in clean_cats)
    has_top = any(any(w in c for w in _TOP_WORDS) for c in clean_cats)

    if has_bottom and not has_top:
        target = "ONLY the lower-body pants/trousers (stop editing above the waist and above the ankles; leave the shirt/top completely unchanged)"
    elif has_top and not has_bottom:
        target = "ONLY the upper-body shirt/top (leave the pants/trousers completely unchanged)"
    elif garment_count == 1:
        target = "ONLY the exact clothing/accessory item shown in the reference image"
    else:
        target = f"ONLY all {garment_count} selected clothing and accessory items together as a complete outfit"

    fit_clause = (
        f" Apply these fit and drape guidelines: {'; '.join(fit_hints)}."
        if fit_hints
        else ""
    )
    prompt = (
        f"Edit {target} on the exact same person from Image 1 using the subsequent reference image(s). "
        "CRITICAL RULES (must follow strictly): "
        "1) Change ONLY the selected garment region. Do not touch any other clothing. "
        "2) STRICT IDENTITY LOCK: Keep the person's face, eyes, nose, mouth, jawline, hair, skin tone, "
        "expression, and head shape 100% identical to Image 1. Do not beautify, age, or alter the face. "
        "3) Keep hands, arms, legs pose, shoes/feet (unless shoes are the selected item), and full background unchanged. "
        "4) Preserve 100% of the exact fabric pattern, color, collar, sleeve length and graphics from the reference garment. "
        f"5) Fit naturally with realistic folds and lighting.{fit_clause} "
        "Output only the edited photo — no text, no borders."
    )
    return prompt, fit_contexts


def _run_gemini_tryon(
    person_bytes: bytes,
    garment_list: list[bytes],
    profile: dict | None = None,
    garment_categories: list[str] | None = None,
    garment_sizes: list[str | None] | None = None,
    prompt: str | None = None,
) -> bytes:
    global _gemini_image_blocked_until
    if time.time() < _gemini_image_blocked_until:
        raise RuntimeError("Gemini image generation quota cooldown; using free HF try-on")

    person_small = _prep_vision_bytes(person_bytes, max_dim=896, quality=85)
    garment_parts = [
        types.Part.from_bytes(
            data=_prep_vision_bytes(g, max_dim=768, quality=82),
            mime_type="image/jpeg",
        )
        for g in garment_list[:3]
    ]
    built_prompt, _ = _build_tryon_prompt(
        garment_count=len(garment_parts),
        profile=profile,
        garment_categories=garment_categories,
        garment_sizes=garment_sizes,
    )
    final_prompt = (prompt or "").strip() or built_prompt
    if prompt and prompt.strip() and garment_categories:
        final_prompt = (
            f"{final_prompt} Preserve the exact fabric pattern, color shades, collar/sleeve details, "
            "and realistic folds of the reference garment image(s). Output only the edited photo."
        )

    contents = [types.Part.from_bytes(data=person_small, mime_type="image/jpeg"), *garment_parts, final_prompt]
    active_models = [m for m in IMAGE_GEN_MODELS if m not in _dead_image_models] or list(IMAGE_GEN_MODELS)
    last_err = None
    attempts = max(1, len(GEMINI_KEYS))
    all_quota = True
    for attempt in range(attempts):
        client = _client(rotate=(attempt > 0))
        for model in active_models:
            try:
                res = client.models.generate_content(
                    model=model,
                    contents=contents,
                    config=types.GenerateContentConfig(response_modalities=["IMAGE"]),
                )
                img_bytes = _extract_image_bytes(res)
                if img_bytes:
                    return img_bytes
                all_quota = False
                last_err = RuntimeError(f"{model} returned no image bytes")
            except Exception as e:
                last_err = e
                if _model_missing(e):
                    _dead_image_models.add(model)
                    all_quota = False
                elif getattr(e, "code", None) != 429 and "resource_exhausted" not in str(e).lower():
                    all_quota = False
                log_err(f"gemini try-on model {model} (key #{_key_idx + 1}) failed", e)
    if all_quota:
        _gemini_image_blocked_until = time.time() + 600
    raise last_err or RuntimeError("Gemini image generation failed")


def _extract_gradio_image_bytes(result) -> bytes:
    item = result[0] if isinstance(result, (list, tuple)) else result
    if isinstance(item, dict):
        path = item.get("path") or item.get("url")
    else:
        path = item
    if isinstance(path, str) and path.startswith(("http://", "https://")):
        r = httpx.get(path, timeout=30.0, follow_redirects=True)
        r.raise_for_status()
        return r.content
    if isinstance(path, str) and os.path.exists(path):
        with open(path, "rb") as f:
            return f.read()
    raise RuntimeError(f"Unexpected Gradio output format: {repr(result)[:200]}")


def _is_footwear(category: str) -> bool:
    c = (category or "").lower()
    return any(w in c for w in FOOTWEAR_WORDS)


def _is_footwear_only(categories: list[str] | None) -> bool:
    cats = [c for c in (categories or []) if (c or "").strip()]
    return bool(cats) and all(_is_footwear(c) for c in cats)


def _leffa_garment_type(category: str) -> tuple[str, str]:
    c = (category or "").lower()
    if any(w in c for w in ("jeans", "trouser", "pant", "chino", "jogger", "short", "skirt", "shalwar", "legging", "palazzo")):
        return "lower_body", "dress_code"
    if any(w in c for w in ("dress", "gown", "abaya", "saree", "lehnga", "suit", "sherwani")):
        return "dresses", "dress_code"
    return "upper_body", "viton_hd"


_VTON_W, _VTON_H = 768, 1024   # the size IDM-VTON / Leffa were trained on (3:4)


def _letterbox_3x4(person_bytes: bytes):
    """Pad (never crop or stretch) the person photo to 3:4 so the Space cannot warp the body or face.
    Returns (padded jpeg bytes, (x, y, w, h) of the real photo inside the padded canvas, original size)."""
    im = ImageOps.exif_transpose(Image.open(BytesIO(person_bytes))).convert("RGB")
    ow, oh = im.size
    scale = min(_VTON_W / ow, _VTON_H / oh)
    nw, nh = max(1, round(ow * scale)), max(1, round(oh * scale))
    small = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (_VTON_W, _VTON_H), (255, 255, 255))
    x, y = (_VTON_W - nw) // 2, (_VTON_H - nh) // 2
    canvas.paste(small, (x, y))
    buf = BytesIO()
    canvas.save(buf, format="JPEG", quality=95)
    return buf.getvalue(), (x, y, nw, nh), (ow, oh)


def _unletterbox(gen_bytes: bytes, box, orig_size) -> bytes:
    """Cut the padding off the Space's result and return it at the original photo size (same framing)."""
    gen = ImageOps.exif_transpose(Image.open(BytesIO(gen_bytes))).convert("RGB")
    gx, gy = gen.size[0] / _VTON_W, gen.size[1] / _VTON_H
    x, y, w, h = box
    crop = gen.crop((round(x * gx), round(y * gy), round((x + w) * gx), round((y + h) * gy)))
    crop = crop.resize(orig_size, Image.Resampling.LANCZOS)
    buf = BytesIO()
    crop.save(buf, format="JPEG", quality=95)
    return buf.getvalue()


def _run_hf_tryon_single(
    person_bytes: bytes,
    garment_bytes: bytes,
    category: str = "",
    fit_hint: str = "",
) -> bytes:
    """Free Hugging Face virtual try-on (IDM-VTON -> Leffa -> Nymbo) with per-call timeout."""
    from gradio_client import Client, handle_file

    hf_token = (os.environ.get("HF_TOKEN") or "").strip() or None
    timeout_s = float(os.environ.get("VTON_TIMEOUT") or 55)
    try:
        person_bytes, _lb_box, _lb_size = _letterbox_3x4(person_bytes)
    except Exception as e:
        log_err("letterbox failed (sending photo as is)", e)
        _lb_box = _lb_size = None

    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as pf, tempfile.NamedTemporaryFile(
        suffix=".jpg", delete=False
    ) as gf:
        pf.write(person_bytes)
        gf.write(garment_bytes)
        person_path, garment_path = pf.name, gf.name

    garment_type, leffa_model = _leffa_garment_type(category)
    garment_desc = f"{category or 'clothing item'}, {fit_hint}" if fit_hint else (category or "clothing item")

    def _run_with_timeout(fn):
        pool = concurrent.futures.ThreadPoolExecutor(max_workers=1)
        try:
            return pool.submit(fn).result(timeout=timeout_s)
        finally:
            pool.shutdown(wait=False)  # "with" would wait for the slow call anyway

    def call_leffa():
        client = Client("franciszzj/Leffa", token=hf_token)
        res = client.predict(
            src_image_path=handle_file(person_path),
            ref_image_path=handle_file(garment_path),
            ref_acceleration=True,
            step=30,
            scale=2.5,
            seed=42,
            vt_model_type=leffa_model,
            vt_garment_type=garment_type,
            vt_repaint=False,
            api_name="/leffa_predict_vt",
        )
        return _extract_gradio_image_bytes(res)

    def call_vton_space(space_id: str, steps: int = 25):
        client = Client(space_id, token=hf_token)
        res = client.predict(
            dict={"background": handle_file(person_path), "layers": [], "composite": None},
            garm_img=handle_file(garment_path),
            garment_des=garment_desc,
            is_checked=True,
            is_checked_crop=False,
            denoise_steps=steps,
            seed=42,
            api_name="/tryon",
        )
        return _extract_gradio_image_bytes(res)

    providers = [
        ("franciszzj/Leffa", call_leffa),
        ("Nymbo/Virtual-Try-On", lambda: call_vton_space("Nymbo/Virtual-Try-On", steps=20)),
        ("yisol/IDM-VTON", lambda: call_vton_space("yisol/IDM-VTON", steps=25)),
    ]

    last_err = None
    try:
        for name, fn in providers:
            try:
                out = _run_with_timeout(fn)
                return _unletterbox(out, _lb_box, _lb_size) if _lb_box else out
            except Exception as e:
                last_err = e
                log_err(f"HF space {name} try-on failed", e)
        raise last_err or RuntimeError("All free Hugging Face try-on spaces failed")
    finally:
        for p in (person_path, garment_path):
            if p and os.path.exists(p):
                try:
                    os.remove(p)
                except OSError:
                    pass


def run_free_photo_tryon(
    person_bytes: bytes,
    garments,
    profile: dict | None = None,
    garment_categories: list[str] | None = None,
    garment_sizes: list[str | None] | None = None,
    prompt: str | None = None,
) -> bytes:
    """Try Gemini image generation first (if quota available), and fall back to free Hugging Face
    virtual try-on spaces (IDM-VTON / Leffa / Nymbo) sequentially per garment."""
    garment_list = list(garments) if isinstance(garments, (list, tuple)) else [garments]
    if not garment_list:
        raise ValueError("At least one garment image is required")

    gemini_err = None
    if GEMINI_KEYS or os.environ.get("GEMINI_API_KEY"):
        try:
            return _run_gemini_tryon(
                person_bytes,
                garment_list,
                profile=profile,
                garment_categories=garment_categories,
                garment_sizes=garment_sizes,
                prompt=prompt,
            )
        except Exception as e:
            gemini_err = e
            log_err("gemini try-on failed, falling back to HF spaces", e)

    cats = garment_categories or []
    fit_notes = build_outfit_fit_notes(profile, cats, garment_sizes)
    if _is_footwear_only(cats):
        raise RuntimeError(
            "Footwear try-on requires Gemini image quota (currently busy); free fallback only supports upper/lower garments."
        ) from gemini_err

    try:
        current_person = person_bytes
        applied = 0
        for idx, g_bytes in enumerate(garment_list[:3]):
            cat = (cats[idx] if idx < len(cats) else "").lower()
            if cat in ("haar", "watch") or _is_footwear(cat):
                continue
            hint = fit_notes[idx].get("tryon_hint", "") if idx < len(fit_notes) else ""
            current_person = _run_hf_tryon_single(current_person, g_bytes, category=cat, fit_hint=hint)
            applied += 1
        if applied == 0:
            raise RuntimeError("Selected items require Gemini image quota (currently busy).")
        return current_person
    except Exception as hf_err:
        log_err("HF try-on failed", hf_err)
        raise hf_err from gemini_err


_HEAD_FLOOR = 0.19      # full-body photo: the chin sits at ~16% of the height, so edits never start above this
_face_cascade = None


def _face_guard(base: Image.Image):
    """Bottom edge of the face (plus a little neck) as a fraction of the photo height.
    Returns None when OpenCV is not installed or no face is found (the fixed head floor is used then)."""
    global _face_cascade
    try:
        import cv2
        import numpy as np
    except Exception:
        return None
    try:
        if _face_cascade is None:
            _face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        if _face_cascade.empty():
            return None
        gray = np.asarray(base.convert("L"))
        scale = 1280.0 / max(gray.shape)
        if scale < 1.0:
            gray = cv2.resize(gray, (int(gray.shape[1] * scale), int(gray.shape[0] * scale)))
        gh, gw = gray.shape
        side = max(16, gw // 28)
        faces = _face_cascade.detectMultiScale(gray, scaleFactor=1.08, minNeighbors=5, minSize=(side, side))
        if len(faces) == 0:
            alt = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_alt2.xml")
            if not alt.empty():
                faces = alt.detectMultiScale(gray, scaleFactor=1.08, minNeighbors=5, minSize=(side, side))
        # Ignore background false-positives at the extreme left/right/bottom edges
        faces = [f for f in faces if 0.15 * gw <= (f[0] + f[2] / 2) <= 0.85 * gw and (f[1] + f[3] / 2) <= 0.65 * gh]
        if len(faces) == 0:
            return None
        _x, y, _fw, fh = max(faces, key=lambda f: f[2] * f[3])
        return min(0.9, (y + fh * 1.15) / gh)
    except Exception as e:
        log_err("face guard failed (using fixed head floor)", e)
        return None


def composite_tryon(
    base_bytes: bytes,
    gen_bytes: bytes,
    selected_categories: list[str] | None,
    feather_px: int = 12,
) -> bytes:
    """Blend the generated try-on onto the ORIGINAL photo so that only the selected garment's area
    can change. Face, hair, hands and (unless selected) shoes always come from the original photo."""
    base = ImageOps.exif_transpose(Image.open(BytesIO(base_bytes))).convert("RGB")
    gen = ImageOps.exif_transpose(Image.open(BytesIO(gen_bytes))).convert("RGB")
    w, h = base.size
    if gen.size != (w, h):
        gen = ImageOps.fit(gen, (w, h), method=Image.Resampling.LANCZOS)

    cats = [(c or "").strip().lower() for c in (selected_categories or []) if (c or "").strip()]
    if not cats:
        buf = BytesIO()
        gen.save(buf, format="JPEG", quality=92)
        return buf.getvalue()

    has_bottom = any(any(k in c for k in _BOTTOM_WORDS) for c in cats)
    has_top = any(any(k in c for k in _TOP_WORDS) for c in cats)
    has_full = any(any(k in c for k in _FULL_WORDS) for c in cats)
    has_footwear = any(any(k in c for k in FOOTWEAR_WORDS) for c in cats)

    guard = _face_guard(base)
    head = max(_HEAD_FLOOR, guard) if guard else _HEAD_FLOOR

    bands = []                                   # (top, bottom) as fractions of the photo height
    if has_full or (has_top and has_bottom):
        bands.append((head, 0.90))
    elif has_bottom:
        bands.append((max(0.44, head), 0.90))
    elif has_top:
        bands.append((head, 0.62))
    elif not has_footwear:
        bands.append((head, 0.90))               # accessories (haar, watch...) or unknown: still keep face and shoes
    if has_footwear:
        bands.append((0.78, 1.0))

    print("[composite] cats=%s bands=%s face_guard=%s gen=%s base=%s" % (
        cats, [(round(a, 2), round(b, 2)) for a, b in bands], None if guard is None else round(guard, 2),
        gen.size, base.size))

    mask = Image.new("L", (w, h), 0)
    for top_f, bottom_f in bands:
        mask.paste(255, (0, int(h * top_f), w, int(h * bottom_f)))
    if feather_px > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(feather_px))

    out = Image.composite(gen, base, mask)
    buf = BytesIO()
    out.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


# ---- Outfit planner (one row per user per day) ----
def planner_list(uid):
    return _rest("GET", "planner_entries?select=date_str,garment_ids&user_id=eq.%s&order=date_str" % uid) or []


def planner_save(uid, date_str, garment_ids):
    """Replace the plan for one day. Empty list clears the day."""
    _rest("DELETE", "planner_entries?user_id=eq.%s&date_str=eq.%s" % (uid, date_str))
    if not garment_ids:
        return {"date_str": date_str, "garment_ids": []}
    row = {"user_id": uid, "date_str": date_str, "garment_ids": garment_ids}
    return _rest("POST", "planner_entries", json=row, headers={"Prefer": "return=representation"})[0]


def style_stats(uid):
    rows = list_rows(uid) or []
    by_cat = {}
    for r in rows:
        c = (r.get("category") or "other").lower()
        by_cat[c] = by_cat.get(c, 0) + 1
    worn = sum(1 for r in rows if r.get("last_worn_at"))
    return {"total": len(rows), "worn": worn, "never_worn": len(rows) - worn, "by_category": by_cat}
