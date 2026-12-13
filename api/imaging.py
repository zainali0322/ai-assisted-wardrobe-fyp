# imaging.py - normalize phone photos, crop to Gemini's bounding box, and AI background removal
import os
import tempfile
from io import BytesIO
from typing import Optional
from urllib.parse import urlparse

import httpx
from PIL import Image, ImageOps

MAX_SIDE = 1280
VISION_SIDE = 768
JPEG_QUALITY = 86
STUDIO_BG = (246, 245, 242, 255)  # one light background for every cut-out (phone-made or server-made)

try:
    from rembg import remove as _rembg_remove  # optional local ML background remover
except Exception:
    _rembg_remove = None


def normalize(data: bytes) -> Optional[bytes]:
    """Decode JPEG/PNG/WebP/HEIC, apply EXIF orientation, resize, and re-encode as clean RGB JPEG."""
    try:
        im = Image.open(BytesIO(data))
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, STUDIO_BG)
            im = Image.alpha_composite(bg, rgba).convert("RGB")
        else:
            im = im.convert("RGB")
        w, h = im.size
        if max(w, h) > MAX_SIDE:
            scale = MAX_SIDE / float(max(w, h))
            im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
        buf = BytesIO()
        im.save(buf, format="JPEG", quality=JPEG_QUALITY, optimize=True)
        return buf.getvalue()
    except Exception:
        return None


def shrink_for_vision(data: bytes) -> bytes:
    """Smaller copy sent to Gemini so tagging stays fast."""
    im = Image.open(BytesIO(data)).convert("RGB")
    w, h = im.size
    if max(w, h) > VISION_SIDE:
        scale = VISION_SIDE / float(max(w, h))
        im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
    buf = BytesIO()
    im.save(buf, format="JPEG", quality=78, optimize=True)
    return buf.getvalue()


def _composite_studio(rgba: Image.Image) -> Image.Image:
    """Place transparent cutout on a clean light studio background."""
    cut = rgba.convert("RGBA")
    bg = Image.new("RGBA", cut.size, STUDIO_BG)
    return Image.alpha_composite(bg, cut).convert("RGB")


def _is_hf_url(url: str) -> bool:
    p = urlparse(url)
    host = p.hostname or ""
    return p.scheme == "https" and (host == "huggingface.co" or host.endswith((".hf.space", ".huggingface.co")))


def _hf_remove_bg(im: Image.Image) -> Optional[Image.Image]:
    """Free Hugging Face background removal via Gradio spaces (no local GPU needed)."""
    try:
        from gradio_client import Client, handle_file
    except Exception:
        return None

    hf_token = (os.environ.get("HF_TOKEN") or "").strip() or None
    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
        im.save(tf.name, format="JPEG", quality=88)
        tmp_path = tf.name

    spaces = [
        ("not-lain/background-removal", "/image"),
        ("briaai/BRIA-RMBG-1.4", "/predict"),
    ]
    try:
        for space_id, api_name in spaces:
            try:
                client = Client(space_id, token=hf_token)
                res = client.predict(handle_file(tmp_path), api_name=api_name)
                item = res[0] if isinstance(res, (list, tuple)) else res
                out_path = item.get("path") or item.get("url") if isinstance(item, dict) else item
                if isinstance(out_path, str) and out_path.startswith(("http://", "https://")):
                    if not _is_hf_url(out_path):
                        continue
                    r = httpx.get(out_path, timeout=20.0, follow_redirects=False)
                    r.raise_for_status()
                    cut = Image.open(BytesIO(r.content)).convert("RGBA")
                    return _composite_studio(cut)
                if isinstance(out_path, str) and os.path.exists(out_path):
                    cut = Image.open(out_path).convert("RGBA")
                    return _composite_studio(cut)
            except Exception:
                continue
        return None
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


def _already_clean(im: Image.Image, size: int = 64, need: float = 0.92) -> bool:
    """True if the border is plain light background (cut out on the phone, or a studio shot),
    so the slow server-side AI background removal can be skipped."""
    small = im.convert("RGB").resize((size, size), Image.Resampling.BILINEAR)
    px = small.load()
    edge = []
    for i in range(size):
        edge += [px[i, 0], px[i, size - 1], px[0, i], px[size - 1, i]]
    ok = sum(1 for p in edge if min(p) >= 236 and max(p) - min(p) <= 14)
    return ok / len(edge) >= need


def _clean_studio_background(im: Image.Image) -> Image.Image:
    """Use AI segmentation (rembg or HF RMBG) only; if unavailable, keep crisp original crop intact."""
    if _rembg_remove is not None:
        try:
            return _composite_studio(_rembg_remove(im))
        except Exception:
            pass

    hf_out = _hf_remove_bg(im)
    if hf_out is not None:
        return hf_out

    # Safe fallback: never erase garment pixels with color heuristics
    return im


def crop_to_box(data: bytes, box: Optional[list], clean_bg: bool = False) -> bytes:
    """Crop garment to Gemini's [ymin, xmin, ymax, xmax] (0..1000) with 6% padding and optional AI bg removal."""
    im = Image.open(BytesIO(data)).convert("RGB")
    w, h = im.size
    if isinstance(box, list) and len(box) == 4:
        try:
            ymin, xmin, ymax, xmax = [float(v) for v in box]
            if xmax > xmin and ymax > ymin:
                pad_x = (xmax - xmin) * 0.06
                pad_y = (ymax - ymin) * 0.06
                left = max(0, int(((xmin - pad_x) / 1000.0) * w))
                top = max(0, int(((ymin - pad_y) / 1000.0) * h))
                right = min(w, int(((xmax + pad_x) / 1000.0) * w))
                bottom = min(h, int(((ymax + pad_y) / 1000.0) * h))
                if right - left >= 40 and bottom - top >= 40:
                    im = im.crop((left, top, right, bottom))
        except Exception:
            pass

    if clean_bg and not _already_clean(im):
        im = _clean_studio_background(im)

    buf = BytesIO()
    im.save(buf, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    return buf.getvalue()