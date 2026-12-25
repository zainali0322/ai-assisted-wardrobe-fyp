# Offline tests for every API route with fake Supabase/Gemini: python test_routes.py
from unittest import mock
from fastapi.testclient import TestClient
import main
import services as sv

cl = TestClient(main.app)
AUTH = {"Authorization": "Bearer good-token"}
UID = "11111111-1111-1111-1111-111111111111"


def row(i, cat, color, f, avail=True, emb=None):
    return {"id": i, "image_url": "u", "storage_path": "p", "category": cat, "colors": [color],
            "pattern": "solid", "formality": f, "seasons": ["all"], "is_available": avail,
            "user_verified": False, "created_at": "2026-12-01T00:00:00Z", "embedding": emb}


rows = [row("a", "shirt", "light blue", 3), row("c", "jeans", "dark blue", 2), row("d", "shoes", "white", 1)]


def fake_verify(token):
    if token == "good-token":
        return UID
    raise ValueError("bad")


with mock.patch.object(sv, "verify_token", side_effect=fake_verify):
    # --- auth ---
    assert cl.get("/health").json()["ok"] is True
    assert cl.get("/garments").status_code == 401                              # token nahi
    assert cl.get("/garments", headers={"Authorization": "Bearer bad"}).status_code == 401

    # --- garments ---
    with mock.patch.object(sv, "list_rows", return_value=rows):
        r = cl.get("/garments", headers=AUTH)
        assert r.status_code == 200 and r.json()[0]["imageUrl"] == "u" and "embedding" not in r.json()[0]
    import io
    from PIL import Image
    buf = io.BytesIO(); Image.new("RGB", (1000, 1000), (10, 90, 200)).save(buf, "JPEG"); photo = buf.getvalue()
    tags = {"category": "shirt", "colors": ["blue"], "pattern": "solid", "formality": 3, "seasons": ["all"], "box": [250, 250, 750, 750]}
    with mock.patch.object(sv, "list_rows", return_value=[]), \
         mock.patch.object(sv, "tag_garment", return_value=dict(tags)) as tg, \
         mock.patch.object(sv, "upload_image", return_value=("p", "https://u/p.jpg")) as up, \
         mock.patch.object(sv, "insert_row", return_value=rows[0]) as ins:
        r = cl.post("/garments", headers=AUTH, files={"file": ("a.jpg", photo, "image/jpeg")})
        assert r.status_code == 200 and ins.call_args[0][0]["user_id"] == UID
        assert "box" not in ins.call_args[0][0]                                # box DB mein nahi jata
        assert tg.call_args[0][1] == "image/jpeg"                              # Gemini ko saaf JPEG gayi
        assert max(Image.open(io.BytesIO(tg.call_args[0][0])).size) <= 768     # Gemini ko chhoti photo gayi
        uploaded = Image.open(io.BytesIO(up.call_args[0][1])).size
        assert uploaded[0] < 700 and uploaded[1] < 700, uploaded               # crop hui photo save hui
        assert cl.post("/garments", headers=AUTH, files={"file": ("a.jpg", b"not an image", "image/jpeg")}).status_code == 400
    # kapda nahi hai: 422 aur photo store nahi hoti
    with mock.patch.object(sv, "list_rows", return_value=[]), \
         mock.patch.object(sv, "tag_garment", return_value=dict(tags, is_clothing=False)), \
         mock.patch.object(sv, "upload_image") as up2:
        r = cl.post("/garments", headers=AUTH, files={"file": ("a.jpg", photo, "image/jpeg")})
        assert r.status_code == 422 and "clothing" in r.json()["detail"], r.text
        up2.assert_not_called()
    with mock.patch.object(sv, "update_row", return_value=dict(rows[0], is_available=False)) as up:
        r = cl.patch("/garments/00000000-0000-0000-0000-00000000000a", headers=AUTH, json={"isAvailable": False})
        assert r.json()["isAvailable"] is False and "embedding" not in up.call_args[0][2]
        cl.patch("/garments/00000000-0000-0000-0000-00000000000a", headers=AUTH, json={"category": "kurta"})
        assert up.call_args[0][2]["embedding"] is None                         # tags badle: vector reset
        assert cl.patch("/garments/00000000-0000-0000-0000-00000000000a", headers=AUTH, json={"formality": 9}).status_code == 422
    with mock.patch.object(sv, "delete_rows", return_value=1):
        assert cl.delete("/garments/00000000-0000-0000-0000-00000000000a", headers=AUTH).json() == {"deleted": 1}

    # --- rule-based outfits ---
    with mock.patch.object(sv, "list_rows", return_value=rows), \
         mock.patch.object(sv, "get_weather", return_value={"temp": 22.0, "rain": 0}), \
         mock.patch.object(sv, "explain", return_value=["theek hai"]):
        r = cl.post("/outfits", headers=AUTH, json={"eventType": "office", "dateTime": "2026-12-01T09:00:00", "city": "Lahore"})
        assert r.status_code == 200 and r.json()[0]["why"] == "theek hai" and len(r.json()[0]["items"]) == 3
        assert r.json()[0]["weatherFit"] == "22 C, rain chance 0%"                # server ki sachi mausam line

    # --- chat (rag mocked) ---
    with mock.patch.object(sv, "list_rows", return_value=rows) as lr, \
         mock.patch("rag.answer", return_value={"reply": "ok", "outfits": []}) as ans:
        r = cl.post("/chat", headers=AUTH, json={"message": "shaadi ke liye", "history": [{"role": "user", "text": "hi"}, {"role": "system", "text": "x"}]})
        assert r.status_code == 200 and r.json()["reply"] == "ok"
        assert lr.call_args[1]["with_embedding"] is True
        assert [h["role"] for h in ans.call_args[0][2]] == ["user"]            # system role hata diya
        assert cl.post("/chat", headers=AUTH, json={"message": ""}).status_code == 422
    # chat + mausam: city par aaj ka mausam (tarikh nahi), na mile to jawab mein sach likha ho
    with mock.patch.object(sv, "list_rows", return_value=rows), \
         mock.patch.object(sv, "get_weather", return_value={"temp": 25.0, "rain": 0, "ok": False, "place": "X"}) as gw, \
         mock.patch("rag.answer", return_value={"reply": "ok", "outfits": []}) as ans:
        r = cl.post("/chat", headers=AUTH, json={"message": "party", "city": "Lahore"})
        assert gw.call_args[0] == ("Lahore",), gw.call_args                      # koi tarikh nahi bheji
        assert ans.call_args[0][3] is None                                        # nakli 25 C Gemini ko nahi diya
        assert "mausam load nahi" in r.json()["reply"]
    with mock.patch.object(sv, "list_rows", return_value=rows), \
         mock.patch.object(sv, "get_weather", return_value={"temp": 14.0, "tmax": 20.0, "tmin": 8.0, "rain": 10, "ok": True, "place": "Lahore"}), \
         mock.patch("rag.answer", return_value={"reply": "ok", "outfits": []}) as ans:
        r = cl.post("/chat", headers=AUTH, json={"message": "party", "city": "Lahore"})
        assert ans.call_args[0][3]["tmax"] == 20.0 and r.json()["reply"] == "ok"
    main._chat_hits[UID] = [__import__("time").time()] * 30
    assert cl.post("/chat", headers=AUTH, json={"message": "hi"}).status_code == 429
    main._chat_hits.clear()

    # --- saved outfits ---
    with mock.patch.object(sv, "list_rows", return_value=rows), \
         mock.patch.object(sv, "insert_saved", return_value={"id": "s1"}) as ins:
        r = cl.post("/saved", headers=AUTH, json={"name": "Office", "itemIds": ["a", "c"], "confidence": 0.8, "why": "w"})
        assert r.json() == {"id": "s1"} and ins.call_args[0][0]["score"] == 80
        assert cl.post("/saved", headers=AUTH, json={"name": "X", "itemIds": ["zzz"]}).status_code == 400
        saved_row = {"id": "s1", "name": "Office", "occasion": "", "item_ids": ["a", "gone"], "explanation": "w",
                     "score": 80, "created_at": "2026-12-01"}
        with mock.patch.object(sv, "list_saved", return_value=[saved_row]):
            r = cl.get("/saved", headers=AUTH).json()
            assert r[0]["confidence"] == 0.8 and [i["id"] for i in r[0]["items"]] == ["a"]   # delete hui item hat gayi
    with mock.patch.object(sv, "delete_saved", return_value=1):
        assert cl.delete("/saved/00000000-0000-0000-0000-00000000000a", headers=AUTH).json() == {"deleted": 1}

    # --- planner + style stats ---
    g1, g2 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
    prow = [dict(row(g1, "shirt", "blue", 3), last_worn_at="2026-12-01"), row(g2, "jeans", "blue", 2)]
    with mock.patch.object(sv, "list_rows", return_value=prow):
        st = cl.get("/stats/style", headers=AUTH).json()
        assert st["total"] == 2 and st["worn"] == 1 and st["never_worn"] == 1 and st["by_category"]["shirt"] == 1
        with mock.patch.object(sv, "planner_save", side_effect=lambda u, d, ids: {"date_str": d, "garment_ids": ids}) as ps:
            r = cl.put("/planner", headers=AUTH, json={"date_str": "2026-12-22", "garment_ids": [g1, "cccccccc-cccc-cccc-cccc-cccccccccccc"]})
            assert r.json()["entry"]["garment_ids"] == [g1]                      # doosre user ki id hat gayi
            assert ps.call_args[0][:2] == (UID, "2026-12-22")
            assert cl.put("/planner", headers=AUTH, json={"date_str": "22-12-2026", "garment_ids": []}).status_code == 400
            assert cl.put("/planner", headers=AUTH, json={"date_str": "2026-12-22", "garment_ids": ["x'; drop"]}).status_code == 400
    with mock.patch.object(sv, "planner_list", return_value=[{"date_str": "2026-12-22", "garment_ids": [g1]}]):
        assert cl.get("/planner", headers=AUTH).json()["entries"][0]["date_str"] == "2026-12-22"
    assert cl.get("/planner").status_code == 401

    # --- delete account ---
    with mock.patch.object(sv, "delete_account") as da, mock.patch.object(sv, "list_rows", return_value=[]):
        assert cl.delete("/me", headers=AUTH).json() == {"deleted": True}
        da.assert_called_once_with(UID)
# --- Supabase key formats: naya sb_secret_ key sirf apikey header mein jata hai ---
sv.SB_KEY = "sb_secret_abc"
assert sv._auth_headers() == {"apikey": "sb_secret_abc"}
sv.SB_KEY = "eyJlegacy.jwt.key"
assert sv._auth_headers() == {"apikey": "eyJlegacy.jwt.key", "Authorization": "Bearer eyJlegacy.jwt.key"}
print("ROUTES OK")
