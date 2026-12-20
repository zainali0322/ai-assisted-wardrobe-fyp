# Offline tests for the rule-based outfit logic (no keys needed): python test_outfits.py
from outfits import build_outfits, target_formality


def g(i, cat, colors, f, seasons, avail=True):
    return {"id": i, "imageUrl": "x", "category": cat, "colors": colors, "pattern": "solid",
            "formality": f, "seasons": seasons, "isAvailable": avail, "userVerified": True}


wardrobe = [g("a", "shirt", ["light blue"], 3, ["all"]), g("b", "t-shirt", ["black"], 1, ["summer"]),
            g("c", "jeans", ["dark blue"], 2, ["all"]), g("d", "shoes", ["white"], 1, ["all"]),
            g("e", "jacket", ["black"], 3, ["winter"]), g("f", "shirt", ["red"], 3, ["all"], avail=False)]

o = build_outfits(wardrobe, "job interview", 22, 10)
print("interview 22C:", [[x["category"] for x in out["items"]] for out in o])
assert o and all(x["id"] != "f" for out in o for x in out["items"])        # laundry wali shirt nahi
assert any(x["category"] == "shirt" for x in o[0]["items"])                # interview = shirt
c = build_outfits(wardrobe, "gym", 31, 0)
assert any(x["category"] == "t-shirt" for x in c[0]["items"])
w = build_outfits(wardrobe, "office", 8, 70)
assert any(x["category"] == "jacket" for x in w[0]["items"])               # sardi = jacket
assert build_outfits([], "party", 20, 0) == []
assert target_formality("shaadi ke liye") == 5 and target_formality("university jana hai") == 2
from outfits import slot_of
for cat, slot in [("pants", "bottom"), ("cargo pants", "bottom"), ("chinos", "bottom"), ("joggers", "bottom"), ("leggings", "bottom"),
                  ("kameez", "top"), ("polo", "top"), ("trousers", "bottom"), ("dress", "full"), ("sandals", "shoes")]:
    assert slot_of(cat) == slot, (cat, slot_of(cat))
cotton = [g("p", "pants", ["beige"], 2, ["all"]), g("s", "shirt", ["white"], 3, ["all"]), g("h", "shoes", ["brown"], 2, ["all"])]
assert build_outfits(cotton, "university", 24, 0)                          # pants se bhi outfit banta hai
print("ALL TESTS OK")
