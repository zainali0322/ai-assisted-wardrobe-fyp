COLLAR_TO_SIZE = {
    "13.5": "XS",
    "14": "S",
    "14.5": "S",
    "15": "M",
    "15.5": "M",
    "16": "L",
    "16.5": "L",
    "17": "XL",
    "17.5": "XL",
    "18": "XXL",
}

SIZE_BANDS = {
    "top_chest": {
        "XS": (76, 84),
        "S": (84, 92),
        "M": (92, 100),
        "L": (100, 108),
        "XL": (108, 116),
        "XXL": (116, 124),
    },
    "bottom_waist": {
        "28": (70, 74),
        "30": (75, 79),
        "32": (80, 84),
        "34": (85, 89),
        "36": (90, 94),
        "38": (95, 99),
        "XS": (64, 72),
        "S": (72, 80),
        "M": (80, 88),
        "L": (88, 96),
        "XL": (96, 104),
        "XXL": (104, 112),
    },
}

ALIASES = {
    "EXTRA SMALL": "XS",
    "SMALL": "S",
    "MEDIUM": "M",
    "LARGE": "L",
    "EXTRA LARGE": "XL",
    "2XL": "XXL",
}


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
    return ALIASES.get(cleaned, cleaned)


def build_tryon_fit_context(profile: dict, category: str, garment_size: str | None = None) -> dict:
    """
    User ke saved profile aur garment category ke mutabiq fit guide aur try-on prompt hints banata hai.
    Shalwar kameez ko alterable/custom-drape category ke tor par treat karta hai.
    """
    cat = (category or "").strip().lower()

    if "shalwar" in cat or "kameez" in cat:
        return {
            "fit": "custom_alterable",
            "can_alter": True,
            "message": "Shalwar kameez mein standard alteration aam hoti hai; natural drape preview banaya ja raha hai.",
            "tryon_hint": "natural relaxed traditional drape, standard unhemmed/alterable length",
        }

    if any(k in cat for k in ("shirt", "top", "polo", "tee", "t-shirt", "kurta", "jacket", "sweater")):
        norm_size = normalize_shirt_size(garment_size or profile.get("shirt_size") or profile.get("collar_size"))
        chest_cm = profile.get("chest_cm")
        fit_pref = (profile.get("fit_preference") or "regular").lower()

        if norm_size and norm_size in SIZE_BANDS["top_chest"] and chest_cm is not None:
            low, high = SIZE_BANDS["top_chest"][norm_size]
            if chest_cm > high + 2:
                fit_status = "likely_tight"
                msg = f"{norm_size} shirt tumhare chest ({chest_cm} cm) ke hisaab se tight ho sakti hai."
            elif chest_cm < low - 2:
                fit_status = "likely_loose"
                msg = f"{norm_size} shirt tumhare chest ({chest_cm} cm) ke hisaab se loose ho sakti hai."
            else:
                fit_status = f"likely_{fit_pref}"
                msg = f"{norm_size} shirt ({fit_pref} cut) tumhare measurements ke qareeb fit aani chahiye."
        else:
            fit_status = f"likely_{fit_pref}"
            msg = f"{fit_pref.capitalize()} fit preference ke mutabiq try-on preview generate kiya ja raha hai."

        return {
            "fit": fit_status,
            "can_alter": False,
            "normalized_size": norm_size,
            "message": msg,
            "tryon_hint": f"{fit_pref} fit upper garment" + (f", size {norm_size}" if norm_size else ""),
        }

    if any(k in cat for k in ("pant", "pants", "trouser", "jeans", "chinos", "skirt")):
        pant_type = (profile.get("pant_type") or profile.get("fit_preference") or "regular").lower()
        waist_label = normalize_waist_label(garment_size or profile.get("pant_waist"))
        waist_cm = profile.get("waist_cm")

        if waist_label and waist_label in SIZE_BANDS["bottom_waist"] and waist_cm is not None:
            low, high = SIZE_BANDS["bottom_waist"][waist_label]
            if waist_cm > high + 2:
                fit_status = "likely_tight"
                msg = f"Waist {waist_label} tumhare waist ({waist_cm} cm) ke hisaab se tight ho sakti hai."
            elif waist_cm < low - 2:
                fit_status = "likely_loose"
                msg = f"Waist {waist_label} tumhare waist ({waist_cm} cm) ke hisaab se loose ho sakti hai."
            else:
                fit_status = f"likely_{pant_type}"
                msg = f"Waist {waist_label} ({pant_type} fit) tumhare profile ke mutabiq hai."
        else:
            fit_status = f"likely_{pant_type}"
            msg = f"{pant_type.capitalize()} pant fit ke mutabiq try-on preview generate kiya ja raha hai."

        return {
            "fit": fit_status,
            "can_alter": True,
            "pant_type": pant_type,
            "normalized_size": waist_label,
            "message": msg,
            "tryon_hint": f"{pant_type} fit lower garment" + (f", waist {waist_label}" if waist_label else ""),
        }

    return {
        "fit": "standard",
        "can_alter": False,
        "message": "Standard try-on preview generate kiya ja raha hai.",
        "tryon_hint": "natural fit",
    }