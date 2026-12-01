# Smart Wardrobe Assistant (FYP)

A mobile app where you photograph your clothes and ask a stylist what to wear. It builds outfits **only from
the clothes you own**, looks at the weather, leaves out what is in the laundry, and explains why an outfit works.

## Features

* **Accounts:** sign up / sign in (Supabase Auth). Every user sees only their own wardrobe.
* **Add clothes:** take a photo. The server straightens and shrinks it, Gemini suggests type / colour / pattern /
  formality / season and finds where the garment is, and the photo is **cropped to the garment**. You confirm or edit the tags.
  (Demo mode has no AI: its tags are fake.)
* **Ask Your Wardrobe:** chat in English or Roman Urdu ("shaadi ke liye kya pehnu?"). A RAG pipeline retrieves the
  user's own clothes, Gemini composes up to 3 outfits (best, alternative, simple), and the server throws away any
  item the AI invents or any incomplete outfit. If the AI is unavailable, rule-based suggestions are used.
* **Outfits tab:** pick event, date and city for weather-aware suggestions, and keep favourites in **Saved**.
* **Privacy:** delete one item, or delete the whole account (photos, outfits and login) from Profile.

## How it works

```
Expo app (mobile/)  --HTTPS + login token-->  FastAPI (api/, Render free)  -->  Supabase (database + photos)
                                                     |--> Gemini API  (garment tags, chat, embeddings)
                                                     |--> Open-Meteo  (weather)
```

* **RAG (api/rag.py):** retrieve = embed the question, rank the user's clothes per slot (top / bottom / shoes...);
  generate = Gemini writes outfits from that short list; validate = server removes invented or incomplete outfits.
* **Rules (api/outfits.py):** formality for the event, season vs. temperature, colour balance, rain, laundry.
* Clothing embeddings are created on first use and stored in Supabase, so they survive server restarts.

## Background removal (honest status)

There is **no automatic background removal on the free server**. The `rembg` model needs about 540 MB of RAM
(measured on a 512 px photo), more than the free 512 MB server offers. What the app does instead is a light crop to
the garment (`api/imaging.py`). For clean cut-outs of a demo wardrobe, run `ml/remove_bg.py` on your own laptop and add the PNGs
through the app. Real automatic removal for every user would need a paid server or a paid API.

## Repo layout

| Folder | What it is |
| --- | --- |
| `mobile/` | Expo SDK 58 app (TypeScript, expo-router). Runs on mock data by default (`USE_MOCK_API = true`). |
| `api/` | FastAPI backend and offline tests |
| `supabase/schema.sql` | Tables, security rules and the photo bucket (run once in Supabase) |
| `render.yaml` | Render blueprint (free web service) |
| `.github/workflows/keepalive.yml` | Pings the API so the free server does not sleep |
| `docs/` | Design research, implementation plan, **DEPLOYMENT.md**, privacy policy |
| `ml/` | Offline experiments (future work); heavy packages live in `ml/requirements-ml.txt` |

## Run the mobile app (mock data, no login, no server)

```bash
cd mobile
npm install
npx expo start
```

Open with Expo Go (phone) or press `w` for web.

## Run the API locally

```bash
cd api
python -m venv venv
venv\Scripts\activate          # Mac/Linux: source venv/bin/activate
pip install -r requirements.txt
# set GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY (see api/.env.example)
uvicorn main:app --reload      # http://127.0.0.1:8000/docs
python test_outfits.py && python test_routes.py && python test_rag.py   # offline tests, no keys needed
```

## Deploy (free) and publish

Step-by-step (Roman Urdu): [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
Privacy policy for the Play Store: [docs/privacy-policy.md](docs/privacy-policy.md).

## Acknowledgements

The "Ask Your Wardrobe" chat idea, the saved-outfits feature and the account flow are adapted from the
Smart Wardrobe project by **Anees** (Ollama + Chroma version). Here the AI calls were moved to the Gemini API
and the vector search to Supabase so the whole app can run on free hosting.

## Team

Add your names, roll numbers and supervisor here.
