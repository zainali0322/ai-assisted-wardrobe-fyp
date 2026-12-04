# main.py - FastAPI routes. Shapes app ke mobile/src/types/index.ts se mel khate hain.
import json, os, re, time
from typing import List, Optional
import httpx
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

import imaging
import rag
import services as sv
from outfits import build_outfits

MAX_GARMENTS = 60              # free Gemini/Supabase quota bachane ke liye
MAX_BYTES = 8 * 1024 * 1024
CHAT_PER_HOUR = 30
TAG_FIELDS = {"category", "colors", "pattern", "formality", "seasons"}

app = FastAPI(title="Smart Wardrobe API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
_chat_hits = {}                # user_id -> [timestamps]


@app.middleware("http")
async def log_requests(request: Request, call_next):
    """Terminal mein dikhata hai ke request AAYI (->) aur kitni der mein khatam hui (<-).
    Agar "->" dikhe lekin "<-" nahi, to server abhi us request pe kaam kar raha hai (jaise Gemini ka intezar)."""
    started = time.time()
    print("->", request.method, request.url.path, "size:", request.headers.get("content-length", "?"), flush=True)
    response = await call_next(request)
    print("<-", request.method, request.url.path, response.status_code, "%.1fs" % (time.time() - started), flush=True)
    return response


def current_user(authorization: str = Header("")) -> str:
    """Har request pe Supabase login token check karke user id deta hai."""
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


class GarmentPatch(BaseModel):
    category: Optional[str] = None
    colors: Optional[List[str]] = None
    pattern: Optional[str] = None
    formality: Optional[int] = Field(None, ge=1, le=5)
    seasons: Optional[List[str]] = None
    isAvailable: Optional[bool] = None
    userVerified: Optional[bool] = None


class ChatTurn(BaseModel):
    role: str
    text: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    history: List[ChatTurn] = []
    city: Optional[str] = None


class SavedIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    occasion: str = ""
    itemIds: List[str] = Field(..., min_length=1, max_length=8)
    why: str = ""
    confidence: float = Field(0, ge=0, le=1)


@app.get("/health")
def health():
    try:
        sv.db_ping()
        return {"ok": True, "db": True}
    except Exception:
        return {"ok": True, "db": False}      # API zinda hai, DB check fail


@app.get("/garments")
def garments(uid: str = Depends(current_user)):
    return [sv.row_to_garment(r) for r in sv.list_rows(uid)]


@app.post("/garments")
def add_garment(file: UploadFile = File(...), uid: str = Depends(current_user)):
    if len(sv.list_rows(uid)) >= MAX_GARMENTS:
        raise HTTPException(400, "garment limit reached")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    photo = imaging.normalize(data)               # seedhi, chhoti, RGB JPEG
    if photo is None:
        raise HTTPException(400, "unsupported image")
    t0 = time.time()
    tags = sv.tag_garment(imaging.shrink_for_vision(photo), "image/jpeg")   # Gemini ko chhoti photo
    print("   gemini tags: %.1fs -> %s" % (time.time() - t0, tags["category"]), flush=True)
    if not tags.pop("is_clothing", True):
        raise HTTPException(422, "This does not look like a piece of clothing. Please photograph one item of clothing.")
    cropped = imaging.crop_to_box(photo, tags.pop("box", None))   # sirf kapde wala hissa
    t0 = time.time()
    path, url = sv.upload_image(uid, cropped, "image/jpeg")
    print("   photo stored: %.1fs" % (time.time() - t0), flush=True)
    row = sv.insert_row({"user_id": uid, "image_url": url, "storage_path": path,
                         "category": tags["category"], "colors": tags["colors"],
                         "pattern": tags["pattern"], "formality": tags["formality"],
                         "seasons": tags["seasons"]})
    return sv.row_to_garment(row)


@app.patch("/garments/{gid}")
def patch_garment(gid: str, p: GarmentPatch, uid: str = Depends(current_user)):
    m = {"category": "category", "colors": "colors", "pattern": "pattern", "formality": "formality",
         "seasons": "seasons", "isAvailable": "is_available", "userVerified": "user_verified"}
    fields = p.model_dump(exclude_none=True)
    patch = {m[k]: v for k, v in fields.items()}
    if not patch:
        raise HTTPException(400, "nothing to update")
    if TAG_FIELDS & set(fields):
        patch["embedding"] = None                 # tags badle: search vector dobara banega
    row = sv.update_row(uid, gid, patch)
    if not row:
        raise HTTPException(404, "not found")
    return sv.row_to_garment(row)


@app.delete("/garments/{gid}")
def remove_garment(gid: str, uid: str = Depends(current_user)):
    return {"deleted": sv.delete_rows(uid, gid)}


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


@app.post("/chat")
def chat(req: ChatRequest, uid: str = Depends(current_user)):
    now = time.time()
    hits = [t for t in _chat_hits.get(uid, []) if now - t < 3600]
    if len(hits) >= CHAT_PER_HOUR:
        raise HTTPException(429, "Too many messages, try again later")
    _chat_hits[uid] = hits + [now]
    weather, failed = None, False
    city = sv.extract_city_from_prompt(req.message, "") or req.city      # "Islamabad ja raha hoon" -> Islamabad
    if city:
        w = sv.get_weather(city)                      # aaj ka mausam, us shehar ke apne waqt ke hisab se
        if not w.get("ok", True) and req.city and city != req.city:
            w = sv.get_weather(req.city)              # manzil nahi mili: apne shehar ka mausam
        weather, failed = (w if w.get("ok", True) else None), not w.get("ok", True)
    history = [h.model_dump() for h in req.history if h.role in ("user", "assistant")]
    rows = sv.list_rows(uid, with_embedding=True)
    result = rag.answer(uid, req.message, history, weather, rows)
    if failed:
        result["reply"] = (result["reply"] + " (City ka mausam load nahi ho saka, isliye mausam ka hisab nahi lagaya.)").strip()
    return result


@app.get("/weather/live")
def live_weather(city: str = "Lahore", prompt: str = "", lat: Optional[float] = None, lon: Optional[float] = None,
                 uid: str = Depends(current_user)):
    target = sv.extract_city_from_prompt(prompt, city)
    parsed_place, parsed_lat, parsed_lon = sv.parse_location_input(target, fallback_city=city or "Lahore")
    use_lat = lat if lat is not None else parsed_lat
    use_lon = lon if lon is not None else parsed_lon
    return sv.get_weather(parsed_place, lat=use_lat, lon=use_lon)


@app.post("/garments/smart-upload")
def smart_upload_garment(file: UploadFile = File(...), uid: str = Depends(current_user)):
    existing = len(sv.list_rows(uid))
    if existing >= MAX_GARMENTS:
        raise HTTPException(400, "garment limit reached")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    analysis = sv.analyze_garment_image(data, mime=file.content_type or "image/jpeg")
    if not analysis["is_clothing"]:
        raise HTTPException(422, analysis.get("reason") or "This does not look like a piece of clothing.")

    saved_items = []
    for item in analysis["items"]:
        if existing + len(saved_items) >= MAX_GARMENTS:
            break
        path, url = sv.upload_image(uid, item["image_bytes"], "image/jpeg")
        row = sv.insert_row({
            "user_id": uid,
            "image_url": url,
            "storage_path": path,
            "category": item.get("category", "unknown"),
            "colors": item.get("colors", []),
            "pattern": item.get("pattern", "other"),
            "formality": item.get("formality", 2),
            "seasons": item.get("seasons", []),
        })
        saved_items.append(sv.row_to_garment(row))
    return {"count": len(saved_items), "garments": saved_items}


@app.post("/try-on/photo")
def try_on_photo(
    person_image: UploadFile = File(...),
    garment_image: Optional[UploadFile] = File(None),
    garment_url: Optional[str] = Form(None),
    garment_urls: Optional[str] = Form(None),
    uid: str = Depends(current_user),
):
    person_raw = person_image.file.read()
    person_bytes = imaging.normalize(person_raw)
    if person_bytes is None:
        raise HTTPException(400, "Unsupported person photo.")

    garment_list: List[bytes] = []
    if garment_image is not None:
        raw_g = garment_image.file.read()
        norm_g = imaging.normalize(raw_g)
        if norm_g is None:
            raise HTTPException(400, "Unsupported garment image.")
        garment_list.append(norm_g)
    else:
        urls: List[str] = []
        if garment_urls:
            try:
                parsed = json.loads(garment_urls)
                if isinstance(parsed, list):
                    urls = [str(u).strip() for u in parsed if str(u).strip()][:3]
            except Exception:
                raise HTTPException(400, "Invalid garment_urls JSON.")
        elif garment_url:
            urls = [garment_url.strip()]

        if not urls:
            raise HTTPException(400, "Provide garment_image, garment_url, or garment_urls.")

        with httpx.Client(timeout=20.0, follow_redirects=True) as client:
            for url in urls:
                resp = client.get(url)
                if resp.status_code != 200:
                    raise HTTPException(400, f"Could not download garment image from URL: {url}")
                norm_g = imaging.normalize(resp.content)
                if norm_g is None:
                    raise HTTPException(400, "Downloaded URL is not a valid image.")
                garment_list.append(norm_g)

    try:
        current_person = person_bytes
        for g_bytes in garment_list:
            current_person = sv.run_free_photo_tryon(current_person, g_bytes)
        return Response(content=current_person, media_type="image/jpeg")
    except Exception as e:
        sv.log_err("try-on failed", e)
        raise HTTPException(503, "Virtual try-on service is busy or unavailable right now. Try again shortly.")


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


class MeasurementsBody(BaseModel):
    preferred_unit: str = "in"
    city: str = "Lahore"
    fit_preference: str = "regular"
    height_cm: Optional[float] = None
    chest_cm: Optional[float] = None
    shoulder_cm: Optional[float] = None
    waist_cm: Optional[float] = None
    hip_cm: Optional[float] = None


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
    return [{"id": s["id"], "name": s["name"], "occasion": s["occasion"], "why": s["explanation"],
             "confidence": round((s["score"] or 0) / 100, 2), "createdAt": s["created_at"],
             "items": [gmap[i] for i in s["item_ids"] if i in gmap]}
            for s in sv.list_saved(uid)]


@app.post("/saved")
def save_outfit(body: SavedIn, uid: str = Depends(current_user)):
    owned = {r["id"] for r in sv.list_rows(uid)}
    if not set(body.itemIds) <= owned:
        raise HTTPException(400, "unknown item")
    row = sv.insert_saved({"user_id": uid, "name": body.name, "occasion": body.occasion,
                           "item_ids": body.itemIds, "explanation": body.why,
                           "score": round(body.confidence * 100)})
    return {"id": row["id"]}


@app.delete("/saved/{sid}")
def remove_saved(sid: str, uid: str = Depends(current_user)):
    return {"deleted": sv.delete_saved(uid, sid)}


@app.delete("/me")
def delete_everything(uid: str = Depends(current_user)):    # Profile > "Delete my account"
    sv.delete_account(uid)
    return {"deleted": True}
