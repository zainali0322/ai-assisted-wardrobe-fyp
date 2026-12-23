# outfits.py - rule-based outfit picker with dead-stock wear rotation
import itertools
import math
from datetime import datetime, timezone

from services import days_since_worn

# Free text (English / Roman Urdu) -> how formal the outfit should be (1 very casual .. 5 very formal).
# Checked from the most formal down; the first keyword that appears wins.
FORMALITY_KEYWORDS = [
    (5, ("wedding", "shaadi", "shadi", "barat", "walima", "nikkah", "mehndi", "reception")),
    (4, ("eid", "interview", "job", "formal", "presentation", "corporate", "dawat")),
    (3, ("office", "work", "meeting", "party", "dinner", "date")),
    (2, ("university", "uni", "college", "class", "campus", "school")),
    (1, ("gym", "workout", "sports", "cricket", "casual", "daily", "ghar", "home", "walk", "bazar", "hangout")),
]

NEUTRALS = {"white", "black", "grey", "gray", "navy", "beige", "cream", "brown", "khaki", "tan"}
COMPLEMENTARY = {
    frozenset({"blue", "orange"}), frozenset({"navy", "cream"}), frozenset({"navy", "white"}),
    frozenset({"maroon", "beige"}), frozenset({"olive", "white"}), frozenset({"green", "beige"}),
    frozenset({"pink", "grey"}), frozenset({"burgundy", "grey"}),
}

GROUPS = {
    "tops": {"shirt", "t-shirt", "tshirt", "polo", "kurta", "kameez", "blouse", "sweater", "hoodie", "top", "tunic"},
    "bottoms": {"jeans", "trousers", "pants", "chinos", "joggers", "cargo pants", "leggings", "shalwar", "skirt", "shorts", "palazzo"},
    "full": {"dress", "suit", "abaya", "burqa", "jilbab", "gown", "saree", "lehnga", "sherwani"},
    "shoes": {"shoes", "sneakers", "sandals", "heels", "boots", "loafer"},
    "outer": {"jacket", "coat", "blazer", "cardigan"},
    "accessories": {"hijab", "niqab", "dupatta", "chador", "haar", "watch", "necklace", "jewelry", "bracelet", "ring"},
}
GROUP_TO_SLOT = {"tops": "top", "bottoms": "bottom", "full": "full", "shoes": "shoes", "outer": "outer", "accessories": "accessory"}

# One accessory per place on the body: a watch AND a haar can go together, two watches cannot.
ACCESSORY_PLACE = {
    "watch": "wrist",
    "bracelet": "wrist",
    "haar": "neck",
    "necklace": "neck",
    "jewelry": "neck",
    "ring": "hand",
    "hijab": "head",
    "niqab": "head",
    "dupatta": "drape",
    "chador": "drape",
}

RAIN_BAD = {"sandals", "heels"}
WARM_ONLY = {"shorts", "sandals"}
COLD_OUTER = {"jacket", "coat", "blazer", "cardigan", "sweater", "hoodie"}


def group_of(cat: str) -> str:
    c = (cat or "").lower().strip()
    for grp, words in GROUPS.items():
        if c in words or any(w in c for w in words):
            return grp
    return "other"


def slot_of(cat: str) -> str:
    """top / bottom / full / shoes / outer / accessory / other"""
    return GROUP_TO_SLOT.get(group_of(cat), "other")


def target_formality(text: str) -> int:
    low = (text or "").lower()
    for level, words in FORMALITY_KEYWORDS:
        if any(w in low for w in words):
            return level
    return 2


def accessory_place(cat: str) -> str:
    c = (cat or "").lower().strip()
    return next((p for w, p in ACCESSORY_PLACE.items() if w in c), "neck")


def is_complete_outfit(items: list) -> bool:
    """Required: (top + bottom) or full-body piece, AND shoes. Optional: one outer layer, up to 2 accessories
    (different places on the body). Never two tops, two bottoms, two shoes; no unknown categories."""
    slots = [slot_of(i.get("category", "")) for i in items]
    if not items or "other" in slots:
        return False
    for single in ("top", "bottom", "full", "shoes", "outer"):
        if slots.count(single) > 1:
            return False
    if "shoes" not in slots:
        return False
    if "full" in slots:
        if "top" in slots or "bottom" in slots:
            return False
    elif not ("top" in slots and "bottom" in slots):
        return False
    places = [accessory_place(i.get("category", "")) for i, sl in zip(items, slots) if sl == "accessory"]
    return len(places) <= 2 and len(places) == len(set(places))


def dead_stock_bonus(g: dict) -> float:
    """Jo kapda zyada din se nahi pehna, usko zyada score; jo 3 din mein pehna usko penalty."""
    d = days_since_worn(g)
    if d == 9999:
        return 5.0      # kabhi nahi pehna = sab se zyada priority
    if d > 90:
        return 4.0
    if d > 30:
        return 2.0
    if d > 7:
        return 1.0
    if d <= 3:
        return -5.0     # pichle 3 din mein pehna hai = avoid
    return 0.0


def _season_set(temp_c: float) -> set:
    if temp_c >= 30:
        return {"summer", "spring"}
    if temp_c <= 16:
        return {"winter", "autumn"}
    return {"spring", "autumn", "summer"}


def item_score(g: dict, want_formality: int, season_set: set, temp_c: float = 25.0, rain: int = 0) -> float:
    cat = (g.get("category") or "").lower()
    score = -abs(int(g.get("formality") or 2) - want_formality) * 1.4
    seasons = g.get("seasons") or []
    if not seasons or "all" in seasons or set(seasons) & season_set:
        score += 1.0
    else:
        score -= 2.0

    if rain >= 40 and cat in RAIN_BAD:
        score -= 3.5
    if temp_c <= 17 and cat in WARM_ONLY:
        score -= 4.0
    if temp_c >= 32 and cat in COLD_OUTER:
        score -= 4.0

    score += dead_stock_bonus(g)
    return score


def _color_harmony(items: list[dict]) -> float:
    colors = [it["colors"][0].lower().strip() for it in items if it.get("colors")]
    if len(colors) < 2:
        return 0.5
    non_neutral = [c for c in colors if c not in NEUTRALS]
    if len(non_neutral) <= 1:
        return 1.5
    if frozenset(non_neutral[:2]) in COMPLEMENTARY:
        return 2.0
    if len(set(non_neutral)) == 1:
        return 1.0
    return -0.5


def _pattern_clash(items: list[dict]) -> float:
    busy = [it for it in items if (it.get("pattern") or "solid") in ("striped", "checked", "printed")]
    return -2.5 if len(busy) >= 2 else 0.0


def _best_accessories(scored: list) -> list:
    """Best accessory for each body place (wrist / neck / hand), at most 2 overall, only if it is not a bad fit."""
    best = {}
    for score, g in scored:  # scored is sorted best-first
        place = accessory_place(g.get("category", ""))
        if score > -1 and place not in best:
            best[place] = (score, g)
    return sorted(best.values(), key=lambda x: x[0], reverse=True)[:2]


def build_outfits(garments: list[dict], event_type: str, temp_c: float, rain: int) -> list[dict]:
    """Complete outfits only: (top + bottom) or a full-body piece, always with shoes. Outer layer when it is cold or
    formal; watch / haar / necklace are optional extras and never replace a required piece."""
    avail = [g for g in garments if g.get("isAvailable", True)]
    if not avail:
        return []

    want_f = target_formality(event_type)
    seasons = _season_set(temp_c)

    by_slot = {"top": [], "bottom": [], "full": [], "shoes": [], "outer": [], "accessory": []}
    for g in avail:
        slot = slot_of(g.get("category", ""))
        if slot in by_slot:
            by_slot[slot].append((item_score(g, want_f, seasons, temp_c, rain), g))
    for slot in by_slot:
        by_slot[slot].sort(key=lambda x: x[0], reverse=True)

    shoes = by_slot["shoes"][:4]
    if not shoes:
        return []  # no shoes in the wardrobe -> no complete outfit (the app tells the user to add shoes)
    outers = by_slot["outer"][:3] if temp_c <= 21 or want_f >= 4 else []
    accs = _best_accessories(by_slot["accessory"])

    def finish(core: list, total: float) -> tuple:
        combo = list(core)
        if outers and outers[0][0] > 0:
            combo.append(outers[0][1])
            total += outers[0][0] * 0.7
        total += _color_harmony(combo) + _pattern_clash(combo)  # clothes only: accessories never hurt the colours
        for a_score, a in accs:
            combo.append(a)
            total += a_score * 0.5
        return total, combo

    candidates = []
    for (ts, t), (bs, b), (ss, s) in itertools.product(by_slot["top"][:6], by_slot["bottom"][:6], shoes):
        candidates.append(finish([t, b, s], ts + bs + ss))
    for (fs, f), (ss, s) in itertools.product(by_slot["full"][:5], shoes):
        candidates.append(finish([f, s], fs * 1.8 + ss))

    candidates.sort(key=lambda x: x[0], reverse=True)

    picked = []
    seen_sigs = set()
    for sc, combo in candidates:
        sig = tuple(sorted(i["id"] for i in combo))
        if sig in seen_sigs:
            continue
        seen_sigs.add(sig)
        conf = round(1 / (1 + math.exp(-sc / 6.0)), 2)
        picked.append({
            "id": f"outfit-{len(picked) + 1}-{datetime.now(timezone.utc).strftime('%H%M%S')}",
            "items": combo,
            "occasionFit": event_type,
            "weatherFit": "",
            "why": "",
            "confidence": max(0.45, min(0.98, conf)),
        })
        if len(picked) >= 4:
            break

    return picked