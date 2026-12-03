// One place to switch the app between mock data and the real backend.
// Keep USE_MOCK_API = true while you build screens: no login and no server are needed.
// Set it to false to use the real API (Render) and real login (Supabase).

export const USE_MOCK_API = false;

// After deploying the API on Render, paste its HTTPS address here (no trailing slash).
// Release builds on Android block plain http://, so use the https Render URL.
// Local testing: on a physical phone use your computer's LAN IP (http://192.168.1.20:8000);
// Android emulator can use http://10.0.2.2:8000.
export const API_BASE_URL ='http://192.168.100.174:8000';

// Supabase > Project Settings > API Keys. Use the PUBLISHABLE key (sb_publishable_...) here, or the older
// "anon" key if that is all your project shows. Both are meant to be inside the app.
// NEVER put the SECRET key (sb_secret_...) or the service_role key here.
export const SUPABASE_URL = 'https://zazzlgbxkeugzxnetpyo.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_noF6hj_thoqRFZVbTcwcRQ_BabJZjn0';
