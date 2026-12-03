# Offline tests for the weather helper with a fake Open-Meteo (no internet): python test_weather.py
from unittest import mock
import services as sv


class Resp:
    def __init__(self, data):
        self._d = data

    def json(self):
        return self._d


def fake_get(responses):
    calls = []

    def get(url, params=None, timeout=None):
        calls.append((url.split("/")[2], dict(params or {})))
        return Resp(responses(url, params or {}))

    return get, calls


DAILY = {"daily": {"temperature_2m_max": [20.0], "temperature_2m_min": [8.0], "precipitation_probability_max": [35]}}


def normal(url, params):
    if "geocoding" in url:
        return {"results": [{"name": "Lahore", "latitude": 31.5, "longitude": 74.3}]} if params["name"] == "Lahore" else {}
    return DAILY


# 1) normal: aaj ka mausam (forecast_days=1), average temp, high/low, baarish
get, calls = fake_get(normal)
with mock.patch.object(sv.httpx, "get", get):
    w = sv.get_weather("Lahore")
assert w["ok"] and w["temp"] == 14.0 and w["tmax"] == 20.0 and w["tmin"] == 8.0 and w["rain"] == 35 and w["place"] == "Lahore", w
forecast_params = calls[-1][1]
assert forecast_params["forecast_days"] == 1 and "start_date" not in forecast_params      # UTC tarikh wala bug nahi
assert "timezone" in forecast_params and forecast_params["timezone"] == "auto"
assert sv.weather_text(w) == "Lahore: high 20 C, low 8 C, rain chance 35%", sv.weather_text(w)

# 2) "Lahore, Pakistan" nahi milta -> sirf "Lahore" se mil jata hai
get, calls = fake_get(normal)
with mock.patch.object(sv.httpx, "get", get):
    assert sv.get_weather("Lahore, Pakistan")["ok"]
assert [c[1]["name"] for c in calls if "geocoding" in c[0]] == ["Lahore, Pakistan", "Lahore"]

# 3) kisi din ki tarikh (outfits tab)
get, calls = fake_get(normal)
with mock.patch.object(sv.httpx, "get", get):
    sv.get_weather("Lahore", "2026-12-10T09:00:00")
assert calls[-1][1]["start_date"] == "2026-12-10" and calls[-1][1]["end_date"] == "2026-12-10"

# 4) shehar nahi mila / forecast error / internet band: ok False, 25 C, crash nahi, aur sach bola jata hai
for label, responses in [("unknown city", lambda u, p: {}),
                         ("forecast error", lambda u, p: {"results": [{"name": "X", "latitude": 1, "longitude": 2}]} if "geocoding" in u else {"error": True, "reason": "out of range"})]:
    get, calls = fake_get(responses)
    with mock.patch.object(sv.httpx, "get", get):
        w = sv.get_weather("Nowhere")
    assert not w["ok"] and w["temp"] == 25.0, (label, w)
    assert "could not be loaded" in sv.weather_text(w)
with mock.patch.object(sv.httpx, "get", side_effect=RuntimeError("no internet")):
    assert not sv.get_weather("Lahore")["ok"]

# 5) weather_text puranay dict shape (bina ok/high/low) par bhi chalta hai
assert sv.weather_text({"temp": 22.0, "rain": 5}) == "22 C, rain chance 5%"
assert sv.weather_text(None) == "not given"
print("WEATHER OK")
