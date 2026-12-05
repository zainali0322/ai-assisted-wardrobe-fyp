// One function per backend endpoint. Screens import from here, never call fetch directly.
// USE_MOCK_API (src/config.ts) switches between src/mocks and the real FastAPI backend.
import { Platform } from 'react-native';

import { API_BASE_URL, USE_MOCK_API } from '@/config';
import { getAccessToken } from '@/lib/supabase';
import * as mock from '@/mocks';
import type { Garment, Outfit, OutfitRequest } from '@/types';

import type { ChatReply, ChatTurn, SavedOutfit, StylistOutfit } from './types';

// FastAPI errors look like {"detail": "..."}; show just the sentence when there is one.
function serverMessage(status: number, text: string): string {
  try {
    const detail = JSON.parse(text)?.detail;
    if (typeof detail === 'string') return detail;
  } catch {
    // not JSON, fall through
  }
  return `Server error ${status} ${text.slice(0, 200)}`.trim();
}

// Free Render servers can take ~30 s to wake up, so the timeout is generous.
// Errors carry the real reason (network problem, timeout or the server's answer) so screens can show it.
async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 35000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const token = await getAccessToken();
    let res: Response;
    try {
      res = await fetch(API_BASE_URL + path, {
        ...init,
        signal: controller.signal,
        headers: { ...(init.headers ?? {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      });
    } catch (e) {
      const why = controller.signal.aborted ? `no answer within ${Math.round(timeoutMs / 1000)}s` : String(e);
      throw new Error(`Cannot reach ${API_BASE_URL} (${why})`);
    }
    if (!res.ok) {
      const body = (await res.text().catch(() => '')).slice(0, 200);
      throw new Error(res.status === 429 ? 'Too many messages, try later' : serverMessage(res.status, body));
    }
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

export type MeasurementsPayload = {
  preferred_unit: 'cm' | 'in' | 'ft_in';
  city: string;
  fit_preference: 'slim' | 'regular' | 'loose';
  height_cm: number | null;
  chest_cm: number | null;
  shoulder_cm: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
};

// photoUri comes from expo-image-picker. The server stores the photo and returns auto-detected tags.
// Uses XMLHttpRequest: on a real Android phone this uploaded reliably where fetch + FormData failed.
async function uploadMultipart<T>(path: string, photoUri: string): Promise<T> {
  const token = await getAccessToken();
  const filename = photoUri.split('/').pop() || 'photo.jpg';
  const type = filename.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

  const form = new FormData();
  if (Platform.OS === 'web') {
    const fileRes = await fetch(photoUri);
    const blob = await fileRes.blob();
    const ext = blob.type === 'image/png' ? 'png' : 'jpg';
    const webName = filename.includes('.') ? filename : `photo.${ext}`;
    form.append('file', blob, webName);
  } else {
    // Do not set Content-Type yourself: React Native adds the multipart boundary.
    form.append('file', { uri: photoUri, name: filename, type } as any);
  }

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', API_BASE_URL + path);
    xhr.timeout = 90000; // the server may wait up to 20 s for the AI
    if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as T);
        } catch {
          reject(new Error('Invalid answer from the server'));
        }
      } else {
        reject(new Error(serverMessage(xhr.status, xhr.responseText)));
      }
    };
    xhr.onerror = () => reject(new Error(`Cannot reach ${API_BASE_URL} (check the IP address and that the server is running)`));
    xhr.ontimeout = () => reject(new Error('Upload timed out'));
    xhr.send(form);
  });
}

export async function addGarment(photoUri: string): Promise<Garment> {
  if (USE_MOCK_API) return mock.addGarment(photoUri);
  return uploadMultipart<Garment>('/garments', photoUri);
}

export async function addGarmentsSmart(photoUri: string): Promise<Garment[]> {
  if (USE_MOCK_API) return mock.addGarmentsSmart(photoUri);
  const res = await uploadMultipart<{ count: number; garments: Garment[] }>('/garments/smart-upload', photoUri);
  return res.garments ?? [];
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

export async function getMeasurements(): Promise<MeasurementsPayload | null> {
  if (USE_MOCK_API) return null;
  const res = await request<{ ok: boolean; profile: MeasurementsPayload | null }>('/profile/measurements');
  return res.profile ?? null;
}

export async function saveMeasurements(body: MeasurementsPayload): Promise<MeasurementsPayload> {
  if (USE_MOCK_API) return body;
  const res = await request<{ ok: boolean; profile: MeasurementsPayload }>('/profile/measurements', {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
  return res.profile ?? body;
}
