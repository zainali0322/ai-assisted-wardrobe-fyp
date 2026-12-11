# outfits.py - rule-based outfit picker with dead-stock wear rotation
import itertools
import math
from datetime import datetime, timezone

from services import days_since_worn

EVENT_FORMALITY = {
    "wedding": 5, "eid": 4, "interview": 4, "office": 3,
    "party": 3, "university": 2, "casual": 1,
}

NEUTRALS = {"white", "black", "grey", "gray", "navy", "beige", "cream", "brown", "khaki", "tan"}
COMPLEMENTARY = {
    frozenset({"blue", "orange"}), frozenset({"navy", "cream"}), frozenset({"navy", "white"}),
    frozenset({"maroon", "beige"}), frozenset({"olive", "white"}), frozenset({"green", "beige"}),
    frozenset({"pink", "grey"}), frozenset({"burgundy", "grey"}),
}

GROUPS = {
    "tops": {"shirt", "t-shirt", "tshirt", "polo", "kurta", "kameez", "blouse", "sweater", "hoodie", "top", "tunic"},
    "bottoms": {"jeans", "trousers", "pants", "chinos", "joggers", "cargo pants", "leggings", "shalwar", "skirt", "shorts", "palazzo"},
    "full": {"dress", "suit", "abaya", "gown", "saree", "lehnga", "sherwani"},
    "shoes": {"shoes", "sneakers", "sandals", "heels", "boots", "loafer"},
    "outer": {"jacket", "coat", "blazer", "cardigan"},
    "accessories": {"haar", "watch", "necklace", "jewelry", "bracelet"},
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


def build_outfits(garments: list[dict], event_type: str, temp_c: float, rain: int) -> list[dict]:
    avail = [g for g in garments if g.get("isAvailable", True)]
    if not avail:
        return []

    want_f = EVENT_FORMALITY.get((event_type or "casual").lower().strip(), 2)
    seasons = _season_set(temp_c)

    by_grp = {"tops": [], "bottoms": [], "full": [], "shoes": [], "outer": [], "accessories": []}
    for g in avail:
        grp = group_of(g.get("category", ""))
        if grp in by_grp:
            by_grp[grp].append((item_score(g, want_f, seasons, temp_c, rain), g))

    for grp in by_grp:
        by_grp[grp].sort(key=lambda x: x[0], reverse=True)

    candidates = []
    tops = by_grp["tops"][:6]
    bottoms = by_grp["bottoms"][:6]
    shoes = by_grp["shoes"][:4] or [(0.0, None)]
    outers = by_grp["outer"][:3] if temp_c <= 21 or want_f >= 4 else []
    accs = by_grp["accessories"][:3]

    for (ts, t), (bs, b), (ss, s) in itertools.product(tops, bottoms, shoes):
        combo = [t, b] + ([s] if s else [])
        total = ts + bs + (ss if s else 0.0)
        if outers and outers[0][0] > 0:
            combo.append(outers[0][1])
            total += outers[0][0] * 0.7
        if accs and accs[0][0] > -1:
            combo.append(accs[0][1])
            total += accs[0][0] * 0.5
        total += _color_harmony(combo) + _pattern_clash(combo)
        candidates.append((total, combo))

    for (fs, f), (ss, s) in itertools.product(by_grp["full"][:5], shoes):
        combo = [f] + ([s] if s else [])
        total = fs * 1.8 + (ss if s else 0.0) + _color_harmony(combo)
        if accs and accs[0][0] > -1:
            combo.append(accs[0][1])
            total += accs[0][0] * 0.5
        candidates.append((total, combo))

    if not candidates:
        top_items = sorted(avail, key=lambda g: item_score(g, want_f, seasons, temp_c, rain), reverse=True)[:3]
        candidates.append((1.0, top_items))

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