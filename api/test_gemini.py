# Offline tests for the Gemini helpers with a fake client (no key, no internet): python test_gemini.py
import json
from unittest import mock
import services as sv

sv.time.sleep = lambda s: None            # tests mein intezar nahi


class FakeResponse:
    def __init__(self, text):
        self.text = text


class NotFound(Exception):
    code = 404


def fake_client(behaviour):
    """behaviour(model) -> text, or raises. Records which models were tried."""
    tried = []

    class Models:
        def generate_content(self, model, contents, config=None):
            tried.append(model)
            return FakeResponse(behaviour(model))

    class Client:
        models = Models()

    return Client(), tried


GOOD = json.dumps({"is_clothing": True, "category": "Jeans", "colors": ["Blue"], "pattern": "solid",
                   "formality": 2, "seasons": ["autumn", "bad"], "box": [100, 100, 900, 900]})

# 1) pehla model band (404) -> doosra chal jata hai aur yaad rakha jata hai
sv._good_model["name"] = None
sv._dead_models.clear()
sv.GEN_MODELS[:] = ["old-model", "new-model"]


def behaviour(model):
    if model == "old-model":
        raise NotFound("404 NOT_FOUND models/old-model is not found")
    return GOOD


client, tried = fake_client(behaviour)
with mock.patch.object(sv, "_client", return_value=client):
    tags = sv.tag_garment(b"x", "image/jpeg")
    assert tried == ["old-model", "new-model"], tried
    assert tags["category"] == "jeans" and tags["colors"] == ["blue"] and tags["seasons"] == ["autumn"]
    assert tags["box"] == [100, 100, 900, 900] and tags["is_clothing"] is True
    tried.clear()
    sv.tag_garment(b"x", "image/jpeg")
    assert tried == ["new-model"], tried                      # ab seedha chalta hua model
    assert "old-model" in sv._dead_models

# 2) dusri tarah ka error (quota/key) -> model nahi badalta, tags "unknown", is_clothing True (user khud chun le)
sv._good_model["name"] = None
sv._dead_models.clear()


def bad_key(model):
    raise RuntimeError("400 INVALID_ARGUMENT API key not valid")


client, tried = fake_client(bad_key)
with mock.patch.object(sv, "_client", return_value=client):
    tags = sv.tag_garment(b"x", "image/jpeg")
    assert tried == ["old-model"], tried                     # key ghalat: baqi models try karne ka fayda nahi
    assert tags["category"] == "unknown" and tags["is_clothing"] is True and tags["box"] is None

# 2b) 503 "high demand" -> agla model; pehla model dead nahi hota
sv._good_model["name"] = None
sv._dead_models.clear()


class Busy(Exception):
    code = 503


def busy_first(model):
    if model == "old-model":
        raise Busy("503 UNAVAILABLE This model is currently experiencing high demand")
    return GOOD


client, tried = fake_client(busy_first)
with mock.patch.object(sv, "_client", return_value=client):
    assert sv.tag_garment(b"x", "image/jpeg")["category"] == "jeans"
    assert tried == ["old-model", "new-model"] and "old-model" not in sv._dead_models

# 2c) sab models ek round mein busy, doosre round mein chal jayein
sv._good_model["name"] = None
calls = {"n": 0}


def flaky(model):
    calls["n"] += 1
    if calls["n"] <= 2:
        raise Busy("503 UNAVAILABLE")
    return GOOD


client, tried = fake_client(flaky)
with mock.patch.object(sv, "_client", return_value=client):
    assert sv.tag_garment(b"x", "image/jpeg")["category"] == "jeans"
    assert len(tried) == 3, tried

# 2d) ReadTimeout bhi "busy" maana jata hai
sv._good_model["name"] = None
calls["n"] = 0


def slow(model):
    calls["n"] += 1
    if calls["n"] == 1:
        raise RuntimeError("ReadTimeout: The read operation timed out")
    return GOOD


client, tried = fake_client(slow)
with mock.patch.object(sv, "_client", return_value=client):
    assert sv.tag_garment(b"x", "image/jpeg")["category"] == "jeans"

# 3) kapda nahi hai
client, tried = fake_client(lambda m: json.dumps({"is_clothing": False, "category": "dog"}))
with mock.patch.object(sv, "_client", return_value=client):
    assert sv.tag_garment(b"x", "image/jpeg")["is_clothing"] is False

# 4) kharab JSON -> default, crash nahi
client, tried = fake_client(lambda m: "not json at all")
with mock.patch.object(sv, "_client", return_value=client):
    assert sv.tag_garment(b"x", "image/jpeg")["category"] == "unknown"

# 5) saare models band -> aakhri error upar jata hai
sv._good_model["name"] = None
sv._dead_models.clear()
client, tried = fake_client(lambda m: (_ for _ in ()).throw(NotFound("404 not found")))
with mock.patch.object(sv, "_client", return_value=client):
    try:
        sv.llm_json("hi")
        raise SystemExit("should have failed")
    except NotFound:
        assert set(tried) == {"old-model", "new-model"}
# 6) Client ek hi rehta hai (pehle har baar naya banta tha aur band ho jata tha: "client has been closed")
import gc, os
os.environ.setdefault("GEMINI_API_KEY", "dummy-key-for-test")
sv._client_cache.clear()
first = sv._client()
gc.collect()
assert sv._client() is first and sv._client() is first
# 7) delete: photo ki safai fail ho to bhi delete kamyab (DB row ud chuki hai)
with mock.patch.object(sv, "_rest", return_value=[{"storage_path": "u/a.jpg"}]), \
     mock.patch.object(sv.httpx, "request", side_effect=RuntimeError("storage down")):
    assert sv.delete_rows("uid", "gid") == 1
print("GEMINI OK")
