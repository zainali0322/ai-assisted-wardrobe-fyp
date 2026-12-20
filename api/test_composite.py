# Offline test: the try-on blend must never change the face, and must not change the shoes unless shoes are selected.
# Run: python test_composite.py
import io
from PIL import Image
import services as sv

W, H = 300, 600


def photo(face, shirt, pants, shoes):
    im = Image.new("RGB", (W, H), (240, 240, 240))
    im.paste(face, (100, 18, 200, 96))           # head: 3% .. 16% of the height
    im.paste(shirt, (80, 130, 220, 280))         # shirt: 22% .. 47%
    im.paste(pants, (90, 280, 210, 520))         # pants: 47% .. 87%
    im.paste(shoes, (90, 545, 210, 590))         # shoes: 91% .. 98%
    out = io.BytesIO()
    im.save(out, "PNG")
    return out.getvalue()


base = photo((200, 160, 130), (30, 30, 200), (20, 20, 20), (10, 120, 10))
gen = photo((255, 0, 255), (255, 255, 0), (0, 255, 255), (255, 128, 0))     # the "model" changed everything


def px(b, x, y):
    return Image.open(io.BytesIO(b)).convert("RGB").getpixel((x, y))


def same(a, b, tol=6):
    return all(abs(i - j) <= tol for i, j in zip(a, b))


FACE, CHIN, SHOES, SHIRT, PANTS = (150, 60), (150, 84), (150, 570), (150, 200), (150, 400)
bad = []


def check(cats, keep, change=()):
    out = sv.composite_tryon(base, gen, cats)
    for name, pt in keep:
        if not same(px(out, *pt), px(base, *pt)):
            bad.append((cats, "should stay", name, px(out, *pt)))
    for name, pt in change:
        if same(px(out, *pt), px(base, *pt)):
            bad.append((cats, "should change", name))


# no face detector here: the fixed head floor (19%) is used
sv._face_guard = lambda img: None
KEEP_HEAD_SHOES = [("face", FACE), ("chin", CHIN), ("shoes", SHOES)]
for cats, change in [
    (["pants"], [("pants", PANTS)]), (["jeans"], [("pants", PANTS)]), (["shalwar"], [("pants", PANTS)]),
    (["trousers"], [("pants", PANTS)]),
    (["shirt"], [("shirt", SHIRT)]), (["kameez"], [("shirt", SHIRT)]), (["blazer"], [("shirt", SHIRT)]),
    (["cardigan"], [("shirt", SHIRT)]),
    (["pants", "shirt"], [("pants", PANTS), ("shirt", SHIRT)]),
    (["shalwar", "kameez"], [("pants", PANTS), ("shirt", SHIRT)]),
    (["dress"], [("pants", PANTS), ("shirt", SHIRT)]),
    (["watch"], [("shirt", SHIRT)]), (["haar"], [("shirt", SHIRT)]),
]:
    check(cats, KEEP_HEAD_SHOES, change)

# shoes selected: shoes change, face still stays
check(["sneakers"], [("face", FACE), ("chin", CHIN)], [("shoes", SHOES)])
check(["pants", "shirt", "shoes"], [("face", FACE), ("chin", CHIN)], [("shoes", SHOES), ("pants", PANTS)])

# a close-up portrait: the detector says the face reaches down to 55% of the photo
sv._face_guard = lambda img: 0.55
portrait_face = (150, int(H * 0.40))
for cats in (["shirt"], ["pants", "shirt"], ["blazer"], ["dress"], ["shalwar", "kameez"]):
    out = sv.composite_tryon(base, gen, cats)
    if not same(px(out, *portrait_face), px(base, *portrait_face)):
        bad.append((cats, "portrait face changed", px(out, *portrait_face)))

for b in bad:
    print("PROBLEM:", b)
print("COMPOSITE OK" if not bad else "COMPOSITE FAIL (%d)" % len(bad))
raise SystemExit(1 if bad else 0)
