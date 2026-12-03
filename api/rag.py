# rag.py - "Ask Your Wardrobe": retrieve (sirf is user ke kapde) -> generate (Gemini) -> validate.
# Anees ki RAG idea + hamare rules: Gemini ko sirf wahi kapde dikhte hain jo user ke wardrobe mein hain,
# aur Gemini ke banaye hue nakli ya adhoore outfits server pe hata diye jate hain.
import numpy as np

import services as sv
from outfits import build_outfits, slot_of

LABELS = ["Best Recommended Outfit", "Alternative Outfit", "Simple & Comfortable Outfit"]
FORMALITY_WORDS = {1: "very casual", 2: "casual", 3: "smart casual", 4: "formal", 5: "very formal"}
EMPTY_REPLY = "Aap ka wardrobe khali hai, isliye abhi kuch suggest nahi kar sakta. Pehle kuch kapde add karo!"


def item_text(g):
    """Wo text jo embed hota hai (search isi pe hoti hai)."""
    return "%s, colour %s, pattern %s, %s (formality %d/5), seasons %s" % (
        g["category"], ", ".join(g["colors"]) or "unknown", g["pattern"],
        FORMALITY_WORDS.get(g["formality"], "casual"), g["formality"],
        ", ".join(g["seasons"]) or "all")


def _unit(v):
    v = np.asarray(v, dtype=np.float32)
    n = np.linalg.norm(v)
    return v / n if n else v


def ensure_embeddings(uid, rows):
    """Jin kapdon ka vector nahi bana unka ek saath bana kar DB mein rakh do."""
    missing = [r for r in rows if not r.get("embedding")]
    if not missing:
        return
    try:
        vecs = sv.embed_texts([item_text(sv.row_to_garment(r)) for r in missing], "RETRIEVAL_DOCUMENT")
        for r, v in zip(missing, vecs):
            r["embedding"] = v
            try:
                sv.update_row(uid, r["id"], {"embedding": v})
            except Exception:
                pass                                   # agli baar dobara try hoga
    except Exception as e:
        sv.log_err("could not embed wardrobe", e)


def retrieve(garments, emb, qvec, k=4):
    """Har slot (top, bottom, shoes...) se query se sab se milte k kapde."""
    by_slot = {}
    for g in garments:
        by_slot.setdefault(slot_of(g["category"]), []).append(g)
    out = []
    for items in by_slot.values():
        scored = []
        for g in items:
            v = emb.get(g["id"])
            scored.append((float(_unit(v) @ qvec) if v else -1.0, g))
        scored.sort(key=lambda t: t[0], reverse=True)
        out += [g for _, g in scored[:k]]
    return out


def valid_combo(items):
    slots = [slot_of(g["category"]) for g in items]
    if len(slots) != len(set(slots)):
        return False                                   # ek slot mein do cheezein nahi
    return "full" in slots or {"top", "bottom"} <= set(slots)


def _history_text(history):
    return "\n".join("%s: %s" % (h["role"], h["text"][:300]) for h in history[-6:])


def _weather_text(w):
    return sv.weather_text(w)


def answer(uid, message, history, weather, rows):
    garments = [sv.row_to_garment(r) for r in rows]
    if not garments:
        return {"reply": EMPTY_REPLY, "outfits": []}
    usable = [g for g in garments if g["isAvailable"] and slot_of(g["category"])]
    if not usable:
        return {"reply": "Aap ke saare kapde laundry mein hain ya unki category samajh nahi aayi. "
                         "Kapdon ki category theek karo.", "outfits": []}

    # 1) RETRIEVE
    ensure_embeddings(uid, rows)
    emb = {r["id"]: r.get("embedding") for r in rows}
    candidates = usable
    try:
        q = message + ((" weather " + _weather_text(weather)) if weather else "")
        qvec = _unit(sv.embed_texts([q], "RETRIEVAL_QUERY")[0])
        candidates = retrieve(usable, emb, qvec) or usable
    except Exception as e:
        sv.log_err("embedding failed, using all clothes", e)
    lookup = {g["id"]: g for g in candidates}

    # 2) GENERATE
    catalog = "\n".join("[%s] %s | %s | %s | formality %d/5 | seasons %s" % (
        g["id"], g["category"], ",".join(g["colors"]) or "?", g["pattern"], g["formality"],
        ",".join(g["seasons"]) or "all") for g in candidates)
    prompt = ('You are a personal stylist. Build outfits ONLY from the WARDROBE list below. '
              'Never invent an item. Refer to items by their id.\n'
              'An outfit needs one top + one bottom, or one full piece (dress, suit, ...). '
              'Add shoes or outerwear only if they are in the list.\n'
              'If nothing suits the request, return an empty "outfits" list and say what is missing in "reply".\n'
              'Write "reply", "occasion", "colors", "explanation" and "tip" in the same language the user '
              'used (English or Roman Urdu).\n\nWARDROBE:\n%s\n\nWEATHER: %s\nCONVERSATION:\n%s\nUSER: %s\n\n'
              'Return ONLY JSON: {"reply": "friendly 2-3 sentences", "outfits": [{"title": "", "occasion": "", '
              '"item_ids": ["id"], "colors": "colour match note", "explanation": "why it suits", '
              '"tip": "optional tip", "score": 0-100}]}\n'
              'Give up to 3 outfits: 1 best, 2 alternative, 3 simple and comfortable.'
              % (catalog, _weather_text(weather), _history_text(history), message))
    try:
        data = sv.as_object(sv.llm_json(prompt))
    except Exception as e:
        sv.log_err("gemini chat failed, using rule-based outfits", e)
        data = {}

    # 3) VALIDATE (nakli id, adhoore ya laundry wale outfits hata do)
    outfits = []
    for o in sv.as_list(data.get("outfits"))[:6]:        # kharab entries chhod kar 3 sahi outfits tak
        if not isinstance(o, dict):
            continue
        ids = list(dict.fromkeys(i for i in sv.as_list(o.get("item_ids")) if isinstance(i, str)))
        items = [lookup[i] for i in ids if i in lookup]
        if len(items) != len(ids) or not items or not valid_combo(items):
            continue
        try:
            score = max(0, min(100, int(o.get("score", 0))))
        except (TypeError, ValueError):
            score = 0
        outfits.append({
            "id": "c%d" % (len(outfits) + 1), "items": items,
            "label": LABELS[len(outfits)], "title": str(o.get("title") or "Outfit"),
            "occasionFit": str(o.get("occasion") or ""),
            "weatherFit": str(o.get("colors") or _weather_text(weather)),
            "why": str(o.get("explanation") or ""), "tip": str(o.get("tip") or ""),
            "confidence": round(score / 100, 2),
        })
        if len(outfits) == 3:
            break
    reply = str(data.get("reply") or "")
    if outfits:
        return {"reply": reply or "Ye raha aap ke wardrobe se meri recommendation.", "outfits": outfits}

    # 4) FALLBACK: Gemini na chale ya koi valid outfit na bane to rule-based suggestions
    w = weather or {"temp": 25.0, "rain": 0}
    rule = build_outfits(usable, message, w["temp"], w["rain"])
    for i, o in enumerate(rule):
        o.update({"id": "c%d" % (i + 1), "label": LABELS[i], "title": "Outfit %d" % (i + 1), "tip": "",
                  "why": "Formality aur mausam ke rules ke mutabiq suggestion."})
    if rule:
        return {"reply": "AI abhi poora jawab nahi de saka, isliye rules ke mutabiq ye outfits banaye hain.",
                "outfits": rule}
    return {"reply": reply or "Aap ke maujooda kapdon se poora outfit nahi ban sakta. "
                              "Top, bottom aur shoes add karke dobara poochho.", "outfits": []}
