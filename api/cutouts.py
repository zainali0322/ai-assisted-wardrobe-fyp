"""Transparent PNG cut-outs for the outfit collage. Stored next to the photos; no DB change."""
from io import BytesIO
import os

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException
from PIL import Image, ImageChops
from pydantic import BaseModel, Field

import imaging
import services as sv

router = APIRouter()
_cloth_session = None
_unusable = set()  # photos we could not turn into clothes only (until restart)

# Keep false on Render free tier (512 MB RAM) to prevent OOM crashes.
# Set true only on your laptop when batch-generating cutouts into Supabase.
CUTOUTS_ENABLED = os.getenv("CUTOUTS_ENABLED", "false").lower() == "true"

LOWER = ("pant", "jean", "trouser", "short", "shalwar", "skirt", "chino", "bottom")
FULL = ("kurta", "dress", "suit", "gown", "kameez", "abaya", "burqa", "jilbab")
CLOTHES = LOWER + FULL + ("shirt", "top", "jacket", "coat", "sweater", "hoodie", "blazer", "cardigan", "waistcoat")


def _user(authorization: str = Header("")) -> str:
    try:
        return sv.verify_token(authorization.split(" ", 1)[1])
    except Exception:
        raise HTTPException(401, "Invalid or expired login token")


def _path(uid: str, gid: str) -> str:
    return "%s/cutouts2/%s.png" % (uid, gid)


def _public(path: str) -> str:
    return "%s/storage/v1/object/public/%s/%s" % (sv.SB_URL, sv.BUCKET, path)


def _has_skin(cut: Image.Image) -> bool:
    """A rough check for a person left in the picture."""
    pixels = cut.resize((96, 96))
    colours = pixels.convert("RGB").convert("YCbCr").getdata()
    solid = [c for c, a in zip(colours, pixels.getchannel("A").getdata()) if a > 128]
    skin = sum(1 for y, cb, cr in solid if y > 60 and 77 <= cb <= 127 and 135 <= cr <= 173)
    return bool(solid) and skin / len(solid) > 0.03


def _cut(photo: Image.Image, category: str):
    """Clothes only: never return a picture with a person in it."""
    global _cloth_session
    whole = imaging._rembg_remove(photo, session=imaging._get_rembg_session()).convert("RGBA")
    if not imaging._mask_ok(whole, min_cover=0.03):
        return None
    name = category.lower()
    if not any(word in name for word in CLOTHES):
        return whole  # shoes and accessories
    if _cloth_session is None:
        _cloth_session = imaging._rembg_new_session("u2net_cloth_seg")
    part = "lower" if any(w in name for w in LOWER) else "full" if any(w in name for w in FULL) else "upper"
    cloth = imaging._rembg_remove(photo, session=_cloth_session, cc=part).convert("RGBA")
    alpha = ImageChops.multiply(cloth.getchannel("A"), whole.getchannel("A"))
    covered = sum(alpha.histogram()[128:])
    if covered >= 0.12 * sum(whole.getchannel("A").histogram()[128:]):
        result = photo.convert("RGBA")
        result.putalpha(alpha)
        return result
    return None if _has_skin(whole) else whole


def _has_cached(path: str) -> bool:
    try:
        return httpx.head(_public(path), timeout=5).status_code == 200
    except Exception:
        return False


def _already_transparent(im: Image.Image) -> bool:
    """True if the image already has a transparent background (alpha border), so rembg can be skipped."""
    if "A" not in im.getbands():
        return False
    alpha = im.getchannel("A")
    w, h = alpha.size
    if w < 4 or h < 4:
        return False
    corners = [alpha.getpixel((0, 0)), alpha.getpixel((w - 1, 0)), alpha.getpixel((0, h - 1)), alpha.getpixel((w - 1, h - 1))]
    return sum(1 for a in corners if a < 32) >= 3 and imaging._mask_ok(im, min_cover=0.02)


def _make(uid: str, row: dict, allow_generate: bool = True):
    path = _path(uid, row["id"])
    # 1. Always return cached cutout if it already exists in Supabase Storage
    if _has_cached(path):
        return _public(path), False

    if not allow_generate or row["id"] in _unusable:
        return None, False

    photo = httpx.get(row["image_url"], timeout=10).content
    raw_pil = Image.open(BytesIO(photo))
    cat = row.get("category") or ""

    if _already_transparent(raw_pil):
        cut = raw_pil.convert("RGBA")
    elif CUTOUTS_ENABLED and imaging._rembg_remove is not None:
        cut = _cut(raw_pil.convert("RGB"), cat)
    else:
        cut = imaging._hf_remove_bg_rgba(raw_pil.convert("RGB"), min_cover=0.02 if imaging.is_accessory(cat) else 0.03)

    if cut is None:
        _unusable.add(row["id"])
        return None, True

    out = BytesIO()
    bbox = cut.getbbox()
    (cut.crop(bbox) if bbox else cut).save(out, "PNG")
    httpx.post(
        "%s/storage/v1/object/%s/%s" % (sv.SB_URL, sv.BUCKET, path),
        headers={**sv.HDR, "Content-Type": "image/png", "x-upsert": "true"},
        content=out.getvalue(),
        timeout=15,
    ).raise_for_status()
    return _public(path), True


def cache_cutout_from_bytes(uid: str, gid: str, image_bytes: bytes, category: str = ""):
    """Generate and cache the transparent PNG cutout once at upload time when local rembg is enabled."""
    path = _path(uid, gid)
    if _has_cached(path):
        return _public(path)
    if not (CUTOUTS_ENABLED and imaging._rembg_remove is not None):
        return None
    raw_pil = Image.open(BytesIO(image_bytes))
    cut = raw_pil.convert("RGBA") if _already_transparent(raw_pil) else _cut(raw_pil.convert("RGB"), category)
    if cut is None:
        return None
    out = BytesIO()
    bbox = cut.getbbox()
    (cut.crop(bbox) if bbox else cut).save(out, "PNG")
    httpx.post(
        "%s/storage/v1/object/%s/%s" % (sv.SB_URL, sv.BUCKET, path),
        headers={**sv.HDR, "Content-Type": "image/png", "x-upsert": "true"},
        content=out.getvalue(),
        timeout=15,
    ).raise_for_status()
    return _public(path)


def remove(uid: str, ids: list) -> None:
    """Delete cut-outs when items or the account are deleted."""
    if not ids:
        return
    try:
        httpx.request(
            "DELETE",
            "%s/storage/v1/object/%s" % (sv.SB_URL, sv.BUCKET),
            headers=sv.HDR,
            json={"prefixes": [p for i in ids for p in (_path(uid, i), "%s/cutouts/%s.png" % (uid, i))]},
            timeout=15,
        ).raise_for_status()
    except Exception as e:
        sv.log_err("cut-out delete failed", e)


class CutoutRequest(BaseModel):
    ids: list[str] = Field(..., max_length=16)


@router.post("/cutouts")
def cutouts(body: CutoutRequest, uid: str = Depends(_user)):
    result = {}
    generated = 0
    for row in sv.list_rows(uid):  # only the caller's own items
        if row["id"] in body.ids:
            try:
                url, did_generate = _make(uid, row, allow_generate=generated < 4)
                if did_generate:
                    generated += 1
            except Exception as e:
                sv.log_err("cut-out failed", e)
                url = None
            result[row["id"]] = url or ""  # "" tells the app to leave this item out
    return result
