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


def _detect_head_box(img: Image.Image) -> Tuple[int, int, int, int]:
    w, h = img.size
    if cv2 is not None and np is not None:
        rgb = np.array(img.convert("RGB"))
        gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        cascade_path = getattr(cv2.data, "haarcascades", "") + "haarcascade_frontalface_default.xml"
        cascade = cv2.CascadeClassifier(cascade_path)
        faces = cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(36, 36))
        if len(faces) > 0:
            x, y, fw, fh = max(faces, key=lambda b: b[2] * b[3])
            return (
                max(0, x - int(fw * 0.55)),
                max(0, y - int(fh * 0.95)),
                min(w, x + fw + int(fw * 0.55)),
                min(h, y + fh + int(fh * 0.75)),
            )
    return (int(w * 0.28), 0, int(w * 0.72), int(h * 0.24))


def preserve_face_and_head(person_bytes: bytes, output_bytes: bytes) -> bytes:
    person = Image.open(io.BytesIO(person_bytes)).convert("RGBA")
    output = Image.open(io.BytesIO(output_bytes)).convert("RGBA")
    if output.size != person.size:
        output = output.resize(person.size, Image.Resampling.LANCZOS)

    x1, y1, x2, y2 = _detect_head_box(person)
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
