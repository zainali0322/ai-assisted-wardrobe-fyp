import Constants from 'expo-constants';

// One place to switch the app between mock data and the real backend.
export const USE_MOCK_API = false;

// Production (APK): paste your Render HTTPS address here (no trailing slash).
const PRODUCTION_API_URL = 'https://YOUR-SERVICE.onrender.com';

// Dev mode mein Expo khud laptop ka current Wi-Fi IP pakad lega (Metro address se)
const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
export const API_BASE_URL = __DEV__ && devHost ? `http://${devHost}:8000` : PRODUCTION_API_URL;

export const SUPABASE_URL = 'https://zazzlgbxkeugzxnetpyo.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_noF6hj_thoqRFZVbTcwcRQ_BabJZjn0';