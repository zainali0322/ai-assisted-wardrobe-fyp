import os, time
os.environ.setdefault("SUPABASE_URL", "http://127.0.0.1:9")
import imaging, services as sv

# box flattening
assert imaging.normalize_box([286, 77, [702, 747]], 800, 1000) == [286.0, 77.0, 702.0, 747.0]
assert imaging.normalize_box([1, 2, 3], 10, 10) is None

# circuit breaker
imaging._SPACE_DOWN.clear()
imaging._mark_space_down("a/b", RuntimeError("You have exceeded your ZeroGPU runs limit"))
assert imaging._space_is_down("a/b")
imaging._mark_space_down("c/d", ValueError("Cannot find a function with `api_name`: /predict."))
assert imaging._space_is_down("c/d")
imaging._mark_space_down("e/f", RuntimeError("boring error"))
assert not imaging._space_is_down("e/f")

# weather cache: second call must not hit the network
calls = []
def fake(city, iso_datetime=None, lat=None, lon=None):
    calls.append(1)
    return {"ok": True, "temp": 20}
sv._get_weather_uncached = fake
sv._WEATHER_CACHE.clear()
sv.get_weather("Lahore"); sv.get_weather("lahore ")
assert len(calls) == 1, calls
print("RESILIENCE OK")
