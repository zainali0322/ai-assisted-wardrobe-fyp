# Offline tests for photo analysis (garments + watch / haar detection) with a fake Gemini: python test_analyze.py
import io
import json
from types import SimpleNamespace
from unittest import mock

from PIL import Image

import imaging
import services as sv

imaging._clean_studio_background = lambda im, label="": im   # no background model needed here


def photo(w=1200, h=1600):
    out = io.BytesIO()
    Image.new("RGB", (w, h), (120, 130, 140)).save(out, "JPEG")
    return out.getvalue()


def reply(obj):
    return SimpleNamespace(text=json.dumps(obj))


def item(cat, box, key="box_2d"):
    return {"category": cat, "colors": ["black"], "pattern": "solid", "formality": 3, "seasons": ["all"], key: box}


SHIRT, PANTS = item("shirt", [250, 300, 520, 700]), item("pants", [520, 330, 950, 680])
WATCH, HAAR = item("watch", [545, 690, 585, 745]), item("haar", [200, 430, 300, 570])


def run(replies):
    with mock.patch.object(sv, "_generate", side_effect=replies) as gen:
        out = sv.analyze_garment_image(photo())
    return out, gen.call_count


def cats(out):
    return sorted(i["category"] for i in out["items"])


def size(i):
    return Image.open(io.BytesIO(i["image_bytes"])).size


# 1) pass 1 already found the watch + haar: no second question, tight crops, enlarged but never huge
out, calls = run([reply({"is_clothing": True, "person_visible": True, "items": [SHIRT, PANTS, WATCH, HAAR]})])
assert calls == 1 and cats(out) == ["haar", "pants", "shirt", "watch"], (calls, cats(out))
w = next(i for i in out["items"] if i["category"] == "watch")
assert min(size(w)) >= imaging.ACC_MIN_PX and max(size(w)) <= imaging.OUT_SIDE and size(w) != (1200, 1600)

# 2) person + clothes but NO accessory reported: ONE focused second pass finds watch and haar
second = reply({"items": [WATCH, HAAR, item("shirt", [0, 0, 100, 100])]})                       # shirt in 2nd pass is ignored
out, calls = run([reply({"is_clothing": True, "person_visible": True, "items": [SHIRT, PANTS]}), second])
assert calls == 2 and cats(out) == ["haar", "pants", "shirt", "watch"]

# 3) second pass crashes / answers with a bare list: still fine
out, calls = run([reply({"is_clothing": True, "person_visible": True, "items": [SHIRT, PANTS]}), RuntimeError("quota")])
assert calls == 2 and cats(out) == ["pants", "shirt"]
out, calls = run([reply({"is_clothing": True, "person_visible": True, "items": [SHIRT, PANTS]}), reply([WATCH])])
assert cats(out) == ["pants", "shirt", "watch"]

# 4) accessory with a whole-body box on a person photo is skipped (no body photo saved as "watch")
bad = item("watch", [0, 0, 1000, 1000])
out, _ = run([reply({"is_clothing": True, "person_visible": True, "items": [SHIRT, PANTS, bad]})])
assert cats(out) == ["pants", "shirt"]
out, _ = run([reply({"is_clothing": True, "person_visible": True, "items": [SHIRT, PANTS, item("haar", None)]}), reply({"items": []})])
assert cats(out) == ["pants", "shirt"]

# 5) a standalone watch photo (no person): the whole photo IS the item and is kept
out, calls = run([reply({"is_clothing": True, "person_visible": False, "items": [item("watch", [0, 0, 1000, 1000])]})])
assert calls == 1 and cats(out) == ["watch"] and max(size(out["items"][0])) <= imaging.OUT_SIDE

# 6) old key "box", fractions 0..1, and the same accessory reported twice (watch + bracelet)
out, _ = run([reply({"is_clothing": True, "person_visible": True, "items": [
    item("shirt", [0.25, 0.3, 0.52, 0.7], key="box"), PANTS, WATCH, item("bracelet", [548, 692, 583, 742])]})])
assert cats(out) == ["pants", "shirt", "watch"], cats(out)

# 7) failures: not clothing, Gemini down (manual tagging fallback), corrupted file
out, _ = run([reply({"is_clothing": False, "reason": "a cat"})])
assert out["is_clothing"] is False and out["items"] == []
out, _ = run([RuntimeError("down")])
assert cats(out) == ["unknown"] and out["items"][0]["image_bytes"]
assert sv.analyze_garment_image(b"not an image")["is_clothing"] is False

# 8) prompts really ask for wrists / neck / fingers and for tight boxes
for text in (sv.MULTI_GARMENT_PROMPT, sv.ACCESSORY_PROMPT):
    assert "WRIST" in text and "NECK" in text and "box_2d" in text and "haar" in text and "TIGHT" in text.upper()
assert all(c in sv.MULTI_GARMENT_PROMPT for c in ("necklace", "bracelet", "ring", "watch", "haar"))
print("ANALYZE OK")