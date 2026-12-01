// One function per backend endpoint. Screens import from here, never call fetch directly.
// USE_MOCK_API (src/config.ts) switches between src/mocks and the real FastAPI backend.
import { API_BASE_URL, USE_MOCK_API } from '@/config';
import { getAccessToken } from '@/lib/supabase';
import * as mock from '@/mocks';
import type { Garment, Outfit, OutfitRequest } from '@/types';

import type { ChatReply, ChatTurn, SavedOutfit, StylistOutfit } from './types';

// Free Render servers can take ~30 s to wake up, so the timeout is generous.
async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 35000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const token = await getAccessToken();
    const res = await fetch(API_BASE_URL + path, {
      ...init,
      signal: controller.signal,
      headers: { ...(init.headers ?? {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    });
    if (!res.ok) throw new Error(res.status === 429 ? 'Too many messages, try later' : 'Server error ' + res.status);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const post = (body: unknown) => ({ method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) });

export function getGarments(): Promise<Garment[]> {
  return USE_MOCK_API ? mock.getGarments() : request<Garment[]>('/garments');
}

// photoUri comes from expo-image-picker. The server stores the photo and returns auto-detected tags.
export function addGarment(photoUri: string): Promise<Garment> {
  if (USE_MOCK_API) return mock.addGarment(photoUri);
  const form = new FormData();
  // Do not set Content-Type yourself: React Native adds the multipart boundary.
  form.append('file', { uri: photoUri, name: 'photo.jpg', type: 'image/jpeg' } as any);
  return request<Garment>('/garments', { method: 'POST', body: form }, 60000);
}

export function updateGarment(id: string, patch: Partial<Garment>): Promise<Garment> {
  if (USE_MOCK_API) return mock.updateGarment(id, patch);
  return request<Garment>('/garments/' + id, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) });
}

export async function deleteGarment(id: string): Promise<void> {
  if (USE_MOCK_API) return mock.deleteGarment(id);
  await request('/garments/' + id, { method: 'DELETE' });
}

// Form-based suggestions (event + date + city), rule-based on the server.
export function getOutfits(req: OutfitRequest): Promise<Outfit[]> {
  if (USE_MOCK_API) return mock.getOutfits(req);
  return request<Outfit[]>('/outfits', post(req));
}

// "Ask Your Wardrobe": free-text question -> reply + up to 3 outfits from the user's own clothes.
export function askStylist(message: string, history: ChatTurn[], city?: string): Promise<ChatReply> {
  if (USE_MOCK_API) return mock.askStylist(message);
  return request<ChatReply>('/chat', post({ message, history: history.slice(-6), city: city || null }), 60000);
}

export function getSaved(): Promise<SavedOutfit[]> {
  return USE_MOCK_API ? mock.getSaved() : request<SavedOutfit[]>('/saved');
}

export async function saveOutfit(o: StylistOutfit, name: string): Promise<void> {
  if (USE_MOCK_API) return mock.saveOutfit(o, name);
  await request('/saved', post({
    name,
    occasion: o.occasionFit,
    itemIds: o.items.map((g) => g.id),
    why: o.why,
    confidence: o.confidence,
  }));
}

export async function deleteSaved(id: string): Promise<void> {
  if (USE_MOCK_API) return mock.deleteSaved(id);
  await request('/saved/' + id, { method: 'DELETE' });
}

// Profile > "Delete my account": removes all photos, clothes, saved outfits and the login.
export async function deleteAccount(): Promise<void> {
  if (USE_MOCK_API) return mock.deleteAccount();
  await request('/me', { method: 'DELETE' });
}
