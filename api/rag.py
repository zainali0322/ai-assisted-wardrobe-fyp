# rag.py - semantic wardrobe retrieval + complete outfit building with dead-stock wear rotation
import math
import re
from typing import Optional

import services as sv
from outfits import build_outfits, is_complete_outfit, slot_of

FORMALITY_WORDS = {1: "very casual", 2: "casual", 3: "smart casual", 4: "formal", 5: "very formal"}
LABELS = ["Best Recommended Outfit", "Second Option", "Alternative Look"]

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


def answer(
    uid: str,
    message: str,
    history: list[dict],
    weather: Optional[dict],
    rows: list[dict],
    honest: bool = False,
) -> dict:
    avail = [r for r in rows if r.get("is_available", True)]
    if not avail:
        has_laundry = bool(rows)
        return {
            "reply": (
                "Aapke sab kapde abhi laundry mein hain. Pehle kisi item ko laundry se available karein!"
                if has_laundry
                else "Aapki wardrobe mein abhi koi kapda nahi hai. Pehle Add tab se kapde add karein!"
            ),
            "outfits": [],
            "items": [],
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
        "You are a smart personal wardrobe stylist replying in friendly Roman Urdu + English.\n"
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
        '{"reply": "friendly Roman Urdu + English summary", '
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
            ro["title"] = f"{event_type.capitalize()} Look {idx + 1}"
            ro["weatherFit"] = w_line
            if not ro.get("why"):
                ro["why"] = f"{event_type.capitalize()} ke liye colour aur formality match karti hai."
            ro["title"] = _scrub_ids(str(ro.get("title") or ""), garment_by_id)
            ro["why"] = _scrub_ids(str(ro.get("why") or ""), garment_by_id)
            outfits_out.append(ro)

    if not reply:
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

    return {"reply": reply, "outfits": outfits_out, "items": flat_items[:6]}