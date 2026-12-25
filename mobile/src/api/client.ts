// One function per backend endpoint. Screens import from here, never call fetch directly.
// USE_MOCK_API (src/config.ts) switches between src/mocks and the real FastAPI backend.
import { API_BASE_URL, USE_MOCK_API } from '@/config';
import { cutOutBackground } from '@/lib/removeBg';
import { getAccessToken } from '@/lib/supabase';
import * as mock from '@/mocks';
import type { Garment, Outfit, OutfitRequest } from '@/types';

import type { ChatReply, ChatTurn, SavedOutfit, StylistOutfit } from './types';

function serverMessage(status: number, text: string): string {
  try {
    const detail = JSON.parse(text)?.detail;
    if (typeof detail === 'string') return detail;
  } catch {
    // not JSON, fall through
  }
  return `Server error ${status} ${text.slice(0, 200)}`.trim();
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 90000) /* Render free takes ~1 min to wake */: Promise<T> {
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

export type PantType = 'slim' | 'regular' | 'loose' | 'straight' | 'cargo';

export type MeasurementsPayload = {
  preferred_unit: 'cm' | 'in' | 'ft_in';
  city: string;
  fit_preference: 'slim' | 'regular' | 'loose';
  height_cm: number | null;
  chest_cm: number | null;
  shoulder_cm: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  shirt_size?: string | null;
  collar_size?: string | null;
  pant_waist?: string | null;
  pant_type?: PantType | null;
};

async function uploadMultipart<T>(path: string, photoUri: string): Promise<T> {
  const token = await getAccessToken();
  const filename = photoUri.split('/').pop() || 'photo.jpg';
  const type = filename.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

  const form = new FormData();
  form.append('file', { uri: photoUri, name: filename, type } as any);

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', API_BASE_URL + path);
    xhr.timeout = 120000; // detection + watch/haar second look + background removal can take a while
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
  return uploadMultipart<Garment>('/garments', await cutOutBackground(photoUri));
}

export async function addGarmentsSmart(photoUri: string): Promise<Garment[]> {
  if (USE_MOCK_API) return mock.addGarmentsSmart(photoUri);
  const res = await uploadMultipart<{ count: number; garments: Garment[] }>('/garments/smart-upload', await cutOutBackground(photoUri));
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

export async function markWorn(itemIds: string[]): Promise<{ ok: boolean; count: number }> {
  if (USE_MOCK_API) return { ok: true, count: itemIds.length };
  return request<{ ok: boolean; count: number }>('/garments/mark-worn', post({ itemIds }));
}

export function getOutfits(req: OutfitRequest): Promise<Outfit[]> {
  if (USE_MOCK_API) return mock.getOutfits(req);
  return request<Outfit[]>('/outfits', post(req));
}

export function askStylist(
  message: string,
  history: ChatTurn[],
  city?: string,
  honest = false,
  lang: 'mixed' | 'en' = 'mixed',
): Promise<ChatReply> {
  if (USE_MOCK_API) return mock.askStylist(message);
  return request<ChatReply>(
    '/chat',
    post({ message, history: history.slice(-6), city: city || null, honest, lang }),
    60000,
  );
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

export async function deleteAccount(): Promise<void> {
  if (USE_MOCK_API) return mock.deleteAccount();
  await request('/me', { method: 'DELETE' });
}

export async function getMeasurements(): Promise<MeasurementsPayload | null> {
  if (USE_MOCK_API) return null;
  const res = await request<{ ok: boolean; profile: MeasurementsPayload | null }>(
    '/profile/measurements'
  );
  return res.profile ?? null;
}

export async function saveMeasurements(body: MeasurementsPayload): Promise<MeasurementsPayload> {
  if (USE_MOCK_API) return body;
  const res = await request<{ ok: boolean; profile: MeasurementsPayload }>(
    '/profile/measurements',
    {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify(body),
    }
  );
  return res.profile ?? body;
}

export type EstimatedMeasurements = {
  height_cm: number | null;
  shoulder_cm: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  shirt_size: string | null;
  note?: string;
};

export async function validateVtonPerson(imageBase64: string): Promise<{ ok: boolean; reason?: string }> {
  if (USE_MOCK_API) return { ok: true };
  return request<{ ok: boolean; reason?: string }>('/try-on/validate-person', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ image_base64: imageBase64 }),
  });
}

export async function estimateMeasurements(imageBase64: string): Promise<EstimatedMeasurements> {
  if (USE_MOCK_API) {
    return { height_cm: 175, shoulder_cm: 44, chest_cm: 98, waist_cm: 82, hip_cm: 96, shirt_size: 'M', note: 'Mock estimate' };
  }
  const res = await request<{ ok: boolean; measurements: EstimatedMeasurements }>(
    '/profile/estimate-measurements',
    {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ image_base64: imageBase64 }),
    }
  );
  return res.measurements;
}

export type PlannerEntry = { date_str: string; garment_ids: string[] };
export type StyleStats = { total: number; worn: number; never_worn: number; by_category: Record<string, number> };

const mockPlans = new Map<string, string[]>();

export async function listPlanner(): Promise<PlannerEntry[]> {
  if (USE_MOCK_API) return [...mockPlans].map(([date_str, garment_ids]) => ({ date_str, garment_ids }));
  return (await request<{ entries: PlannerEntry[] }>('/planner')).entries;
}

export async function savePlannerDay(date_str: string, garment_ids: string[]): Promise<void> {
  if (USE_MOCK_API) {
    mockPlans.set(date_str, garment_ids);
    return;
  }
  await request('/planner', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ date_str, garment_ids }) });
}

export async function getStyleStats(): Promise<StyleStats> {
  if (USE_MOCK_API) return { total: 0, worn: 0, never_worn: 0, by_category: {} };
  return request<StyleStats>('/stats/style');
}
