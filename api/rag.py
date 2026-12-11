# rag.py - semantic wardrobe retrieval + stylist chat with dead-stock wear rotation
import math
from typing import Optional

import services as sv

FORMALITY_WORDS = {1: "very casual", 2: "casual", 3: "smart casual", 4: "formal", 5: "very formal"}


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


def answer(
    uid: str,
    message: str,
    history: list[dict],
    weather: Optional[dict],
    rows: list[dict],
) -> dict:
    avail = [r for r in rows if r.get("is_available", True)]
    if not avail:
        return {
            "reply": "Aapki wardrobe mein abhi koi available kapda nahi hai. Pehle Wardrobe tab se kuch kapde add karein!",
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

    top_rows = scored[:15]
    catalog = "\n".join(f"- ID={r['id']}: {item_text(r)}" for r in top_rows)
    conv = "\n".join(f"{h['role'].upper()}: {h['text']}" for h in history[-6:])
    w_line = sv.weather_text(weather) if weather else "Not specified"

    prompt = (
        "You are a smart personal wardrobe stylist replying in friendly Roman Urdu + English.\n"
        f"Weather: {w_line}\n"
        f"Recent conversation:\n{conv or 'None'}\n\n"
        f"Available wardrobe items:\n{catalog}\n\n"
        f"User question: {message}\n\n"
        "RULES: "
        "1. Sirf diye gaye kapde use karo. "
        "2. Sab se zyada days_since_worn wale kapde pehle suggest karo (9999 matlab kabhi nahi pehna). "
        "3. Jo kapde pichle 3 din mein pehne gaye hain (days_since_worn <= 3) unhe avoid karo. "
        "4. Har item ke saath ek line likho ke kyun chuna (e.g. '47 din se nahi pehna' ya 'kabhi nahi pehna').\n"
        'Return JSON only: {"reply": "your helpful styling advice", "itemIds": ["id1", "id2"]}'
    )

    try:
        data = sv.as_object(sv.llm_json(prompt))
        reply = str(data.get("reply") or "").strip()
        wanted_ids = set(sv.as_string_list(data.get("itemIds")))
        picked = [sv.row_to_garment(r) for r in top_rows if r["id"] in wanted_ids][:5]
        if not reply:
            raise ValueError("Empty reply")
        return {"reply": reply, "items": picked}
    except Exception as e:
        sv.log_err("rag chat failed", e)
        return {
            "reply": "Aapki wardrobe ke mutabiq yeh items best rahenge (jo zyada din se nahi pehne gaye):",
            "items": [sv.row_to_garment(r) for r in top_rows[:3]],
        }