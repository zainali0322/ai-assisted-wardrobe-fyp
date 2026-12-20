# Deployment guide (free, step by step, Roman Urdu)

Is guide ke baad: API Render pe 24/7 (pings ke saath), login + database Supabase pe, app Play Store ke liye tayyar.
Sirf Play Store ka $25 one-time fee lagta hai. Free tiers ki shartein kabhi bhi badal sakti hain, isliye har 3 mahine check karo.

> API ka logic aur routes mock Supabase/Gemini ke saath test hue hain, aur app ka TypeScript/lint/Android bundle bhi
> check hua hai. Asli keys ke saath pehli baar tum chalaoge, isliye step 3 ka local test skip mat karna.

## 1. Accounts
* GitHub (repo **public** rakho taake keepalive Action free chale)
* Supabase (supabase.com, GitHub se sign up)
* Google AI Studio (aistudio.google.com) se **Gemini API key**
* Render (render.com, GitHub se sign up)
* UptimeRobot aur HetrixTools (pings)
* Expo (expo.dev) account
* Baad mein: Google Play Console ($25)

## 2. Supabase
1. New project (free plan, nazdeek region). Database password save karo.
2. **SQL Editor** mein `supabase/schema.sql` ka pura code paste karke Run karo (tables, service_role ki permissions aur photo bucket ban jate hain). Naye Supabase projects mein agar `permission denied for table garments` aaye to schema.sql ke aakhri `grant` wali lines dobara chalao.
   Agar pehle purani `garments` table (device_id wali) bani hui thi to Table Editor se usay delete kar do, phir SQL chalao.
3. **Authentication > Sign In / Providers > Email**: enabled rakho. Testing ke liye **"Confirm email" off** kar do
   (warna har naye account ko email confirm karni parti hai, aur Supabase ki free built-in email service bohot limited hoti hai).
   Asli users ke liye baad mein confirm email on karo aur apna SMTP lagao.
4. **Project Settings > API Keys** (aur Project URL) se teen cheezein copy karo:
   * **Project URL** (jaise `https://xxxx.supabase.co`)
   * **Publishable key** (`sb_publishable_...`): ye app mein jayegi (public hoti hai). Agar tumhare project mein sirf purani
     **anon** key dikhe to wahi chalegi.
   * **Secret key** (`sb_secret_...`, purane projects mein `service_role`): sirf Render mein. GitHub ya app mein **kabhi nahi**.
   Agar "Create new API keys" ka button dikhe to dabao, naye keys banao. Supabase purani anon/service_role keys ko 2026 ke
   aakhir tak hatane wala hai, isliye naye keys behtar hain. Code dono tarah ki keys sambhalta hai.

## 3. API ko laptop pe test karo
```bash
cd api
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
set GEMINI_API_KEY=...          # Mac/Linux: export
set SUPABASE_URL=https://xxxx.supabase.co
set SUPABASE_SERVICE_KEY=...
uvicorn main:app --reload
```
* `http://127.0.0.1:8000/health` -> `{"ok":true,"db":true}`. `"db":false` ho to URL/key/table check karo.
* Baqi sab routes ko login token chahiye. Token lene ke liye (publishable key aur apna email/password daalo):
```bash
curl -X POST "https://xxxx.supabase.co/auth/v1/signup" -H "apikey: PUBLISHABLE_KEY" -H "Content-Type: application/json" -d "{\"email\":\"test@example.com\",\"password\":\"Test12345\"}"
```
  Jawab mein `access_token` aayega (Confirm email off ho to). `http://127.0.0.1:8000/docs` mein har route ke
  `authorization` box mein likho: `Bearer ` aur token.
* `POST /garments`: ek kapde ki photo upload karo, tags wapas aane chahiye.
* `POST /chat`: `{"message": "shaadi ke liye kya pehnu?"}`. Kam az kam top + bottom (ya dress) upload hone chahiye.

## 3b. Laptop ki API ko phone se test karna (local)
1. `api\.env` banao (`copy .env.example .env`, phir `notepad .env` mein teen keys, bina quotes aur spaces ke).
2. `pip install -r requirements.txt` (isme `python-dotenv` hai) aur chalao:
   `uvicorn main:app --host 0.0.0.0 --port 8000 --reload --env-file .env`
   (`--host 0.0.0.0` zaroori hai, warna phone laptop tak nahi pahunch sakta.)
3. `ipconfig` mein **Wi-Fi** ka IPv4 (jaise 192.168.1.84). VirtualBox wala 192.168.56.x **nahi**.
4. `mobile/src/config.ts`: `API_BASE_URL = 'http://192.168.1.84:8000'` aur `USE_MOCK_API = false`.
5. Phone ke browser mein `http://192.168.1.84:8000/health` khule. Na khule to Windows Firewall mein port 8000 allow karo
   (Admin cmd: `netsh advfirewall firewall add rule name="FastAPI 8000" dir=in action=allow protocol=TCP localport=8000`).
6. Server ke terminal mein ab har request ke liye `->` (aayi) aur `<-` (khatam, kitni der mein) likha aata hai.
   Upload par `gemini tags: ...s` aur `photo stored: ...s` bhi dikhte hain.

**Upload fail ho to** pehle laptop se test karo (app ke baghair), taake pata chale masla server mein hai ya phone-app mein:
```
curl -X POST "https://xxxx.supabase.co/auth/v1/token?grant_type=password" -H "apikey: sb_publishable_..." -H "Content-Type: application/json" -d "{\"email\":\"EMAIL\",\"password\":\"PASSWORD\"}"
curl -X POST http://127.0.0.1:8000/garments -H "Authorization: Bearer TOKEN" -F "file=@C:\path\photo.jpg;type=image/jpeg" -w "\nTIME: %{time_total}s\n"
```
* Jawab mein `category` aaye -> server theek hai, masla phone/app ke raaste mein hai (app ab asli error dikhati hai: `Upload failed: ...`).
* `Server error 500 ...` -> Supabase mein **Storage > bucket `garments`** (Public) maujood hai? schema.sql poori chali thi?
* `TIME` 20 second ke qareeb -> Gemini ka intezar (key ya quota). Tags `unknown` aate hain, category khud chun lo.

## 3c. Tags `unknown` aate hain / AI kapda pehchan nahi raha
Server ke terminal mein `[!] gemini tagging failed ...` ke saath asli wajah likhi aati hai. Seedha test karne ke liye (api folder mein, venv active):
```
python -c "from dotenv import load_dotenv; load_dotenv(); import services; print(services.llm_json('Return JSON {\"ok\": true}'))"
python -c "from dotenv import load_dotenv; load_dotenv(); import services; c = services._client(); print([m.name for m in c.models.list() if 'flash' in m.name])"
```
(Client ko variable `c` mein rakha hai, jaise `genai.Client().models...` seedha chain karna `client has been closed` error deta hai: ye bug pehle is project mein tha aur theek ho chuka hai.)
* Pehli command `{'ok': True}` de to Gemini chal raha hai. Error aaye to: `RuntimeError ... client has been closed` = purana bug (naya services.py lagao), `API key not valid` = key ghalat, `429 / RESOURCE_EXHAUSTED` = quota,
  `404 / NOT_FOUND` = model ka naam band ho gaya.
* Dusri command tumhari key ke liye maujooda flash models ki list deti hai. Koi naam chuno aur `.env` mein likho:
  `GEN_MODELS=gemini-3.5-flash-lite,gemini-3.5-flash` (naam comma se alag; server pehla chalne wala use karta hai).
  **Variable ka naam `GEN_MODELS` hai**, `GEMINI_MODEL` nahi (wo ignore hota hai). `.env` badalne ke baad uvicorn ko
  `Ctrl+C` karke dobara chalao (`--reload` sirf code files dekhta hai, `.env` nahi).
* `404 NOT_FOUND` = model band (jaise ab `gemini-2.5-*`): server use yaad rakh kar dobara nahi poochta.
  `503 UNAVAILABLE / high demand` = model maujood hai magar masroof: server agla model try karta hai aur poori list ek baar dobara.
  Phir bhi sab fail ho to tags `unknown` aate hain aur category tum khud chun lete ho.
* Photo mein kapda na ho (jaise kutta, kursi) to server `422: This does not look like a piece of clothing` deta hai aur photo save nahi hoti.

## 3d. Mausam (weather) theek se na aaye
* App ke **Ask** aur **Outfits** tabs mein ek hi **City** box hai (yaad rakha jata hai, shuru mein Lahore). Shehar ka naam seedha likho (jaise `Lahore`).
* Mausam Open-Meteo se aata hai. Server ke terminal mein `[!] weather failed for 'xyz' ...` likha aaye to wajah wahin hai
  (shehar nahi mila, internet, ya tarikh 16 din se zyada door). Tab jawab mein saaf likha hota hai
  "Weather could not be loaded (assumed 25 C)", pehle ki tarah chup chap nakli 25 C nahi.
* Chat ab **aaj ka** mausam us shehar ke apne waqt ke hisab se leta hai (pehle UTC tarikh se leta tha, raat ko ghalat din ka mausam aata tha).
  Temperature ab din ka `(high + low) / 2` hai, sirf high nahi, aur jawab mein high/low/baarish likhi aati hai.

## 4. Render pe deploy
Aasan tareeqa: Render > **New > Blueprint** > apna repo chuno. Ye `render.yaml` parh leta hai.
Ya manual: New > Web Service, Root Directory `api`, Build `pip install -r requirements.txt`,
Start `uvicorn main:app --host 0.0.0.0 --port $PORT`, Instance type **Free**.

Environment variables: `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`
(optional: `GEN_MODEL`, `EMBED_MODEL` agar Gemini model ka naam badalna ho).
Deploy ke baad URL milega (jaise `https://smart-wardrobe-api.onrender.com`). `/health` kholo.
Sirf **ek** free web service rakho (750 ghante/mahina ek service ke liye kaafi hain).
Agar build Python version ki wajah se fail ho to Render mein `PYTHON_VERSION` environment variable set karo.

## 5. Pings (laptop/mobile band ho tab bhi)
Ye sab unke apne cloud servers se chalte hain. Render 15 minute idle par sleep karta hai, isliye har 5 minute ping.
1. **UptimeRobot**: HTTP(s) monitor, URL `.../health`, 5 min, email alert.
2. **HetrixTools**: same URL, 1 min. Kabhi kabhi login karo.
3. **GitHub Actions**: repo Settings > Secrets and variables > Actions > New secret `API_URL` = tumhara Render URL.
   `.github/workflows/keepalive.yml` pehle se maujood hai.
4. Test: laptop band, 1 ghante baad phone se `/health` kholo. Foran jawab aaye to theek hai.
`/health` Supabase ko bhi touch karta hai, isse uska 7-din wala pause nahi hota.

## 6. App ko asli backend se jodo
`mobile/src/config.ts` mein 4 cheezein badlo:
```ts
export const USE_MOCK_API = false;
export const API_BASE_URL = 'https://TUMHARA-URL.onrender.com';
export const SUPABASE_URL = 'https://xxxx.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_... (ya anon key)';
```
Phir `npx expo start` aur phone ke Expo Go se test karo (pehli request pe Render ko jagne mein ~30 sec lag sakte hain):
1. Create account -> Sign in.
2. Add: kam az kam ek top, ek bottom aur ek shoes ki photo. Tags check karke Save.
3. Ask: "Wedding ke liye kya pehnu?" -> outfits -> Save outfit.
4. Outfits tab: event + city chuno -> Suggest. Saved tab mein purane saved outfits.
5. Profile: Sign out, aur (test ke baad) Delete my account.

## 7. Android build (EAS, free)
```bash
npm install -g eas-cli
eas login
cd mobile
eas build:configure
eas build -p android --profile preview      # APK, dost ke phone pe test
eas build -p android --profile production   # AAB, Play Store ke liye
```
Free plan: 15 Android builds/mahina, low-priority queue (intezar lag sakta hai). Pehle Expo Go pe sab test karo.
Keystore/credentials ka backup rakho. Pehli AAB Play Console mein **manually** upload karo.
`mobile/app.json` ka `android.package` (`com.mao.smartwardrobe`) badalna ho to pehli upload se pehle badlo.

## 8. Play Store
1. Play Console account ($25, ID verification, team ke ek member ke naam pe).
2. Naye personal account ko **closed test: 12 testers x 14 din lagatar**, phir production ke liye apply. Lagbhag 3 hafte.
3. Privacy policy: `docs/privacy-policy.md` ko GitHub Pages pe host karo (Repo Settings > Pages > `/docs` folder),
   aur email/team ke naam khali jagah bharo. Data safety form mein email, photos aur outfit requests declare karo.
4. App mein account banta hai, isliye Play Console ke account deletion section mein batao: Profile > Delete my account
   (aur privacy policy ka link). Exact requirement Play Console mein dekh lo.
5. Testing ke sawalon ke jawab asli aur tafseeli do.

## 9. Mahana check (5 minute)
Uptime dashboards, Render hours, Gemini quota, Supabase paused to nahi aur DB/Storage size, Supabase data export, free-tier pages.

## 9b. Kapde ki photo: kya hota hai aur kya nahi
* **Demo mode (`USE_MOCK_API = true`) mein AI hota hi nahi**: tags nakli hain aur category khud chunni parti hai. Asli AI ke liye
  server deploy karo aur `USE_MOCK_API = false` karo (step 6).
* **Asli mode mein** server photo seedhi aur chhoti karta hai, Gemini category/colour batata hai aur kapde ki **jagah (box)** bhi,
  aur server photo ko usi hisse tak **crop** kar deta hai. Ye box kabhi ghalat bhi ho sakta hai (maine asli photos par test nahi kiya),
  tab photo jaisi hai waisi save hoti hai.
* **Background removal server par nahi hota**: `rembg` ko ~540 MB RAM chahiye (maine 512px photo par naapa), free server sirf 512 MB deta hai.
  Saaf cut-out chahiye to apne laptop par `python ml/remove_bg.py photos_in photos_out` chalao, phir PNGs app mein Gallery se add karo.
  (64-bit Python chahiye: `python -c "import struct;print(struct.calcsize('P')*8)"` mein 64 aana chahiye.)
* Photo ko achhi roshni mein, saade background par, ek hi kapda frame mein rakho: tags aur crop dono behtar aate hain.

## 10. Agar kuch na chale
| Masla | Hal |
| --- | --- |
| App mein "Could not load your wardrobe" | Render sleep se jaag raha hai (30 sec), pull down karo. `USE_MOCK_API`, `API_BASE_URL` check karo. |
| 401 Invalid or expired token | Dobara sign in karo. Render mein `SUPABASE_URL` aur `SUPABASE_SERVICE_KEY` sahi hain? |
| `/health` mein `"db": false` | Supabase URL/key ghalat, ya `schema.sql` run nahi hui, ya project paused hai. |
| Tags `unknown` aate hain | Gemini key/quota. App mein category khud chuno, kaam chalta rahega. |
| Chat mein "rules ke mutabiq outfits" | Gemini abhi jawab nahi de saka, fallback chal raha hai. |
| Outfit nahi banta | Top + bottom (ya dress) lazmi hai; laundry wale kapde shamil nahi hote. |
