# rag.py - semantic wardrobe retrieval + complete outfit building + shopping & weather advice
import math
import re
from typing import Optional
from urllib.parse import quote_plus

import services as sv
from outfits import build_outfits, is_complete_outfit, slot_of

FORMALITY_WORDS = {1: "very casual", 2: "casual", 3: "smart casual", 4: "formal", 5: "very formal"}
LABELS = ["Best Recommended Outfit", "Second Option", "Alternative Look"]


def _lang_line(lang: str) -> str:
    """One instruction the model must follow for the language of every free-text field."""
    if lang == "en":
        return (
            "LANGUAGE: Write EVERY text field ('reply', 'explanation', 'tip', 'reason', titles) "
            "in plain English only. Do NOT use Roman Urdu or Urdu words, even though the rules below are in Roman Urdu.\n"
        )
    return "LANGUAGE: Write 'reply', 'explanation' and 'tip' in friendly Roman Urdu mixed with English.\n"

PER_SLOT_K = {"top": 4, "bottom": 4, "full": 3, "shoes": 4, "outer": 3, "accessory": 4}

EVENT_HINTS = {
    "wedding": ("wedding", "shaadi", "barat", "walima", "mehndi", "nikkah"),
    "eid": ("eid", "festival", "jashn"),
    "interview": ("interview", "job", "hr"),
    "office": ("office", "work", "meeting", "formal", "corporate"),
    "party": ("party", "dinner", "hangout", "concert", "night"),
    "university": ("university", "uni", "college", "class", "campus"),
    "casual": ("casual", "daily", "ghar", "walk", "bazar"),
}

SHOPPING_HINTS = (
    "shop",
    "shopping",
    "buy",
    "purchase",
    "khareed",
    "kharid",
    "lena hai",
    "leni hai",
    "lene hain",
    "website",
    "websites",
    "online",
    "brand",
    "brands",
    "store",
    "stores",
    "market",
    "recommend to buy",
    "new dress",
    "naya kapra",
    "naye kapre",
    "kapra lena",
    "kapde lene",
)

UUID_RE = re.compile(r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b")


def _garment_label(g: dict) -> str:
    colors = ", ".join(g.get("colors") or [])
    cat = g.get("category") or "item"
    return f"{colors} {cat}".strip() if colors else cat


def _scrub_ids(text: str, by_id: dict) -> str:
    if not text:
        return ""

    def repl(m):
        gid = m.group(0)
        return _garment_label(by_id[gid]) if gid in by_id else "item"

    cleaned = re.sub(r"(?i)\bID\s*=\s*", "", str(text))
    cleaned = UUID_RE.sub(repl, cleaned)
    cleaned = re.sub(r"\s*\(\s*\)", "", cleaned)
    return cleaned.strip()


def _is_shopping_query(message: str) -> bool:
    low = (message or "").lower()
    return any(w in low for w in SHOPPING_HINTS)


PK_CITIES = {
    "lahore", "karachi", "islamabad", "rawalpindi", "faisalabad", "multan",
    "peshawar", "quetta", "sialkot", "gujranwala", "hyderabad", "bahawalpur",
    "sargodha", "abbottabad", "pakistan",
}
UK_CITIES = {"london", "manchester", "birmingham", "leeds", "glasgow", "uk", "united kingdom"}
AE_CITIES = {"dubai", "abu dhabi", "sharjah", "uae", "emirates"}
US_CITIES = {"new york", "los angeles", "chicago", "houston", "san francisco", "usa", "us"}
IN_CITIES = {"delhi", "new delhi", "mumbai", "bangalore", "bengaluru", "india"}


def _region_for_city(city: Optional[str]) -> str:
    low = (city or "").strip().lower()

    def has(names):
        return any(re.search(r"\b%s\b" % re.escape(n), low) for n in names)

    if not low or has(PK_CITIES | {"sukkur", "mardan", "swat", "larkana", "sheikhupura", "gujrat"}):
        return "PK"
    if has(UK_CITIES):
        return "UK"
    if has(AE_CITIES):
        return "AE"
    if has(US_CITIES):
        return "US"
    if has(IN_CITIES):
        return "IN"
    return "GLOBAL"


def _store_examples_for_region(region: str, city_label: str) -> str:
    if region == "PK":
        return "Khaadi, J. Junaid Jamshed, Sapphire, Outfitters, Breakout, Limelight, Daraz"
    if region == "UK":
        return "ASOS, Zara UK, Next, Marks & Spencer, Uniqlo UK"
    if region == "AE":
        return "Namshi, Ounass, Zara UAE, Noon, H&M"
    if region == "US":
        return "Nordstrom, ASOS, Uniqlo, Zara, Amazon Fashion"
    if region == "IN":
        return "Myntra, Ajio, Fabindia, Tata CLiQ, Zara India"
    return f"ASOS, Zara, H&M, Uniqlo, and popular local online stores in {city_label}"


def _build_shopping_links(suggestions: list[dict], event_type: str, city: Optional[str] = None) -> list[dict]:
    """Turn LLM item ideas into clickable store search links tailored to the user's location."""
    links: list[dict] = []
    seen = set()
    region = _region_for_city(city)
    place = (city or "").strip() or ("Pakistan" if region == "PK" else "online")
    for s in suggestions[:4]:
        if not isinstance(s, dict):
            continue
        item_name = str(s.get("item") or s.get("query") or "").strip()
        store = str(s.get("store") or "").strip() or ("Khaadi / J. / Sapphire" if region == "PK" else "ASOS / Zara / Uniqlo")
        reason = str(s.get("reason") or "").strip()
        if not item_name:
            continue
        q = quote_plus(f"{item_name} {event_type} {place}")
        low_store = store.lower()
        if "khaadi" in low_store:
            url = f"https://pk.khaadi.com/search?q={quote_plus(item_name)}"
        elif "sapphire" in low_store:
            url = f"https://pk.sapphireonline.pk/search?q={quote_plus(item_name)}"
        elif "j." in low_store or "junaid" in low_store:
            url = f"https://www.junaidjamshed.com/catalogsearch/result/?q={quote_plus(item_name)}"
        elif "outfitters" in low_store:
            url = f"https://outfitters.com.pk/search?q={quote_plus(item_name)}"
        elif "breakout" in low_store:
            url = f"https://breakout.com.pk/search?q={quote_plus(item_name)}"
        elif "limelight" in low_store:
            url = f"https://www.limelight.pk/search?q={quote_plus(item_name)}"
        elif "daraz" in low_store:
            url = f"https://www.daraz.pk/catalog/?q={quote_plus(item_name)}"
        elif "asos" in low_store:
            url = f"https://www.asos.com/search/?q={quote_plus(item_name)}"
        elif "namshi" in low_store:
            url = f"https://www.namshi.com/uae-en/search/?q={quote_plus(item_name)}"
        elif "myntra" in low_store:
            url = f"https://www.myntra.com/{quote_plus(item_name).replace('+', '-')}"
        elif "ajio" in low_store:
            url = f"https://www.ajio.com/search/?text={quote_plus(item_name)}"
        elif "zara" in low_store:
            url = f"https://www.zara.com/search?searchTerm={quote_plus(item_name)}"
        elif "uniqlo" in low_store:
            url = f"https://www.uniqlo.com/us/en/search?q={quote_plus(item_name)}"
        elif "nordstrom" in low_store:
            url = f"https://www.nordstrom.com/sr?keyword={quote_plus(item_name)}"
        else:
            url = f"https://www.google.com/search?q={q}"

        key = (item_name.lower(), store.lower())
        if key in seen:
            continue
        seen.add(key)
        links.append(
            {
                "item": item_name,
                "store": store,
                "reason": reason,
                "url": url,
            }
        )
    return links


def item_text(g: dict) -> str:
    d = sv.days_since_worn(g)
    return (
        "%s, colour %s, pattern %s, %s (formality %d/5), seasons %s, size %s, days_since_worn %d"
        % (
            g["category"],
            ", ".join(g["colors"]) or "unknown",
            g["pattern"],
            FORMALITY_WORDS.get(g["formality"], "casual"),
            g["formality"],
            ", ".join(g["seasons"]) or "all",
            g.get("size") or "standard",
            d,
        )
    )


def _cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


def _infer_event(message: str) -> str:
    low = (message or "").lower()
    for ev, words in EVENT_HINTS.items():
        if any(w in low for w in words):
            return ev
    return "casual"


def _as_outfit_dict(raw, by_id: dict, idx: int, event_type: str, w_line: str) -> Optional[dict]:
    if not isinstance(raw, dict):
        return None
    raw_ids = sv.as_string_list(raw.get("item_ids") or raw.get("itemIds"))
    items = []
    seen = set()
    for gid in raw_ids:
        if gid not in by_id:
            return None
        if gid not in seen:
            seen.add(gid)
            items.append(by_id[gid])
    if not is_complete_outfit(items):
        return None
    try:
        sc = float(raw.get("score") or 85)
    except Exception:
        sc = 85.0
    conf = round(max(0.5, min(0.98, sc / 100.0 if sc > 1 else sc)), 2)
    return {
        "id": f"chat-outfit-{idx + 1}",
        "label": LABELS[idx] if idx < len(LABELS) else f"Option {idx + 1}",
        "title": _scrub_ids(str(raw.get("title") or f"{event_type.capitalize()} Look"), by_id),
        "items": items,
        "occasionFit": _scrub_ids(str(raw.get("occasion") or event_type), by_id),
        "weatherFit": w_line,
        "why": _scrub_ids(str(raw.get("explanation") or raw.get("why") or ""), by_id),
        "tip": _scrub_ids(str(raw.get("tip") or ""), by_id),
        "confidence": conf,
    }


def _per_slot(scored: list[dict]) -> list[dict]:
    taken: dict[str, int] = {}
    out = []
    for r in scored:
        slot = slot_of(r.get("category", ""))
        limit = PER_SLOT_K.get(slot, 0)
        if taken.get(slot, 0) < limit:
            taken[slot] = taken.get(slot, 0) + 1
            out.append(r)
    return out


def _answer_shopping(
    message: str,
    history: list[dict],
    weather: Optional[dict],
    avail: list[dict],
    honest: bool = False,
    lang: str = "mixed",
    city: Optional[str] = None,
) -> dict:
    event_type = _infer_event(message)
    city_label = (city or (weather or {}).get("city") or "Lahore").strip()
    region = _region_for_city(city_label)
    store_examples = _store_examples_for_region(region, city_label)
    w_line = sv.weather_text(weather) if weather else "Not specified"
    wardrobe_summary = ", ".join(
        f"{', '.join(r.get('colors') or [])} {r.get('category', '')}".strip()
        for r in avail[:15]
    ) or "Empty wardrobe"
    conv = "\n".join(f"{h['role'].upper()}: {h['text']}" for h in history[-4:])

    prompt = (
        f"You are a fashion & shopping advisor for a user located in {city_label}.\n"
        + _lang_line(lang) +
        f"User Location: {city_label}\n"
        f"Current Weather: {w_line}\n"
        f"Detected Occasion: {event_type}\n"
        f"User's Existing Wardrobe (for gap awareness): {wardrobe_summary}\n"
        f"Recent conversation:\n{conv or 'None'}\n\n"
        f"User shopping question: {message}\n\n"
        "RULES:\n"
        "1. User shopping advice maang raha hai — is baar wardrobe outfit cards MAT banao.\n"
        "2. Current weather (sardi/garmi/barish) aur event (wedding/party/casual/office) ke hisab se exact fabric (e.g., velvet, khaddar, jamawar, raw silk, cotton, lawn, wool blend), colours, aur styling suggest karo.\n"
        "3. Yeh bhi batao ke user ki existing wardrobe mein kya missing hai jo khareedna best rahega.\n"
        f"4. 3 se 4 specific shopping items suggest karo reliable online stores/websites jo {city_label} mein available hon (jaise {store_examples}) ke naam ke saath.\n"
        "5. Reply mein kabhi UUID/ID mat likho.\n"
    )
    if honest:
        prompt += "HONEST MODE: Seedha aur practical mashwara do, fizool tareef mat karo.\n"

    prompt += (
        "Return JSON only:\n"
        '{"reply": "detailed shopping & weather advice in the language requested above", '
        '"shopping_suggestions": ['
        '{"item": "Embroidered Velvet Shawl & Kurta", "store": "J. Junaid Jamshed", "reason": "Thand aur shaadi dono ke liye best"}'
        "]}"
    )

    reply = ""
    shop_links: list[dict] = []
    try:
        data = sv.as_object(sv.llm_json(prompt))
        reply = str(data.get("reply") or "").strip()
        raw_suggs = sv.as_list(data.get("shopping_suggestions"))
        shop_links = _build_shopping_links(raw_suggs, event_type, city=city_label)
    except Exception as e:
        sv.log_err("shopping chat failed, using fallback", e)

    if not shop_links:
        if region == "PK":
            default_suggs = [
                {
                    "item": f"{event_type.capitalize()} Kurta Shalwar / Waistcoat",
                    "store": "J. Junaid Jamshed",
                    "reason": f"{event_type.capitalize()} aur current weather ({w_line}) ke liye best formal option.",
                },
                {
                    "item": f"{event_type.capitalize()} Festive Outfit",
                    "store": "Khaadi",
                    "reason": "Seasonal fabric aur festive colours ke liye.",
                },
                {
                    "item": "Formal Shoes / Khussa / Loafers",
                    "store": "Daraz",
                    "reason": "Complete party/wedding look ke liye.",
                },
            ]
        else:
            default_suggs = [
                {
                    "item": f"{event_type.capitalize()} Outfit",
                    "store": store_examples.split(",")[0].strip(),
                    "reason": f"Best match for {event_type} in {city_label} ({w_line}).",
                },
                {
                    "item": f"{event_type.capitalize()} Layer / Jacket",
                    "store": store_examples.split(",")[1].strip() if "," in store_examples else "Zara",
                    "reason": "Seasonal layering and smart fit.",
                },
                {
                    "item": "Formal / Smart Casual Shoes",
                    "store": store_examples.split(",")[2].strip() if store_examples.count(",") >= 2 else "ASOS",
                    "reason": "Completes the outfit.",
                },
            ]
        shop_links = _build_shopping_links(default_suggs, event_type, city=city_label)

    if not reply:
        reply = (
            f"Mausam ({w_line}) aur {event_type} ke hisab se heavy/seasonal fabric (jaise winter mein khaddar, velvet, raw silk ya blazer; summer mein cotton/lawn) aur rich colours choose karein. "
            "Neeche di gayi websites par tap karke aap directly options dekh sakte hain:"
        )

    return {
        "reply": reply,
        "outfits": [],
        "items": [],
        "shoppingLinks": shop_links,
    }


def answer(
    uid: str,
    message: str,
    history: list[dict],
    weather: Optional[dict],
    rows: list[dict],
    honest: bool = False,
    lang: str = "mixed",
    city: Optional[str] = None,
    gender: Optional[str] = None,
) -> dict:
    avail = [r for r in rows if r.get("is_available", True)]

    if _is_shopping_query(message):
        return _answer_shopping(message, history, weather, avail, honest=honest, lang=lang, city=city)

    if not avail:
        has_laundry = bool(rows)
        return {
            "reply": (
                (
                    "All your clothes are in the laundry right now. Mark some items as available first!"
                    if lang == "en"
                    else "Aapke sab kapde abhi laundry mein hain. Pehle kisi item ko laundry se available karein!"
                )
                if has_laundry
                else (
                    "Your wardrobe is empty. Add some clothes from the Add tab first!"
                    if lang == "en"
                    else "Aapki wardrobe mein abhi koi kapda nahi hai. Pehle Add tab se kapde add karein!"
                )
            ),
            "outfits": [],
            "items": [],
            "shoppingLinks": [],
        }

    missing = [r for r in avail if not r.get("embedding")]
    if missing:
        try:
            vecs = sv.embed_texts([item_text(r) for r in missing], "RETRIEVAL_DOCUMENT")
            for r, v in zip(missing, vecs):
                r["embedding"] = v
                sv.update_row(uid, r["id"], {"embedding": v})
        except Exception as e:
            sv.log_err("embedding missing garments failed", e)

    try:
        q_vec = sv.embed_texts([message], "RETRIEVAL_QUERY")[0]
        scored = sorted(
            avail,
            key=lambda r: _cosine(q_vec, r.get("embedding") or [])
            + (0.15 if sv.days_since_worn(r) > 14 else (-0.30 if sv.days_since_worn(r) <= 3 else 0.0)),
            reverse=True,
        )
    except Exception:
        scored = sorted(avail, key=lambda r: sv.days_since_worn(r), reverse=True)

    top_rows = _per_slot(scored)
    garment_by_id = {r["id"]: sv.row_to_garment(r) for r in avail}
    event_type = _infer_event(message)
    temp_c = float(weather["temp"]) if weather and weather.get("temp") is not None else 25.0
    rain = int(weather.get("rain") or 0) if weather else 0
    w_line = sv.weather_text(weather) if weather else "Not specified"

    catalog = "\n".join(f"- ID={r['id']}: {item_text(r)}" for r in top_rows)
    conv = "\n".join(f"{h['role'].upper()}: {h['text']}" for h in history[-6:])

    prompt = (
        "You are a smart personal wardrobe stylist.\n"
        + _lang_line(lang) +
        f"Weather: {w_line}\n"
        f"Recent conversation:\n{conv or 'None'}\n\n"
        f"Available wardrobe items:\n{catalog}\n\n"
        f"User question: {message}\n\n"
        "RULES:\n"
        "1. Sirf diye gaye wardrobe IDs use karo. Kabhi fake ID mat banao.\n"
        "2. 1 se 3 complete outfits banao: har outfit mein (top + bottom) YA (dress/suit), aur shoes ZAROOR hon. "
        "Ek slot mein sirf ek item (2 tops ya 2 bottoms kabhi nahi). Jacket/coat optional layer hai. "
        "Watch aur haar/necklace optional accessories hain: sirf tab add karo jab suit karein (ek watch + ek haar tak).\n"
        "3. Sab se zyada days_since_worn wale kapde pehle suggest karo (9999 = kabhi nahi pehna).\n"
        "4. Jo kapde pichle 3 din mein pehne gaye hain (days_since_worn <= 3) unhe avoid karo.\n"
        "5. Har outfit ki explanation mein batao ke yeh kyun suit karta hai (e.g. 'kabhi nahi pehna' ya '45 din se nahi pehna').\n"
        "6. 'reply' ya 'explanation' mein KABHI UUID/ID mat likhna. Sirf colour + category likho (jaise 'Black kurta', 'Black shalwar').\n"
        "7. Agar user pooche ke pics show nahi ho rahi ya kahan hain, to batao ke outfit cards aur item strip mein pictures neeche show ho rahi hain. Kabhi mat bolo ke tum pictures show nahi kar sakte.\n"
    )
    if honest:
        prompt += (
            "HONEST MODE: Seedha sach bolo. Agar colours clash kar rahe hain ya outfit weak hai to naam le kar batao. 'great choice' mat likho.\n"
        )
    prompt += (
        "Return JSON only:\n"
        '{"reply": "friendly summary in the language requested above", '
        '"outfits": [{"title": "Smart Casual Look", "occasion": "' + event_type + '", '
        '"item_ids": ["id1", "id2"], "explanation": "why this outfit works", '
        '"tip": "optional styling tip", "score": 88}]}'
    )

    outfits_out: list[dict] = []
    reply = ""
    try:
        data = sv.as_object(sv.llm_json(prompt))
        reply = _scrub_ids(str(data.get("reply") or "").strip(), garment_by_id)
        raw_outfits = sv.as_list(data.get("outfits"))
        for idx, raw_o in enumerate(raw_outfits):
            parsed_o = _as_outfit_dict(raw_o, garment_by_id, idx, event_type, w_line)
            if parsed_o:
                outfits_out.append(parsed_o)
            if len(outfits_out) >= 3:
                break
    except Exception as e:
        sv.log_err("rag chat failed, falling back to rule outfits", e)

    if not outfits_out:
        rule_outfits = build_outfits(list(garment_by_id.values()), event_type, temp_c, rain)[:3]
        for idx, ro in enumerate(rule_outfits):
            ro["label"] = LABELS[idx] if idx < len(LABELS) else f"Option {idx + 1}"
            ro["title"] = _scrub_ids(f"{event_type.capitalize()} Look {idx + 1}", garment_by_id)
            ro["weatherFit"] = w_line
            if not ro.get("why"):
                ro["why"] = (
                    f"Colours and formality suit a {event_type} occasion."
                    if lang == "en"
                    else f"{event_type.capitalize()} ke liye colour aur formality match karti hai."
                )
            ro["why"] = _scrub_ids(str(ro.get("why") or ""), garment_by_id)
            outfits_out.append(ro)

    if not reply:
        if lang == "en":
            reply = (
                "Based on your wardrobe and what you haven't worn lately, these outfits work best:"
                if outfits_out
                else "You don't have enough items yet to build a full outfit. Add more tops, bottoms or shoes."
            )
        else:
            reply = (
                "Aapki wardrobe aur dead-stock rotation ke mutabiq yeh outfits best rahenge:"
                if outfits_out
                else "Aapki wardrobe mein abhi poora outfit banane ke liye items kam hain — mazeed top, bottom ya shoes add karein."
            )
    reply = _scrub_ids(reply, garment_by_id)

    flat_items = []
    seen_item_ids = set()
    for o in outfits_out:
        for it in o["items"]:
            if it["id"] not in seen_item_ids:
                seen_item_ids.add(it["id"])
                flat_items.append(it)

    return {"reply": reply, "outfits": outfits_out, "items": flat_items[:6], "shoppingLinks": []}