# Offline tests for the chat/RAG logic with a fake Gemini: python test_rag.py
from unittest import mock
import numpy as np
import rag
import services as sv


def row(i, cat, color, f, avail=True, emb=None):
    return {"id": i, "image_url": "u", "category": cat, "colors": [color], "pattern": "solid",
            "formality": f, "seasons": ["all"], "is_available": avail, "user_verified": True, "embedding": emb}


def rows():
    return [row("a", "shirt", "white", 4), row("b", "t-shirt", "black", 1), row("c", "trousers", "black", 4),
            row("d", "jeans", "blue", 2), row("e", "shoes", "black", 4), row("x", "shirt", "red", 3, avail=False)]


def fake_embed(texts, task):
    return [[1.0, 0.0] if "shirt" in t or "trousers" in t or "shoes" in t else [0.0, 1.0] for t in texts]


with mock.patch.object(sv, "embed_texts", side_effect=fake_embed), mock.patch.object(sv, "update_row"):
    # 1) khali wardrobe
    assert rag.answer("u", "hi", [], None, [])["outfits"] == []

    # 2) achha jawab: valid outfit + nakli id wala + adhoora outfit hat jaye
    good = {"reply": "Ye lo", "outfits": [
        {"title": "Formal", "occasion": "wedding", "item_ids": ["a", "c", "e"], "colors": "mono", "explanation": "smart", "tip": "", "score": 90},
        {"title": "Fake", "item_ids": ["a", "ghost", "e"], "score": 80},          # nakli id
        {"title": "Half", "item_ids": ["a", "e"], "score": 70},                   # bottom nahi
        {"title": "Laundry", "item_ids": ["x", "c"], "score": 70},                # laundry wali shirt
        {"title": "Two tops", "item_ids": ["a", "b", "c"], "score": 60}]}         # 2 tops
    with mock.patch.object(sv, "llm_json", return_value=good):
        out = rag.answer("u", "shaadi", [], {"temp": 20.0, "rain": 0}, rows())
    assert len(out["outfits"]) == 1, out
    o = out["outfits"][0]
    assert [g["id"] for g in o["items"]] == ["a", "c", "e"] and o["label"] == rag.LABELS[0] and o["confidence"] == 0.9
    assert "embedding" not in o["items"][0]

    # 2b) Gemini [ {...} ] (list) bheje, ya outfits mein kharab entries hon: 500 nahi, valid outfit phir bhi mile
    with mock.patch.object(sv, "llm_json", return_value=[good]):
        assert len(rag.answer("u", "shaadi", [], None, rows())["outfits"]) == 1
    messy = {"reply": "ok", "outfits": ["just text", {"item_ids": "a"}, {"item_ids": [{"x": 1}]}, None,
                                         {"title": "Ok", "item_ids": ["a", "c", "e"], "score": "85"}]}
    with mock.patch.object(sv, "llm_json", return_value=messy):
        out = rag.answer("u", "shaadi", [], None, rows())
    assert len(out["outfits"]) == 1 and out["outfits"][0]["confidence"] == 0.85
    with mock.patch.object(sv, "llm_json", return_value={"outfits": "none"}):
        assert isinstance(rag.answer("u", "shaadi", [], None, rows())["outfits"], list)   # fallback rules, crash nahi

    # 3) Gemini fail: rule-based fallback, laundry wali shirt kabhi nahi
    with mock.patch.object(sv, "llm_json", side_effect=RuntimeError("quota")):
        out = rag.answer("u", "interview hai", [], None, rows())
    assert out["outfits"] and all(i["id"] != "x" for o in out["outfits"] for i in o["items"])
    assert out["outfits"][0]["label"] == rag.LABELS[0]

    # 4) Embedding bhi fail: phir bhi jawab aaye
    with mock.patch.object(sv, "embed_texts", side_effect=RuntimeError("down")), \
         mock.patch.object(sv, "llm_json", return_value=good):
        out = rag.answer("u", "shaadi", [], None, rows())
    assert len(out["outfits"]) == 1

    # 5) Kuch bhi suit na kare: LLM khali list de aur rules bhi na bana saken (shoes nahi)
    only = [row("a", "shirt", "white", 4), row("c", "trousers", "black", 4)]
    with mock.patch.object(sv, "llm_json", return_value={"reply": "Shoes nahi hain", "outfits": []}):
        out = rag.answer("u", "party", [], None, only)
    assert out["outfits"] == [] and "Shoes" in out["reply"]

    # 6) retrieval sirf slot ke andar k=4 tak, aur sab laundry mein ho to saaf message
    assert "laundry" in rag.answer("u", "hi", [], None, [row("x", "shirt", "red", 3, avail=False)])["reply"]

# 7) Language toggle: lang="en" must tell the model to answer in English only; default stays Roman Urdu
seen = []


def spy(prompt):
    seen.append(prompt)
    return {"reply": "", "outfits": []}


with mock.patch.object(sv, "embed_texts", side_effect=fake_embed), mock.patch.object(sv, "update_row"):
    with mock.patch.object(sv, "llm_json", side_effect=spy):
        out_en = rag.answer("u", "party", [], None, rows(), lang="en")
        out_ur = rag.answer("u", "party", [], None, rows())
        rag.answer("u", "party ke liye kya khareedun shopping", [], None, rows(), lang="en")
assert "plain English only" in seen[0] and "Do NOT use Roman Urdu" in seen[0], seen[0][:300]
assert "Roman Urdu mixed with English" in seen[1]
assert "plain English only" in seen[2]                                  # shopping prompt too
assert "ke liye" not in out_en["reply"] and "Based on your wardrobe" in out_en["reply"]   # fallback reply in English
assert "Aapki wardrobe" in out_ur["reply"]
assert "Mark some items" in rag.answer("u", "hi", [], None, [row("x", "shirt", "red", 3, avail=False)], lang="en")["reply"]
print("RAG OK")
