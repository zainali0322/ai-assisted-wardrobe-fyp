// One place to switch the app between mock data and the real FastAPI backend.
// Keep USE_MOCK_API = true while the backend is being built.

export const USE_MOCK_API = true;

// Change this to your backend address when USE_MOCK_API becomes false.
// On a physical phone, "localhost" means the phone itself, so use your
// computer's LAN IP instead (for example http://192.168.1.20:8000).
// Android emulators can use http://10.0.2.2:8000.
export const API_BASE_URL = 'http://localhost:8000';
