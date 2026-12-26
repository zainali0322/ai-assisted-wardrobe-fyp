# imaging.py - normalize phone photos, crop items (clothes AND small accessories like watch / haar), clean background
import os
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from io import BytesIO
from typing import Optional
from urllib.parse import urlparse

import httpx
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = 40_000_000  # refuse "decompression bombs": a tiny file that unpacks to gigabytes of RAM

MAX_SIDE = 1280          # normal working size of an uploaded photo
HI_SIDE = 2560           # bigger copy used to crop SMALL things (watch, haar) with enough detail
VISION_SIDE = 768
OUT_SIDE = 1024          # stored garment photos are never bigger than this
JPEG_QUALITY = 86
STUDIO_BG = (246, 245, 242, 255)  # one light background for every cut-out
WHITE = (255, 255, 255, 255)

ACCESSORY_WORDS = ("watch", "bracelet", "haar", "necklace", "jewelry", "jewellery", "ring", "chain", "pendant")
ACC_MIN_SIDE = 15.0      # accessories are small: a watch can be only ~2% of the photo width
ACC_PAD = 0.22           # extra context around a small item (strap, chain) so it is not cut tight
ACC_MIN_PX = 320         # tiny crops are enlarged to this before background removal (models need pixels)

REMBG_MODEL = os.environ.get("REMBG_MODEL", "isnet-general-use")  # "silueta" = 43 MB, for small servers
HF_TIMEOUT = float(os.environ.get("HF_BG_TIMEOUT", "35"))
DEFAULT_HF_SPACES = "not-lain/background-removal|/image,briaai/BRIA-RMBG-1.4|/predict"

try:
    from rembg import new_session as _rembg_new_session, remove as _rembg_remove  # optional local ML remover
except Exception:  # not installed
    _rembg_new_session = None
    _rembg_remove = None

_rembg_session = None
LAST_BG = {"engine": None, "seconds": None, "note": ""}  # what the last background cleanup really used


def _note_bg(engine: str, t0: float, note: str = "") -> None:
    LAST_BG.update({"engine": engine, "seconds": round(time.time() - t0, 1), "note": note})
    print("   [bg] engine=%s %.1fs %s" % (engine, time.time() - t0, note), flush=True)


def bg_status() -> dict:
    """Shown at server start and in /health so it is obvious WHICH background remover can run."""
    try:
        import gradio_client  # noqa: F401
        hf = True
    except Exception:
        hf = False
    return {
        "rembg": _rembg_remove is not None,
        "rembg_model": REMBG_MODEL if _rembg_remove is not None else None,
        "huggingface": hf,
        "last": dict(LAST_BG),
    }


def is_accessory(label: str) -> bool:
    c = (label or "").lower()
    return any(w in c for w in ACCESSORY_WORDS)


# ----------------------------------------------------------------------------- photo basics
def normalize(data: bytes, bg=WHITE, max_side: int = MAX_SIDE) -> Optional[bytes]:
    """Decode JPEG/PNG/WebP/HEIC, apply EXIF orientation, resize, re-encode as clean RGB JPEG.
    Transparent parts (a cut-out PNG) are flattened onto `bg`."""
    try:
        im = Image.open(BytesIO(data))
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            im = Image.alpha_composite(Image.new("RGBA", rgba.size, bg), rgba).convert("RGB")
        else:
            im = im.convert("RGB")
        w, h = im.size
        if max(w, h) > max_side:
            scale = max_side / float(max(w, h))
            im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
        buf = BytesIO()
        im.save(buf, format="JPEG", quality=JPEG_QUALITY, optimize=True)
        return buf.getvalue()
    except Exception:
        return None


def dhash(data: bytes, size: int = 8) -> str:
    """64-bit difference hash (perceptual) using PIL only — 0 extra RAM/dependencies."""
    try:
        im = Image.open(BytesIO(data)).convert("L").resize((size + 1, size), Image.Resampling.BILINEAR)
        px = list(im.getdata())
        bits = 0
        for row in range(size):
            off = row * (size + 1)
            for col in range(size):
                bits = (bits << 1) | (1 if px[off + col] > px[off + col + 1] else 0)
        return f"{bits:016x}"
    except Exception:
        return ""


def hash_distance(h1: str, h2: str) -> int:
    """Hamming distance between two 16-char hex dhashes (0 = identical, <=6 = near-duplicate)."""
    if not h1 or not h2 or len(h1) != len(h2):
        return 999
    try:
        return (int(h1, 16) ^ int(h2, 16)).bit_count()
    except Exception:
        return 999


def shrink_for_vision(data: bytes, side: int = VISION_SIDE) -> bytes:
    """Smaller copy sent to Gemini so tagging stays fast."""
    im = Image.open(BytesIO(data)).convert("RGB")
    w, h = im.size
    if max(w, h) > side:
        scale = side / float(max(w, h))
        im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
    buf = BytesIO()
    im.save(buf, format="JPEG", quality=78, optimize=True)
    return buf.getvalue()


# ----------------------------------------------------------------------------- background removal
def _harden_alpha(rgba: Image.Image) -> Image.Image:
    """Models often give a light garment (white shirt band) only ~40-60% opacity, so it fades into the studio
    colour. Push clearly-foreground pixels to fully opaque and clearly-background pixels to fully clear."""
    r, g, b, a = rgba.convert("RGBA").split()
    lo, hi = 30, 120
    lut = [0 if v <= lo else 255 if v >= hi else int((v - lo) * 255 / (hi - lo)) for v in range(256)]
    return Image.merge("RGBA", (r, g, b, a.point(lut)))


def _mask_ok(rgba: Image.Image, min_cover: float = 0.03, max_cover: float = 0.985) -> bool:
    """Reject nonsense masks (everything erased, or nothing removed) so a garment is never destroyed."""
    a = rgba.convert("RGBA").getchannel("A").resize((64, 64), Image.Resampling.BILINEAR)
    vals = list(a.tobytes())
    cover = sum(1 for v in vals if v > 128) / float(len(vals))
    return min_cover <= cover <= max_cover


def _composite_studio(rgba: Image.Image) -> Image.Image:
    """Place a transparent cut-out on the clean light studio background."""
    cut = _harden_alpha(rgba)
    return Image.alpha_composite(Image.new("RGBA", cut.size, STUDIO_BG), cut).convert("RGB")


def _get_rembg_session():
    global _rembg_session
    if _rembg_session is None:
        _rembg_session = _rembg_new_session(REMBG_MODEL)  # loaded once, not on every photo
    return _rembg_session


def _rembg_cutout(im: Image.Image, min_cover: float) -> Optional[Image.Image]:
    if _rembg_remove is None:
        print("   [bg] rembg is NOT installed -> skipped (pip install \"rembg[cpu]\")", flush=True)
        return None
    t0 = time.time()
    try:
        cut = _rembg_remove(im, session=_get_rembg_session()).convert("RGBA")
    except Exception as e:
        print("   [bg] rembg failed: %s" % repr(e)[:200], flush=True)
        return None
    if not _mask_ok(cut, min_cover=min_cover):
        print("   [bg] rembg mask rejected (erased nearly everything or removed nothing) -> not used", flush=True)
        return None
    _note_bg("rembg", t0, "model=%s" % REMBG_MODEL)
    return _composite_studio(cut)


def _is_hf_url(url: str) -> bool:
    p = urlparse(url)
    host = p.hostname or ""
    return p.scheme == "https" and (host == "huggingface.co" or host.endswith((".hf.space", ".huggingface.co")))


def _hf_spaces() -> list:
    raw = os.environ.get("HF_BG_SPACES", DEFAULT_HF_SPACES)
    out = []
    for part in raw.split(","):
        if "|" in part:
            space, api = part.split("|", 1)
            if space.strip() and api.strip():
                out.append((space.strip(), api.strip()))
    return out


# A space that is out of quota, gone, or has a different API is skipped for a while instead of being
# retried (and waiting for its timeout) on every single photo.
_SPACE_DOWN: dict = {}


def _space_is_down(space_id: str) -> bool:
    until = _SPACE_DOWN.get(space_id, 0.0)
    return until > time.time()


def _mark_space_down(space_id: str, err: Exception) -> None:
    text = repr(err)
    if "ZeroGPU" in text or "exceeded your" in text:
        secs, why = 30 * 60, "out of free quota"
    elif "api_name" in text or "Cannot find a function" in text:
        secs, why = 6 * 3600, "its API changed"
    elif "ConnectError" in text or "Connection reset" in text:
        secs, why = 5 * 60, "not reachable"
    else:
        return
    if not _space_is_down(space_id):
        print("   [bg] HF %s paused for %d min (%s)" % (space_id, secs // 60, why), flush=True)
    _SPACE_DOWN[space_id] = time.time() + secs


def _hf_one_space(space_id: str, api_name: str, tmp_path: str, token) -> Image.Image:
    from gradio_client import Client, handle_file

    client = Client(space_id, token=token)
    res = client.predict(handle_file(tmp_path), api_name=api_name)
    item = res[0] if isinstance(res, (list, tuple)) else res
    out_path = (item.get("path") or item.get("url")) if isinstance(item, dict) else item
    if isinstance(out_path, str) and out_path.startswith(("http://", "https://")):
        if not _is_hf_url(out_path):
            raise RuntimeError("space returned a non-Hugging-Face URL")
        r = httpx.get(out_path, timeout=20.0, follow_redirects=False)
        r.raise_for_status()
        return Image.open(BytesIO(r.content)).convert("RGBA")
    if isinstance(out_path, str) and os.path.exists(out_path):
        return Image.open(out_path).convert("RGBA")
    raise RuntimeError("unexpected output: %r" % (res,))


def _hf_remove_bg_rgba(im: Image.Image, min_cover: float = 0.03) -> Optional[Image.Image]:
    """Free Hugging Face Spaces (no local GPU/RAM). Returns transparent RGBA or None."""
    try:
        import gradio_client  # noqa: F401
    except Exception:
        print("   [bg] gradio_client not installed -> Hugging Face skipped", flush=True)
        return None

    token = (os.environ.get("HF_TOKEN") or "").strip() or None
    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
        im.save(tf.name, format="JPEG", quality=88)
        tmp_path = tf.name
    try:
        for space_id, api_name in _hf_spaces():
            if _space_is_down(space_id):
                continue
            t0 = time.time()
            pool = ThreadPoolExecutor(max_workers=1)
            try:
                cut = pool.submit(_hf_one_space, space_id, api_name, tmp_path, token).result(timeout=HF_TIMEOUT)
                if not _mask_ok(cut, min_cover=min_cover):
                    print("   [bg] HF %s mask rejected -> next" % space_id, flush=True)
                    continue
                _note_bg("huggingface:" + space_id, t0)
                return _harden_alpha(cut)
            except FutureTimeout:
                print("   [bg] HF %s timed out after %.0fs -> next" % (space_id, HF_TIMEOUT), flush=True)
            except Exception as e:
                print("   [bg] HF %s failed: %s -> next" % (space_id, repr(e)[:160]), flush=True)
                _mark_space_down(space_id, e)
            finally:
                pool.shutdown(wait=False)
        return None
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


def _hf_remove_bg(im: Image.Image, min_cover: float = 0.03) -> Optional[Image.Image]:
    """Free Hugging Face Spaces composited onto studio background."""
    cut = _hf_remove_bg_rgba(im, min_cover=min_cover)
    return _composite_studio(cut) if cut is not None else None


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


def _clean_studio_background(im: Image.Image, label: str = "") -> Image.Image:
    """rembg (local, best) -> Hugging Face Space -> keep the crisp original crop. Never erases the garment:
    a bad mask is rejected and the original pixels are kept."""
    t0 = time.time()
    min_cover = 0.02 if is_accessory(label) else 0.04
    out = _rembg_cutout(im, min_cover)
    if out is not None:
        return out
    out = _hf_remove_bg(im, min_cover)
    if out is not None:
        return out
    _note_bg("none", t0, "background NOT removed (kept the original crop)")
    return im


# ----------------------------------------------------------------------------- boxes and crops
def valid_box(box, min_side: float = 60.0, max_area: float = 0.95) -> bool:
    """[ymin, xmin, ymax, xmax] in 0..1000, big enough to be a real item and not the whole photo."""
    try:
        ymin, xmin, ymax, xmax = [float(v) for v in box]
    except Exception:
        return False
    if min(ymin, xmin, ymax, xmax) < 0 or max(ymin, xmin, ymax, xmax) > 1000:
        return False
    if ymax <= ymin or xmax <= xmin:
        return False
    if (ymax - ymin) < min_side or (xmax - xmin) < min_side:
        return False
    return (ymax - ymin) * (xmax - xmin) / 1e6 <= max_area


def normalize_box(box, w: int, h: int) -> Optional[list]:
    """Models sometimes answer in 0..1 fractions, pixels, or min/max swapped. Return 0..1000 units or None."""
    if isinstance(box, (list, tuple)):  # models sometimes answer [286, 77, [702, 747]]: flatten it
        flat = []
        for v in box:
            flat.extend(v if isinstance(v, (list, tuple)) else [v])
        box = flat
    if not isinstance(box, (list, tuple)) or len(box) != 4:
        return None
    try:
        ymin, xmin, ymax, xmax = [float(v) for v in box]
    except Exception:
        return None
    top = max(ymin, xmin, ymax, xmax)
    if top <= 1.5:
        ymin, xmin, ymax, xmax = ymin * 1000, xmin * 1000, ymax * 1000, xmax * 1000
    elif top > 1000:
        ymin, ymax = ymin / h * 1000, ymax / h * 1000
        xmin, xmax = xmin / w * 1000, xmax / w * 1000
    ymin, ymax = sorted((ymin, ymax))
    xmin, xmax = sorted((xmin, xmax))
    return [max(0.0, ymin), max(0.0, xmin), min(1000.0, ymax), min(1000.0, xmax)]


def crop_to_box(data: bytes, box: Optional[list], clean_bg: bool = False, label: str = "") -> bytes:
    """Crop the item to the AI's box (6% padding; accessories get more room and are enlarged), then optionally
    remove its background. A bad or whole-photo box means NO crop and the photo is returned unchanged."""
    im = Image.open(BytesIO(data)).convert("RGB")
    w, h = im.size
    acc = is_accessory(label)
    changed = False

    nb = normalize_box(box, w, h)
    if nb is not None and valid_box(nb, min_side=ACC_MIN_SIDE if acc else 60.0):
        ymin, xmin, ymax, xmax = nb
        pad = ACC_PAD if acc else 0.06
        pad_x, pad_y = (xmax - xmin) * pad, (ymax - ymin) * pad
        left = max(0, int(((xmin - pad_x) / 1000.0) * w))
        top = max(0, int(((ymin - pad_y) / 1000.0) * h))
        right = min(w, int(((xmax + pad_x) / 1000.0) * w))
        bottom = min(h, int(((ymax + pad_y) / 1000.0) * h))
        if right - left >= 24 and bottom - top >= 24:
            im = im.crop((left, top, right, bottom))
            changed = True
    elif box is not None:
        print("   [crop] box %r is not usable for %r -> keeping the full photo" % (box, label or "item"), flush=True)

    if acc and min(im.size) < ACC_MIN_PX:
        k = ACC_MIN_PX / float(min(im.size))
        im = im.resize((max(1, int(im.size[0] * k)), max(1, int(im.size[1] * k))), Image.Resampling.LANCZOS)
        changed = True

    if clean_bg and not _already_clean(im):
        im = _clean_studio_background(im, label)
        changed = True

    if max(im.size) > OUT_SIDE:
        k = OUT_SIDE / float(max(im.size))
        im = im.resize((max(1, int(im.size[0] * k)), max(1, int(im.size[1] * k))), Image.Resampling.LANCZOS)
        changed = True

    if not changed:
        return data
    buf = BytesIO()
    im.save(buf, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    return buf.getvalue()