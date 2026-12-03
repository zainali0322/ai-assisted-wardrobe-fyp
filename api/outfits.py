# outfits.py - outfit banane ka pura logic (rule-based, bina AI ke, taake explain karna asaan ho)
from itertools import product

SLOTS = {
    "full":   ["dress", "abaya", "gown", "saree", "lehnga", "sherwani", "suit"],
    "top":    ["shirt", "t-shirt", "tshirt", "blouse", "kurta", "kameez", "sweater", "hoodie", "top", "polo", "tunic"],
    "bottom": ["jeans", "trousers", "pants", "skirt", "shorts", "chino", "shalwar", "jogger", "cargo", "legging", "palazzo"],
    "shoes":  ["shoes", "sneakers", "sandals", "heels", "boots", "loafers"],
    "outer":  ["jacket", "coat", "blazer", "cardigan"],
}
NEUTRALS = {"black", "white", "grey", "gray", "beige", "navy", "denim", "cream",
            "brown", "khaki", "dark blue", "light blue"}
EVENT_FORMALITY = {"wedding": 5, "shaadi": 5, "nikah": 5, "walima": 5, "barat": 5, "interview": 4,
                   "eid": 4, "dawat": 4, "mehndi": 4, "meeting": 3, "presentation": 3, "office": 3,
                   "party": 3, "date": 3, "university": 2, "class": 2, "picnic": 1,
                   "casual": 1, "gym": 1}


def slot_of(category):
    c = (category or "").lower()
    for slot, words in SLOTS.items():
        if any(w in c for w in words):
            return slot
    return None


def target_formality(event):
    e = (event or "").lower()
    for key, value in EVENT_FORMALITY.items():
        if key in e:
            return value
    return 2


def seasons_for(temp_c):
    if temp_c >= 28:
        return {"summer"}
    if temp_c <= 12:
        return {"winter"}
    return {"spring", "autumn"}


def item_score(g, want_formality, season_set):
    score = -abs(g["formality"] - want_formality)
    seasons = g["seasons"]
    if not seasons or "all" in seasons or set(seasons) & season_set:
        score += 1
    else:
        score -= 2
    return score


def color_penalty(items):
    main = {g["colors"][0].lower() for g in items if g["colors"]}
    loud = [c for c in main if c not in NEUTRALS]
    return -1.0 * max(0, len(loud) - 1)       # 2 se zyada "loud" rang = penalty


def build_outfits(garments, event, temp_c, rain_chance, limit=3):
    want = target_formality(event)
    seasons = seasons_for(temp_c)
    groups = {s: [] for s in SLOTS}
    for g in garments:
        if not g["isAvailable"]:
            continue                                   # laundry mein hai
        slot = slot_of(g["category"])
        if slot:
            groups[slot].append(g)
    for s in groups:                                   # har slot ke top 3
        groups[s].sort(key=lambda g: item_score(g, want, seasons), reverse=True)
        groups[s] = groups[s][:3]

    bases = []
    if groups["full"] and groups["shoes"]:
        bases.append(["full", "shoes"])
    if groups["top"] and groups["bottom"] and groups["shoes"]:
        bases.append(["top", "bottom", "shoes"])
    if not bases:
        return []

    results = []
    for base in bases:
        for combo in product(*[groups[s] for s in base]):
            items = list(combo)
            if temp_c <= 16 and groups["outer"]:
                items.append(groups["outer"][0])
            total = sum(item_score(g, want, seasons) for g in items) + color_penalty(items)
            open_shoes = any(("sandal" in g["category"] or "heel" in g["category"]) for g in items)
            if rain_chance >= 50 and open_shoes:
                total -= 1.5
            results.append((total, items))

    results.sort(key=lambda r: r[0], reverse=True)
    outfits, seen = [], set()
    for total, items in results:
        key = tuple(sorted(g["id"] for g in items))
        if key in seen:
            continue
        seen.add(key)
        conf = round(max(0.2, min(0.95, 0.85 + total / (4 * len(items)))), 2)
        outfits.append({
            "id": "o" + str(len(outfits) + 1),
            "items": items,
            "occasionFit": "Formality %d/5 ke qareeb" % want,
            "weatherFit": "%d C, baarish ka chance %d%%" % (round(temp_c), rain_chance),
            "why": "",
            "confidence": conf,
        })
        if len(outfits) == limit:
            break
    return outfits
