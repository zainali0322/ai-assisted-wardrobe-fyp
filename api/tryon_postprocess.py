from __future__ import annotations

import io
from typing import Iterable, Tuple
from PIL import Image, ImageDraw, ImageFilter

try:
    import cv2  # type: ignore
    import numpy as np  # type: ignore
except Exception:  # pragma: no cover
    cv2 = None
    np = None


def _detect_head_box(img: Image.Image) -> Tuple[int, int, int, int] | None:
    w, h = img.size
    if cv2 is not None and np is not None:
        rgb = np.array(img.convert("RGB"))
        gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        side = max(16, w // 28)
        for name in ("haarcascade_frontalface_default.xml", "haarcascade_frontalface_alt2.xml"):
            cascade = cv2.CascadeClassifier(getattr(cv2.data, "haarcascades", "") + name)
            if cascade.empty():
                continue
            faces = cascade.detectMultiScale(gray, scaleFactor=1.08, minNeighbors=5, minSize=(side, side))
            faces = [f for f in faces if 0.15 * w <= (f[0] + f[2] / 2) <= 0.85 * w and (f[1] + f[3] / 2) <= 0.65 * h]
            if len(faces) > 0:
                x, y, fw, fh = max(faces, key=lambda b: b[2] * b[3])
                return (
                    max(0, x - int(fw * 0.55)),
                    max(0, y - int(fh * 0.95)),
                    min(w, x + fw + int(fw * 0.55)),
                    min(h, y + fh + int(fh * 0.55)),
                )
    return None


def preserve_face_and_head(person_bytes: bytes, output_bytes: bytes) -> bytes:
    person = Image.open(io.BytesIO(person_bytes)).convert("RGBA")
    output = Image.open(io.BytesIO(output_bytes)).convert("RGBA")
    if output.size != person.size:
        output = output.resize(person.size, Image.Resampling.LANCZOS)

    box = _detect_head_box(person)
    if box is None:
        buf = io.BytesIO()
        output.convert("RGB").save(buf, format="JPEG", quality=92)
        return buf.getvalue()
    x1, y1, x2, y2 = box
    bw, bh = max(1, x2 - x1), max(1, y2 - y1)
    mask = Image.new("L", (bw, bh), 0)
    feather = max(6, int(min(bw, bh) * 0.16))
    ImageDraw.Draw(mask).ellipse((feather, feather, bw - feather, bh - feather), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=feather * 0.6))

    merged = output.copy()
    merged.paste(person.crop((x1, y1, x2, y2)), (x1, y1), mask)
    buf = io.BytesIO()
    merged.convert("RGB").save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def sanitize_chest_cm(value: float | None) -> float | None:
    if value is None or value <= 0:
        return None
    if value < 72:  # guards against bad/inch-as-cm values like 61.0
        return None
    return round(float(value), 1)
