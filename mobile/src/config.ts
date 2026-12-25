import Constants from 'expo-constants';

// One place to switch the app between mock data and the real backend.
export const USE_MOCK_API = false;
// Cut the background out on the phone before uploading (needs a development / preview / production build;
// in Expo Go it is skipped automatically and the server does it). Set to false to always let the server do it.
export const ON_DEVICE_BG = true;

// Production (APK): paste your Render HTTPS address here (no trailing slash).
  const PRODUCTION_API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://YOUR-SERVICE.onrender.com';

// Dev mode mein Expo khud laptop ka current Wi-Fi IP pakad lega (Metro address se)
const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
export const API_BASE_URL = __DEV__ && devHost ? `http://${devHost}:8000` : PRODUCTION_API_URL;

export const SUPABASE_URL = 'https://zazzlgbxkeugzxnetpyo.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_noF6hj_thoqRFZVbTcwcRQ_BabJZjn0';