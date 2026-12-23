COLLAR_TO_SIZE = {
    "13.5": "XS", "14": "S", "14.5": "S", "15": "M", "15.5": "M",
    "16": "L", "16.5": "L", "17": "XL", "17.5": "XL", "18": "XXL",
}

SIZE_BANDS = {
    "top_chest": {
        "XS": (76, 84), "S": (84, 92), "M": (92, 100),
        "L": (100, 108), "XL": (108, 116), "XXL": (116, 124),
    },
    "bottom_waist": {
        "28": (70, 74), "30": (75, 79), "32": (80, 84),
        "34": (85, 89), "36": (90, 94), "38": (95, 99),
        "XS": (64, 72), "S": (72, 80), "M": (80, 88),
        "L": (88, 96), "XL": (96, 104), "XXL": (104, 112),
    },
}

ALIASES = {
    "EXTRA SMALL": "XS", "SMALL": "S", "MEDIUM": "M",
    "LARGE": "L", "EXTRA LARGE": "XL", "2XL": "XXL",
}

TOP_WORDS = (
    "shirt", "top", "polo", "tee", "t-shirt", "tshirt", "kurta",
    "jacket", "sweater", "hoodie", "blazer", "coat", "cardigan", "blouse", "tunic",
)
BOTTOM_WORDS = (
    "pant", "pants", "trouser", "jeans", "chinos", "chino",
    "skirt", "jogger", "short", "cargo", "legging", "palazzo",
)
FULL_WORDS = ("dress", "gown", "abaya", "burqa", "jilbab", "saree", "lehnga", "suit", "sherwani")
FOOTWEAR_WORDS = (
    "shoe", "sneaker", "sandal", "heel", "boot",
    "loafer", "slipper", "khussa", "footwear", "chappal",
)


def normalize_shirt_size(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = value.strip().upper().replace('"', "").replace("IN", "").strip()
    if cleaned in COLLAR_TO_SIZE:
        return COLLAR_TO_SIZE[cleaned]
    return ALIASES.get(cleaned, cleaned)


def normalize_waist_label(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = value.strip().upper().replace('"', "").replace("IN", "").strip()
    if "X" in cleaned:
        cleaned = cleaned.split("X", 1)[0].strip()
    if cleaned.startswith("W") and cleaned[1:].isdigit():
        cleaned = cleaned[1:]
    return ALIASES.get(cleaned, cleaned)


def _drape_phrase(fit_status: str, fit_pref: str) -> str:
    if fit_status == "likely_tight":
        return "tight, snug, close-fitting drape showing slight fabric tension"
    if fit_status == "likely_loose":
        return "loose, relaxed, slightly oversized drape with extra room"
    if fit_pref == "slim":
        return "tailored slim fit"
    if fit_pref == "loose":
        return "relaxed loose fit"
    return "natural regular fit"


def build_tryon_fit_context(profile: dict, category: str, garment_size: str | None = None) -> dict:
    cat = (category or "").strip().lower()
    profile = profile or {}

    if any(w in cat for w in FOOTWEAR_WORDS):
        return {
            "category": category or "footwear",
            "fit": "standard",
            "can_alter": False,
            "normalized_size": garment_size,
            "user_value": None,
            "garment_range": None,
            "message": (
                f"Shoe size {garment_size} selected. Shoe fit brand aur last shape pe depend karta hai."
                if garment_size
                else "Footwear selected — size brand ke hisaab se vary karta hai."
            ),
            "tryon_hint": "natural footwear placement only; do not change face, upper clothes, or pants",
        }

    # Only treat as custom alterable shalwar/kameez when no explicit size was provided
    if ("shalwar" in cat or "kameez" in cat) and not (garment_size and garment_size.strip()):
        return {
            "category": category or "shalwar kameez",
            "fit": "custom_alterable",
            "can_alter": True,
            "normalized_size": None,
            "user_value": f"{profile['chest_cm']} cm chest" if profile.get("chest_cm") is not None else None,
            "garment_range": None,
            "message": "Shalwar kameez mein standard alteration aam hoti hai; natural drape preview banaya ja raha hai.",
            "tryon_hint": "natural relaxed traditional drape, standard unhemmed/alterable length",
        }

    is_bottom = any(k in cat for k in BOTTOM_WORDS)
    is_top = any(k in cat for k in TOP_WORDS) or any(k in cat for k in FULL_WORDS)

    if not is_bottom and not is_top and garment_size:
        norm_w = normalize_waist_label(garment_size)
        if norm_w and norm_w.isdigit():
            is_bottom = True
        else:
            is_top = True

    if is_bottom:
        pant_type = (profile.get("pant_type") or profile.get("fit_preference") or "regular").lower()
        waist_label = normalize_waist_label(garment_size or profile.get("pant_waist"))
        waist_cm = profile.get("waist_cm")
        band = SIZE_BANDS["bottom_waist"].get(waist_label) if waist_label else None
        garment_range = f"{band[0]}–{band[1]} cm waist" if band else None
        user_value = f"{waist_cm} cm waist" if waist_cm is not None else None

        if band and waist_cm is not None:
            low, high = band
            if waist_cm > high + 2:
                fit_status = "likely_tight"
                msg = f"Size {waist_label} ({low}–{high} cm) aap ki waist ({waist_cm} cm) ke hisaab se tight ho sakti hai."
            elif waist_cm < low - 2:
                fit_status = "likely_loose"
                msg = f"Size {waist_label} ({low}–{high} cm) aap ki waist ({waist_cm} cm) ke hisaab se loose ho sakti hai."
            else:
                fit_status = f"likely_{pant_type}"
                msg = f"Size {waist_label} ({low}–{high} cm) aap ki waist ({waist_cm} cm, {pant_type} fit) ke bilkul mutabiq hai."
        elif waist_label:
            fit_status = f"likely_{pant_type}"
            msg = f"Size {waist_label} ({pant_type} fit) par preview banaya ja raha hai. Exact comparison ke liye Measurements mein waist add karein."
        else:
            fit_status = f"likely_{pant_type}"
            msg = f"{pant_type.capitalize()} fit ke mutabiq try-on preview generate kiya ja raha hai."

        drape = _drape_phrase(fit_status, pant_type)
        return {
            "category": category or "bottom",
            "fit": fit_status,
            "can_alter": True,
            "pant_type": pant_type,
            "normalized_size": waist_label,
            "user_value": user_value,
            "garment_range": garment_range,
            "message": msg,
            "tryon_hint": f"{drape} lower garment" + (f", size {waist_label}" if waist_label else ""),
        }

    if is_top:
        norm_size = normalize_shirt_size(garment_size or profile.get("shirt_size") or profile.get("collar_size"))
        chest_cm = profile.get("chest_cm")
        fit_pref = (profile.get("fit_preference") or "regular").lower()
        band = SIZE_BANDS["top_chest"].get(norm_size) if norm_size else None
        garment_range = f"{band[0]}–{band[1]} cm chest" if band else None
        user_value = f"{chest_cm} cm chest" if chest_cm is not None else None

        if band and chest_cm is not None:
            low, high = band
            if chest_cm > high + 2:
                fit_status = "likely_tight"
                msg = f"Size {norm_size} ({low}–{high} cm) aap ke chest ({chest_cm} cm) ke hisaab se tight ho sakti hai."
            elif chest_cm < low - 2:
                fit_status = "likely_loose"
                msg = f"Size {norm_size} ({low}–{high} cm) aap ke chest ({chest_cm} cm) ke hisaab se loose ho sakti hai."
            else:
                fit_status = f"likely_{fit_pref}"
                msg = f"Size {norm_size} ({low}–{high} cm) aap ke chest ({chest_cm} cm, {fit_pref} fit) ke mutabiq fit aani chahiye."
        elif norm_size:
            fit_status = f"likely_{fit_pref}"
            msg = f"Size {norm_size} ({fit_pref} fit) par preview banaya ja raha hai. Exact comparison ke liye Measurements mein chest add karein."
        else:
            fit_status = f"likely_{fit_pref}"
            msg = f"{fit_pref.capitalize()} fit preference ke mutabiq try-on preview generate kiya ja raha hai."

        drape = _drape_phrase(fit_status, fit_pref)
        return {
            "category": category or "top",
            "fit": fit_status,
            "can_alter": False,
            "normalized_size": norm_size,
            "user_value": user_value,
            "garment_range": garment_range,
            "message": msg,
            "tryon_hint": f"{drape} upper garment" + (f", size {norm_size}" if norm_size else ""),
        }

    return {
        "category": category or "garment",
        "fit": "standard",
        "can_alter": False,
        "normalized_size": garment_size,
        "user_value": None,
        "garment_range": None,
        "message": "Standard try-on preview generate kiya ja raha hai.",
        "tryon_hint": "natural fit",
    }


def build_outfit_fit_notes(
    profile: dict | None,
    garment_categories: list[str] | None = None,
    garment_sizes: list[str | None] | None = None,
) -> list[dict]:
    cats = garment_categories or []
    sizes = garment_sizes or []
    count = max(len(cats), len(sizes))
    out = []
    for idx in range(count):
        cat = cats[idx] if idx < len(cats) else ""
        sz = sizes[idx] if idx < len(sizes) else None
        out.append(build_tryon_fit_context(profile=profile or {}, category=cat, garment_size=sz))
    return out
