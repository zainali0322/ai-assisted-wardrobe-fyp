# imaging.py - photo ko saaf karna: EXIF rotation theek, size chhota, aur kapde ki jagah crop.
# Ye halka kaam hai (sirf Pillow), isliye free 512MB server pe chal jata hai. Asli background removal
# (rembg) yahan nahi: wo ~540MB RAM leta hai, dekho ml/remove_bg.py (apne laptop pe).
import io
from typing import List, Optional

from PIL import Image, ImageOps

MAX_SIDE = 1600        # Gemini ko bhejne wali photo ki sab se lambi side
OUT_SIDE = 1024        # save hone wali (cropped) photo ki sab se lambi side


def normalize(data: bytes) -> Optional[bytes]:
    """Photo ko seedha karo (phone ka EXIF), RGB mein badlo (transparent hissa safed), chhota karo, JPEG do.
    Image na ho ya kharab ho to None."""
    try:
        im = Image.open(io.BytesIO(data))
        im.draft("RGB", (MAX_SIDE, MAX_SIDE))          # bari JPEG ko kam memory mein kholta hai
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            im = im.convert("RGBA")
            flat = Image.new("RGB", im.size, (255, 255, 255))
            flat.paste(im, mask=im.getchannel("A"))
            im = flat
        else:
            im = im.convert("RGB")
        im.thumbnail((MAX_SIDE, MAX_SIDE))
        out = io.BytesIO()
        im.save(out, "JPEG", quality=88)
        return out.getvalue()
    except Exception:
        return None


def shrink_for_vision(jpeg: bytes, max_side: int = 768, quality: int = 75) -> bytes:
    """Gemini ko chhoti photo bhejo (~50-100 KB). Kapde pehchanne ke liye 768px kaafi hai, aur bari photo
    slow internet par WriteTimeout deti thi. Box 0..1000 ke hisab se hota hai, isliye crop badi photo par hi sahi lagta hai."""
    im = Image.open(io.BytesIO(jpeg))
    im.thumbnail((max_side, max_side))
    out = io.BytesIO()
    im.save(out, "JPEG", quality=quality)
    return out.getvalue()


def valid_box(box) -> bool:
    """box = [ymin, xmin, ymax, xmax], har ek 0..1000. Bohot chhota ya poori photo wala box bekaar hai."""
    try:
        y0, x0, y1, x1 = [float(v) for v in box]
    except (TypeError, ValueError):
        return False
    if not all(0 <= v <= 1000 for v in (y0, x0, y1, x1)) or y1 <= y0 or x1 <= x0:
        return False
    area = ((y1 - y0) * (x1 - x0)) / 1_000_000
    return 0.08 <= area <= 0.92


def crop_to_box(jpeg: bytes, box: Optional[List[float]]) -> bytes:
    """Kapde ki jagah (6% jagah chhod kar) crop karo. Box galat lage to photo jaisi hai waisi wapas."""
    if not valid_box(box):
        return jpeg
    im = Image.open(io.BytesIO(jpeg))
    w, h = im.size
    y0, x0, y1, x1 = [float(v) for v in box]
    pad_y, pad_x = (y1 - y0) * 0.06, (x1 - x0) * 0.06
    left, right = max(0, (x0 - pad_x) / 1000 * w), min(w, (x1 + pad_x) / 1000 * w)
    top, bottom = max(0, (y0 - pad_y) / 1000 * h), min(h, (y1 + pad_y) / 1000 * h)
    im = im.crop((round(left), round(top), round(right), round(bottom)))
    im.thumbnail((OUT_SIDE, OUT_SIDE))
    out = io.BytesIO()
    im.save(out, "JPEG", quality=88)
    return out.getvalue()
