from dotenv import load_dotenv
load_dotenv()
import base64
import hashlib
import inspect
import ipaddress
import json
import os
import random
import re
import socket
import threading
import time
import uuid
from typing import List, Optional
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import BackgroundTasks, Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import cutouts
import imaging
import rag
import services as sv
from fit_engine import build_outfit_fit_notes
from outfits import build_outfits

# Optional safe face/head restore helper (from api/tryon_postprocess.py)
try:
    from tryon_postprocess import preserve_face_and_head
except Exception:
    preserve_face_and_head = None

MAX_GARMENTS = 60
MAX_BYTES = 8 * 1024 * 1024
print("[startup] background removal:", imaging.bg_status(), flush=True)
CHAT_PER_HOUR = 30
TAG_FIELDS = {"category", "colors", "pattern", "formality", "seasons", "size"}

app = FastAPI(title="Smart Wardrobe API")

_allowed_origins = os.getenv("ALLOWED_ORIGINS", "*").strip()
_cors_origins = ["*"] if _allowed_origins == "*" else [o.strip() for o in _allowed_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=_cors_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(cutouts.router)

_chat_hits = {}
_TRYON_JOBS: dict[str, dict] = {}
_TRYON_CACHE: dict[str, tuple[float, dict]] = {}
_TRYON_LOCK = threading.Lock()
TRYON_TTL = int(os.getenv("TRYON_CACHE_TTL", "1800"))
JOB_TTL = 900          # finished jobs are forgotten after 15 minutes
MAX_JOBS = 12          # each result is a whole photo held in RAM
MAX_CACHE = 4


def _prune_tryon() -> None:
    """Call while holding _TRYON_LOCK. Drops old results so a 512 MB server does not fill up."""
    now = time.time()
    for k in [k for k, v in _TRYON_CACHE.items() if now - v[0] >= TRYON_TTL]:
        del _TRYON_CACHE[k]
    while len(_TRYON_CACHE) > MAX_CACHE:
        del _TRYON_CACHE[next(iter(_TRYON_CACHE))]
    for k in [k for k, v in _TRYON_JOBS.items() if now - v["created"] >= JOB_TTL]:
        del _TRYON_JOBS[k]
    done = [k for k, v in _TRYON_JOBS.items() if v["status"] in ("done", "failed")]
    while len(_TRYON_JOBS) > MAX_JOBS and done:
        del _TRYON_JOBS[done.pop(0)]
_METRICS = {"tryon_start": 0, "tryon_done": 0, "tryon_fail": 0, "chat_req": 0, "tag_req": 0}

_BOTTOM_WORDS = sv._BOTTOM_WORDS   # one shared list (services.py) so the prompt and the photo blend agree
_TOP_WORDS = sv._TOP_WORDS


def _tryon_cache_key(payload: dict) -> str:
    raw = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode()).hexdigest()


def _safe_restore_face(person_bytes: bytes, out_bytes: bytes) -> bytes:
    if preserve_face_and_head is None:
        return out_bytes
    try:
        return preserve_face_and_head(person_bytes, out_bytes)
    except Exception as e:
        sv.log_err("preserve_face_and_head failed (falling back)", e)
        return out_bytes


def build_vton_prompt(
    categories: Optional[List[str]],
    sizes: Optional[List[Optional[str]]] = None,
    mode: Optional[str] = "outfit",
) -> str:
    cats = [(c or "").strip().lower() for c in (categories or []) if (c or "").strip()]
    has_bottom = any(any(w in c for w in _BOTTOM_WORDS) for c in cats)
    has_top = any(any(w in c for w in _TOP_WORDS) for c in cats)

    if mode == "single" and has_bottom and not has_top:
        target = "ONLY the lower-body pants/trousers (stop editing above the waist and above the ankles; leave the shirt/top untouched)"
    elif mode == "single" and has_top and not has_bottom:
        target = "ONLY the upper-body shirt/top (leave the pants/trousers untouched)"
    elif has_bottom and not has_top:
        target = "ONLY the lower-body pants/trousers (keep the shirt/top untouched)"
    elif has_top and not has_bottom:
        target = "ONLY the upper-body shirt/top (keep the pants/trousers untouched)"
    else:
        target = "ONLY the selected clothing items"

    size_hint = ""
    if sizes:
        cleaned = [s.strip() for s in sizes if s and s.strip()]
        if cleaned:
            size_hint = f" Fit reference: {', '.join(cleaned)}."

    return (
        f"Edit {target} on the person using the reference garment image(s). "
        "Preserve the person's exact face, identity, expression, hair, skin tone, hands, shoes, feet, "
        "standing pose, and background. Do not regenerate or alter unselected regions."
        f"{size_hint}"
    )


def _run_tryon_with_prompt(
    person_bytes: bytes,
    garment_list: List[bytes],
    *,
    profile,
    garment_categories: Optional[List[str]],
    garment_sizes: Optional[List[Optional[str]]],
    mode: Optional[str],
) -> bytes:
    prompt = build_vton_prompt(garment_categories, garment_sizes, mode=mode)
    fn = sv.run_free_photo_tryon
    try:
        params = inspect.signature(fn).parameters
        if "prompt" in params:
            return fn(
                person_bytes,
                garment_list,
                profile=profile,
                garment_categories=garment_categories,
                garment_sizes=garment_sizes,
                prompt=prompt,
            )
    except Exception:
        pass
    return fn(
        person_bytes,
        garment_list,
        profile=profile,
        garment_categories=garment_categories,
        garment_sizes=garment_sizes,
    )


@app.middleware("http")
async def log_requests(request: Request, call_next):
    started = time.time()
    print("->", request.method, request.url.path, "size:", request.headers.get("content-length", "?"), flush=True)
    response = await call_next(request)
    print("<-", request.method, request.url.path, response.status_code, "%.1fs" % (time.time() - started), flush=True)
    return response


_hits: dict = {}


def limit(uid: str, name: str, per_hour: int) -> None:
    now = time.time()
    key = (uid, name)
    recent = [t for t in _hits.get(key, []) if now - t < 3600]
    if len(recent) >= per_hour:
        raise HTTPException(429, "Hourly limit reached, try again later")
    _hits[key] = recent + [now]


def current_user(authorization: str = Header("")) -> str:
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing login token")
    try:
        return sv.verify_token(authorization.split(" ", 1)[1])
    except Exception:
        raise HTTPException(401, "Invalid or expired login token")


class OutfitRequest(BaseModel):
    eventType: str
    dateTime: str
    city: str
    mood: Optional[List[str]] = None


class TodayRecommendationRequest(BaseModel):
    city: str = "Lahore"
    temp: Optional[float] = None


class GarmentPatch(BaseModel):
    category: Optional[str] = None
    colors: Optional[List[str]] = None
    pattern: Optional[str] = None
    formality: Optional[int] = Field(None, ge=1, le=5)
    seasons: Optional[List[str]] = None
    size: Optional[str] = None
    isAvailable: Optional[bool] = None
    userVerified: Optional[bool] = None


class ChatTurn(BaseModel):
    role: str
    text: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    history: List[ChatTurn] = []
    city: Optional[str] = None
    gender: Optional[str] = None
    honest: bool = False
    lang: str = "mixed"          # "mixed" = Roman Urdu + English, "en" = English only


class SavedIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    occasion: str = ""
    itemIds: List[str] = Field(..., min_length=1, max_length=8)
    why: str = ""
    confidence: float = Field(0, ge=0, le=1)


class WearEvent(BaseModel):
    itemIds: List[str] = Field(..., min_length=1, max_length=8)


class PhotoTryOnRequest(BaseModel):
    person_base64: Optional[str] = None
    person_uri: Optional[str] = None
    garment_urls: List[str] = Field(..., min_length=1, max_length=3)
    garment_categories: Optional[List[str]] = None
    garment_sizes: Optional[List[Optional[str]]] = None
    mode: Optional[str] = "outfit"


class MeasurementsBody(BaseModel):
    preferred_unit: str = "in"
    city: str = "Lahore"
    fit_preference: str = "regular"
    height_cm: Optional[float] = None
    chest_cm: Optional[float] = None
    shoulder_cm: Optional[float] = None
    waist_cm: Optional[float] = None
    hip_cm: Optional[float] = None
    shirt_size: Optional[str] = None
    collar_size: Optional[str] = None
    pant_waist: Optional[str] = None
    pant_type: Optional[str] = None
    shoe_size: Optional[str] = None
    foot_length_cm: Optional[float] = None


def _default_size_for_category(category: str) -> Optional[str]:
    c = (category or "").strip().lower()
    if c in ("hair", "watch", "necklace", "jewelry", "bracelet", "ring"):
        return "Free Size"
    return None


def _download_image(client: httpx.Client, url: str) -> bytes:
    """Only public http(s) addresses, every redirect checked, size capped."""
    for _ in range(4):
        parts = urlparse(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise HTTPException(400, "Garment URL must be a web link.")
        try:
            infos = socket.getaddrinfo(parts.hostname, None)
        except OSError:
            raise HTTPException(400, "Could not find that website.")
        if not all(ipaddress.ip_address(i[4][0].split("%")[0]).is_global for i in infos):
            raise HTTPException(400, "That address is not allowed.")
        with client.stream("GET", url) as resp:
            if resp.is_redirect:
                url = urljoin(url, resp.headers.get("location", ""))
                continue
            if resp.status_code != 200:
                raise HTTPException(400, "Could not download garment image.")
            data = bytearray()
            for chunk in resp.iter_bytes():
                data += chunk
                if len(data) > MAX_BYTES:
                    raise HTTPException(413, "Garment image too large.")
            return bytes(data)
    raise HTTPException(400, "Too many redirects.")


def _prepare_tryon_inputs(body: PhotoTryOnRequest):
    if not body.person_base64:
        raise HTTPException(400, "Person photo data missing. Please re-select your photo and try again.")
    try:
        raw_b64 = body.person_base64.split(",", 1)[-1]
        person_raw = base64.b64decode(raw_b64)
    except Exception:
        raise HTTPException(400, "Invalid base64 person image.")

    person_bytes = imaging.normalize(person_raw)
    if person_bytes is None:
        raise HTTPException(400, "Unsupported person photo format.")

    urls = [str(u).strip() for u in body.garment_urls if str(u).strip()][:3]
    if not urls:
        raise HTTPException(400, "Select at least one garment item.")

    garment_list: List[bytes] = []
    with httpx.Client(timeout=20.0, follow_redirects=False) as client:
        for url in urls:
            if url.startswith("data:image/"):
                try:
                    g_raw = base64.b64decode(url.split(",", 1)[-1])
                except Exception:
                    raise HTTPException(400, "Invalid garment data URI.")
            else:
                g_raw = _download_image(client, url)
            norm_g = imaging.normalize(g_raw)
            if norm_g is None:
                raise HTTPException(400, "Garment URL is not a valid image.")
            garment_list.append(norm_g)

    return person_bytes, garment_list


@app.get("/health")
def health():
    try:
        sv.db_ping()
        return {"ok": True, "db": True, "bg": imaging.bg_status()}
    except Exception:
        return {"ok": True, "db": False, "bg": imaging.bg_status()}


@app.get("/metrics")
def metrics():
    with _TRYON_LOCK:
        return dict(_METRICS)


@app.get("/garments")
def garments(uid: str = Depends(current_user)):
    return [sv.row_to_garment(r) for r in sv.list_rows(uid)]


def _find_duplicate_garment(uid: str, img_hash: str, color: Optional[str] = None) -> Optional[dict]:
    """A saved garment whose picture is nearly identical (dhash ignores colour, so compare colour too)."""
    if not img_hash:
        return None
    try:
        rows = sv._rest(
            "GET",
            f"garments?select=id,category,colors,image_hash&user_id=eq.{uid}&image_hash=not.is.null",
        ) or []
    except Exception as e:
        sv.log_err("duplicate check skipped", e)
        return None
    for item in rows:
        if imaging.hash_distance(img_hash, item.get("image_hash") or "") <= 2:
            if color and (item.get("colors") or [color])[0] != color:
                continue
            return item
    return None


def _insert_garment_with_hash(row: dict, img_hash: str) -> dict:
    if img_hash:
        try:
            return sv.insert_row({**row, "image_hash": img_hash})
        except Exception:
            pass  # image_hash column not added in Supabase yet; insert without it
    return sv.insert_row(row)


@app.post("/garments")
def add_garment(file: UploadFile = File(...), force: bool = False, uid: str = Depends(current_user)):
    limit(uid, "upload", 30)
    with _TRYON_LOCK:
        _METRICS["tag_req"] += 1
    if len(sv.list_rows(uid)) >= MAX_GARMENTS:
        raise HTTPException(400, "garment limit reached")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    photo = imaging.normalize(data, bg=imaging.STUDIO_BG)
    if photo is None:
        raise HTTPException(400, "unsupported image")
    img_hash = imaging.dhash(photo)
    if not force:
        dup = _find_duplicate_garment(uid, img_hash)
        if dup:
            color = (dup.get("colors") or [""])[0]
            label = f"{color} {dup.get('category', 'item')}".strip()
            raise HTTPException(409, f"Duplicate item: this looks like your existing {label}.")
    hi = imaging.normalize(data, bg=imaging.STUDIO_BG, max_side=imaging.HI_SIDE) or photo
    t0 = time.time()
    tags = sv.tag_garment(imaging.shrink_for_vision(photo), "image/jpeg")
    print("   gemini tags: %.1fs -> %s" % (time.time() - t0, tags["category"]), flush=True)
    if not tags.pop("is_clothing", True):
        raise HTTPException(422, "This does not look like a piece of clothing or accessory.")
    if not tags.pop("is_full_piece", True):
        raise HTTPException(
            422,
            "Please upload a clear photo showing the full piece of clothing (not cropped or folded) for Virtual Try-On.",
        )
    cropped = imaging.crop_to_box(hi, tags.pop("box", None), clean_bg=True, label=tags["category"])
    t0 = time.time()
    path, url = sv.upload_image(uid, cropped, "image/jpeg")
    print("   photo stored: %.1fs" % (time.time() - t0), flush=True)
    row = _insert_garment_with_hash({
        "user_id": uid,
        "image_url": url,
        "storage_path": path,
        "category": tags["category"],
        "colors": tags["colors"],
        "pattern": tags["pattern"],
        "formality": tags["formality"],
        "seasons": tags["seasons"],
        "size": _default_size_for_category(tags["category"]),
    }, img_hash)
    return sv.row_to_garment(row)


@app.patch("/garments/{gid}")
def patch_garment(gid: uuid.UUID, p: GarmentPatch, uid: str = Depends(current_user)):
    m = {
        "category": "category",
        "colors": "colors",
        "pattern": "pattern",
        "formality": "formality",
        "seasons": "seasons",
        "size": "size",
        "isAvailable": "is_available",
        "userVerified": "user_verified",
    }
    fields = p.model_dump(exclude_none=True)
    patch = {m[k]: v for k, v in fields.items()}
    if "category" in patch and "size" not in patch:
        auto_sz = _default_size_for_category(patch["category"])
        if auto_sz:
            patch["size"] = auto_sz
    if not patch:
        raise HTTPException(400, "nothing to update")
    if TAG_FIELDS & set(fields):
        patch["embedding"] = None
    row = sv.update_row(uid, gid, patch)
    if not row:
        raise HTTPException(404, "not found")
    return sv.row_to_garment(row)


@app.delete("/garments/{gid}")
def remove_garment(gid: uuid.UUID, uid: str = Depends(current_user)):
    deleted = sv.delete_rows(uid, gid)
    if deleted:
        cutouts.remove(uid, [gid])
    return {"deleted": deleted}


@app.post("/garments/mark-worn")
def mark_worn_endpoint(body: WearEvent, uid: str = Depends(current_user)):
    owned = {r["id"] for r in sv.list_rows(uid)}
    valid_ids = [i for i in body.itemIds if i in owned]
    if not valid_ids:
        raise HTTPException(400, "No valid garments selected")
    count = sv.mark_worn(uid, valid_ids)
    return {"ok": True, "count": count}


@app.post("/outfits")
def outfits(req: OutfitRequest, uid: str = Depends(current_user)):
    gs = [sv.row_to_garment(r) for r in sv.list_rows(uid)]
    w = sv.get_weather(req.city, req.dateTime)
    text = sv.weather_text(w)
    result = build_outfits(gs, req.eventType, w["temp"], w["rain"])
    for o, why in zip(result, sv.explain(result, req.eventType, text)):
        o["why"] = why
        o["weatherFit"] = text
    return result


@app.post("/recommendations/today")
def recommendations_today(req: TodayRecommendationRequest, uid: str = Depends(current_user)):
    rows = sv.list_rows(uid)
    gs = [sv.row_to_garment(r) for r in rows]
    pool = [g for g in gs if g.get("isAvailable", True)] or gs
    if not pool:
        return {"headline": "Empty Closet", "note": "Upload clothes first.", "item_ids": [], "items": []}

    temp = req.temp
    if temp is None:
        try:
            w = sv.get_weather(req.city)
            temp = w.get("temp")
        except Exception:
            temp = 22
    temp_val = temp if temp is not None else 22

    # Try smart outfit builder first, fall back to balanced category pick
    tops = [g for g in pool if any(w in (g.get("category") or "").lower() for w in _TOP_WORDS)]
    bottoms = [g for g in pool if any(w in (g.get("category") or "").lower() for w in _BOTTOM_WORDS)]
    shoes = [g for g in pool if any(w in (g.get("category") or "").lower() for w in ("shoe", "sneaker", "sandal", "boot", "heel"))]

    picked = []
    for bucket in (tops, bottoms, shoes):
        if bucket:
            picked.append(random.choice(bucket))

    if len(picked) < min(3, len(pool)):
        picked_ids = {g["id"] for g in picked}
        rest = [g for g in pool if g["id"] not in picked_ids]
        picked.extend(random.sample(rest, min(3 - len(picked), len(rest))))

    note = (
        f"{req.city} ({round(temp_val)}°C) — layer a jacket or sweater."
        if temp_val <= 16
        else f"{req.city} ({round(temp_val)}°C) — light, breathable pairing."
        if temp_val >= 30
        else f"{req.city} ({round(temp_val)}°C) — balanced everyday fit."
    )
    return {
        "headline": "Today's Curated Edit",
        "note": note,
        "item_ids": [g["id"] for g in picked[:3]],
        "items": picked[:3],
    }


@app.post("/chat")
def chat(req: ChatRequest, uid: str = Depends(current_user)):
    with _TRYON_LOCK:
        _METRICS["chat_req"] += 1
    now = time.time()
    hits = [t for t in _chat_hits.get(uid, []) if now - t < 3600]
    if len(hits) >= CHAT_PER_HOUR:
        raise HTTPException(429, "Too many messages, try again later")
    _chat_hits[uid] = hits + [now]
    weather, failed = None, False
    city = sv.extract_city_from_prompt(req.message, "") or req.city
    if city:
        w = sv.get_weather(city)
        if not w.get("ok", True) and req.city and city != req.city:
            w = sv.get_weather(req.city)
        weather, failed = (w if w.get("ok", True) else None), not w.get("ok", True)
    history = [h.model_dump() for h in req.history if h.role in ("user", "assistant")]
    rows = sv.list_rows(uid, with_embedding=True)
    lang = "en" if req.lang == "en" else "mixed"
    result = rag.answer(uid, req.message, history, weather, rows, honest=req.honest, lang=lang, city=city, gender=req.gender)
    if failed:
        note = (
            "(Could not load the weather for that city, so weather was not considered.)"
            if lang == "en"
            else "(City ka mausam load nahi ho saka, isliye mausam ka hisab nahi lagaya.)"
        )
        result["reply"] = (result["reply"] + " " + note).strip()
    return result


@app.get("/weather/live")
def live_weather(
    city: str = "Lahore",
    prompt: str = "",
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    uid: str = Depends(current_user),
):
    target = sv.extract_city_from_prompt(prompt, city)
    parsed_place, parsed_lat, parsed_lon = sv.parse_location_input(target, fallback_city=city or "Lahore")
    use_lat = lat if lat is not None else parsed_lat
    use_lon = lon if lon is not None else parsed_lon
    return sv.get_weather(parsed_place, lat=use_lat, lon=use_lon)


@app.post("/garments/smart-upload")
def smart_upload_garment(file: UploadFile = File(...), force: bool = False, uid: str = Depends(current_user)):
    limit(uid, "upload", 30)
    with _TRYON_LOCK:
        _METRICS["tag_req"] += 1
    existing = len(sv.list_rows(uid))
    if existing >= MAX_GARMENTS:
        raise HTTPException(400, "garment limit reached")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    analysis = sv.analyze_garment_image(data, mime=file.content_type or "image/jpeg")
    if not analysis["is_clothing"]:
        raise HTTPException(422, analysis.get("reason") or "This does not look like a piece of clothing or accessory.")

    saved_items = []
    for item in analysis["items"]:
        if existing + len(saved_items) >= MAX_GARMENTS:
            break
        cat = item.get("category", "unknown")
        item_hash = imaging.dhash(item["image_bytes"])
        colors = item.get("colors") or []
        if not force and _find_duplicate_garment(uid, item_hash, colors[0] if colors else None):
            continue
        path, url = sv.upload_image(uid, item["image_bytes"], "image/jpeg")
        row = _insert_garment_with_hash({
            "user_id": uid,
            "image_url": url,
            "storage_path": path,
            "category": cat,
            "colors": item.get("colors", []),
            "pattern": item.get("pattern", "other"),
            "formality": item.get("formality", 2),
            "seasons": item.get("seasons", []),
            "size": _default_size_for_category(cat),
        }, item_hash)
        saved_items.append(sv.row_to_garment(row))
    if not saved_items:
        raise HTTPException(409, "Duplicate item: this is already in your wardrobe.")
    return {"count": len(saved_items), "garments": saved_items}


class FitCheckRequest(BaseModel):
    garment_categories: List[str] = []
    garment_sizes: List[Optional[str]] = []


@app.post("/try-on/fit-check")
def try_on_fit_check(body: FitCheckRequest, uid: str = Depends(current_user)):
    try:
        profile = sv.get_profile(uid) or {}
    except Exception as e:
        sv.log_err("get_profile during fit-check failed", e)
        profile = {}
    notes = build_outfit_fit_notes(profile, body.garment_categories, body.garment_sizes)
    return {"ok": True, "profile": profile, "fit_notes": notes}


@app.post("/try-on/photo")
def try_on_photo(body: PhotoTryOnRequest, uid: str = Depends(current_user)):
    limit(uid, "tryon", 10)
    person_bytes, garment_list = _prepare_tryon_inputs(body)
    try:
        profile = sv.get_profile(uid)
    except Exception as e:
        sv.log_err("get_profile during try-on failed", e)
        profile = None

    fit_notes = build_outfit_fit_notes(profile, body.garment_categories, body.garment_sizes)
    prompt = build_vton_prompt(body.garment_categories, body.garment_sizes, mode=body.mode)
    try:
        out_bytes = _run_tryon_with_prompt(
            person_bytes,
            garment_list,
            profile=profile,
            garment_categories=body.garment_categories,
            garment_sizes=body.garment_sizes,
            mode=body.mode,
        )
        out_bytes = sv.composite_tryon(person_bytes, out_bytes, body.garment_categories or [])
        out_bytes = _safe_restore_face(person_bytes, out_bytes)
        norm_out = imaging.normalize(out_bytes) or out_bytes
        encoded = base64.b64encode(norm_out).decode("ascii")
        return {"ok": True, "image_base64": encoded, "fit_notes": fit_notes, "vton_prompt": prompt}
    except Exception as e:
        sv.log_err("try-on failed", e)
        msg = str(e)
        if "footwear" in msg.lower():
            raise HTTPException(
                503,
                "Shoes/footwear try-on is currently busy. Please retry in a minute or select a shirt/pant.",
            )
        raise HTTPException(
            503,
            f"Virtual try-on unavailable ({type(e).__name__}: {msg[:140]}). Please try again in a moment.",
        )


@app.post("/try-on/start")
def try_on_start(
    body: PhotoTryOnRequest,
    background_tasks: BackgroundTasks,
    uid: str = Depends(current_user),
):
    payload = body.model_dump()
    prompt = build_vton_prompt(body.garment_categories, body.garment_sizes, mode=body.mode)
    cache_key = _tryon_cache_key({"uid": uid, "vton_prompt": prompt, **payload})
    now = time.time()

    with _TRYON_LOCK:
        _METRICS["tryon_start"] += 1
        _prune_tryon()
        cached = _TRYON_CACHE.get(cache_key)
        if cached and now - cached[0] < TRYON_TTL:
            _METRICS["tryon_done"] += 1
            return {"job_id": "cached", "status": "done", "result": cached[1]}
        if any(j["user_id"] == uid and j["status"] in ("queued", "processing")
               and now - j["created"] < JOB_TTL for j in _TRYON_JOBS.values()):
            raise HTTPException(429, "Your previous try-on is still running")

    limit(uid, "tryon", 10)

    person_bytes, garment_list = _prepare_tryon_inputs(body)
    try:
        profile = sv.get_profile(uid)
    except Exception as e:
        sv.log_err("get_profile during try-on failed", e)
        profile = None

    fit_notes = build_outfit_fit_notes(profile, body.garment_categories, body.garment_sizes)
    job_id = str(uuid.uuid4())
    with _TRYON_LOCK:
        _TRYON_JOBS[job_id] = {
            "status": "queued",
            "created": time.time(),
            "user_id": uid,
            "result": None,
            "error": None,
        }

    def work():
        with _TRYON_LOCK:
            _TRYON_JOBS[job_id]["status"] = "processing"
        try:
            out_bytes = _run_tryon_with_prompt(
                person_bytes,
                garment_list,
                profile=profile,
                garment_categories=body.garment_categories,
                garment_sizes=body.garment_sizes,
                mode=body.mode,
            )
            out_bytes = sv.composite_tryon(person_bytes, out_bytes, body.garment_categories or [])
            out_bytes = _safe_restore_face(person_bytes, out_bytes)
            norm_out = imaging.normalize(out_bytes) or out_bytes
            encoded = base64.b64encode(norm_out).decode("ascii")
            result = {
                "ok": True,
                "image_base64": encoded,
                "fit_notes": fit_notes,
                "vton_prompt": prompt,
            }
            with _TRYON_LOCK:
                _TRYON_JOBS[job_id]["result"] = result
                _TRYON_JOBS[job_id]["status"] = "done"
                _TRYON_CACHE[cache_key] = (time.time(), result)
                _prune_tryon()
                _METRICS["tryon_done"] += 1
        except Exception as e:
            sv.log_err("async try-on failed", e)
            with _TRYON_LOCK:
                _TRYON_JOBS[job_id]["status"] = "failed"
                _TRYON_JOBS[job_id]["error"] = str(e)
                _METRICS["tryon_fail"] += 1

    background_tasks.add_task(work)
    return {"job_id": job_id, "status": "queued"}


@app.get("/try-on/status/{job_id}")
def try_on_status(job_id: str, uid: str = Depends(current_user)):
    with _TRYON_LOCK:
        job = _TRYON_JOBS.get(job_id)
    if not job or job["user_id"] != uid:
        raise HTTPException(404, "Job not found")
    return {
        "job_id": job_id,
        "status": job["status"],
        "result": job["result"],
        "error": job["error"],
    }


@app.post("/try-on/validate-person")
def validate_tryon_person(body: EstimateMeasurementsBody, uid: str = Depends(current_user)):
    try:
        raw = base64.b64decode(body.image_base64.split(",", 1)[-1])
    except Exception:
        raise HTTPException(400, "Invalid base64 image.")
    norm = imaging.normalize(raw, max_side=768)
    if norm is None:
        raise HTTPException(400, "Unsupported image format.")
    return sv.validate_vton_person_photo(norm)


@app.post("/try-on/decart-token")
async def decart_session_token(uid: str = Depends(current_user)):
    api_key = os.environ.get("DECART_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            501,
            "Live camera try-on is configured for web demo / future Pro subscription (DECART_API_KEY not set).",
        )
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.post(
            "https://api.decart.ai/v1/client/tokens",
            headers={"Authorization": f"Bearer {api_key}"},
        )
        if r.status_code >= 400:
            raise HTTPException(502, "Failed to create Decart live try-on token.")
        return r.json()


class EstimateMeasurementsBody(BaseModel):
    image_base64: str = Field(..., min_length=20)


@app.post("/profile/estimate-measurements")
def estimate_measurements_route(body: EstimateMeasurementsBody, uid: str = Depends(current_user)):
    limit(uid, "measure", 10)
    try:
        raw = base64.b64decode(body.image_base64.split(",", 1)[-1])
    except Exception:
        raise HTTPException(400, "Invalid base64 image.")
    norm = imaging.normalize(raw, max_side=768)
    if norm is None:
        raise HTTPException(400, "Unsupported image format.")
    try:
        est = sv.estimate_body_measurements(norm)
        return {"ok": True, "measurements": est}
    except Exception as e:
        sv.log_err("estimate_measurements failed", e)
        raise HTTPException(502, "Could not estimate measurements from photo right now.")


@app.get("/profile/measurements")
def get_measurements(uid: str = Depends(current_user)):
    try:
        row = sv.get_profile(uid)
        return {"ok": True, "profile": row}
    except Exception as e:
        sv.log_err("get_measurements failed", e)
        return {"ok": False, "profile": None}


@app.put("/profile/measurements")
def save_measurements(body: MeasurementsBody, uid: str = Depends(current_user)):
    try:
        row = sv.upsert_profile(uid, body.model_dump())
        return {"ok": True, "profile": row}
    except Exception as e:
        sv.log_err("save_measurements failed", e)
        raise HTTPException(500, "Could not save profile measurements in database.")


@app.get("/saved")
def saved(uid: str = Depends(current_user)):
    gmap = {r["id"]: sv.row_to_garment(r) for r in sv.list_rows(uid)}
    return [
        {
            "id": s["id"],
            "name": s["name"],
            "occasion": s["occasion"],
            "why": s["explanation"],
            "confidence": round((s["score"] or 0) / 100, 2),
            "createdAt": s["created_at"],
            "items": [gmap[i] for i in s["item_ids"] if i in gmap],
        }
        for s in sv.list_saved(uid)
    ]


@app.post("/saved")
def save_outfit(body: SavedIn, uid: str = Depends(current_user)):
    owned = {r["id"] for r in sv.list_rows(uid)}
    if not set(body.itemIds) <= owned:
        raise HTTPException(400, "unknown item")
    row = sv.insert_saved({
        "user_id": uid,
        "name": body.name,
        "occasion": body.occasion,
        "item_ids": body.itemIds,
        "explanation": body.why,
        "score": round(body.confidence * 100),
    })
    return {"id": row["id"]}


@app.delete("/saved/{sid}")
def remove_saved(sid: uuid.UUID, uid: str = Depends(current_user)):
    return {"deleted": sv.delete_saved(uid, sid)}


@app.delete("/me")
def delete_everything(uid: str = Depends(current_user)):
    cutouts.remove(uid, [r["id"] for r in sv.list_rows(uid)])
    sv.delete_account(uid)
    return {"deleted": True}


# ---- Outfit planner + style stats ----
_UUID_RE = re.compile(r"^[0-9a-fA-F-]{36}$")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class PlannerEntry(BaseModel):
    date_str: str
    garment_ids: List[str] = []


@app.get("/stats/style")
def style_stats(uid: str = Depends(current_user)):
    return sv.style_stats(uid)


@app.get("/planner")
def planner_list(uid: str = Depends(current_user)):
    return {"entries": sv.planner_list(uid)}


@app.put("/planner")
def planner_save(body: PlannerEntry, uid: str = Depends(current_user)):
    if not _DATE_RE.match(body.date_str):
        raise HTTPException(400, "date_str must look like 2026-12-22")
    ids = body.garment_ids[:8]
    if any(not _UUID_RE.match(i) for i in ids):
        raise HTTPException(400, "Bad garment id")
    mine = {r["id"] for r in sv.list_rows(uid)}
    ids = [i for i in ids if i in mine]
    return {"ok": True, "entry": sv.planner_save(uid, body.date_str, ids)}
