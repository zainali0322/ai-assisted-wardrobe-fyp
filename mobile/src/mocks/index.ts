// Mock data so the app always runs, even with no backend. Mirrors the real API shapes (src/types).
import type { SavedOutfit, StylistOutfit, ChatReply } from '@/api/types';
import type { Garment, Outfit, OutfitRequest } from '@/types';

const img = (seed: string) => `https://picsum.photos/seed/${seed}/400/500`;

const base: Garment[] = [
  { id: 'm1', imageUrl: img('shirt1'), category: 'shirt', colors: ['light blue'], pattern: 'solid',
    formality: 3, seasons: ['spring', 'summer', 'autumn', 'winter'], isAvailable: true, userVerified: true },
  { id: 'm2', imageUrl: img('tshirt1'), category: 't-shirt', colors: ['black'], pattern: 'solid',
    formality: 1, seasons: ['summer'], isAvailable: true, userVerified: true },
  { id: 'm3', imageUrl: img('jeans1'), category: 'jeans', colors: ['dark blue'], pattern: 'solid',
    formality: 2, seasons: ['spring', 'summer', 'autumn', 'winter'], isAvailable: true, userVerified: true },
  { id: 'm4', imageUrl: img('shoes1'), category: 'sneakers', colors: ['white'], pattern: 'solid',
    formality: 1, seasons: ['spring', 'summer', 'autumn', 'winter'], isAvailable: true, userVerified: true },
  { id: 'm5', imageUrl: img('jacket1'), category: 'jacket', colors: ['black'], pattern: 'solid',
    formality: 3, seasons: ['autumn', 'winter'], isAvailable: false, userVerified: true },
  { id: 'm6', imageUrl: img('kurta1'), category: 'kurta', colors: ['white'], pattern: 'solid',
    formality: 4, seasons: ['spring', 'summer'], isAvailable: true, userVerified: false },
];

let items: Garment[] = [...base];
const delay = (ms = 400) => new Promise<void>((r) => setTimeout(r, ms));

export async function getGarments(): Promise<Garment[]> {
  await delay();
  return [...items];
}

// Demo mode has no AI: it just cycles through a few fake guesses so you can try the review screen.
const GUESSES = [
  { category: 'shirt', colors: ['blue'], formality: 3 },
  { category: 'jeans', colors: ['dark blue'], formality: 2 },
  { category: 'sneakers', colors: ['white'], formality: 1 },
  { category: 'jacket', colors: ['black'], formality: 3 },
];
let guessIndex = 0;

export async function addGarment(photoUri: string): Promise<Garment> {
  await delay(900);
  const guess = GUESSES[guessIndex++ % GUESSES.length];
  const g: Garment = {
    id: 'm' + Date.now(), imageUrl: photoUri, pattern: 'solid', seasons: [], isAvailable: true,
    userVerified: false, ...guess,
  };
  items = [g, ...items];
  return g;
}

export async function addGarmentsSmart(photoUri: string): Promise<Garment[]> {
  return [await addGarment(photoUri)];
}

export async function updateGarment(id: string, patch: Partial<Garment>): Promise<Garment> {
  await delay(250);
  items = items.map((g) => (g.id === id ? { ...g, ...patch } : g));
  const updated = items.find((g) => g.id === id);
  if (!updated) throw new Error('not found');
  return updated;
}

export async function deleteGarment(id: string): Promise<void> {
  await delay(250);
  items = items.filter((g) => g.id !== id);
}

export async function deleteAccount(): Promise<void> {
  await delay(250);
  items = [];
  saved = [];
}

let saved: SavedOutfit[] = [];

export async function getSaved(): Promise<SavedOutfit[]> {
  await delay(250);
  return [...saved];
}

export async function saveOutfit(o: StylistOutfit, name: string): Promise<void> {
  await delay(250);
  saved = [{ id: 's' + Date.now(), name, occasion: o.occasionFit, why: o.why, confidence: o.confidence,
    createdAt: new Date().toISOString(), items: o.items }, ...saved];
}

export async function deleteSaved(id: string): Promise<void> {
  await delay(250);
  saved = saved.filter((s) => s.id !== id);
}

export async function askStylist(message: string): Promise<ChatReply> {
  await delay(900);
  const outfits = await getOutfits({ eventType: message, dateTime: new Date().toISOString(), city: 'Lahore' });
  const styled: StylistOutfit[] = outfits.map((o) => ({ ...o, label: 'Best Recommended Outfit', title: 'Mock outfit' }));
  return {
    reply: styled.length
      ? 'Mock reply: ye raha aap ke wardrobe se ek outfit.'
      : 'Mock reply: poora outfit nahi ban saka, top, bottom aur shoes add karo.',
    outfits: styled,
  };
}

export async function getOutfits(req: OutfitRequest): Promise<Outfit[]> {
  await delay(700);
  const ok = items.filter((g) => g.isAvailable);
  const top = ok.find((g) => /shirt|kurta/.test(g.category));
  const bottom = ok.find((g) => /jeans|trousers/.test(g.category));
  const shoes = ok.find((g) => /shoe|sneaker/.test(g.category));
  const chosen = [top, bottom, shoes].filter((g): g is Garment => Boolean(g));
  if (chosen.length < 3) return [];
  return [{
    id: 'o1', items: chosen, occasionFit: `Good fit for ${req.eventType}`,
    weatherFit: 'Mild weather (mock)', why: 'Mock suggestion: clean, balanced colours.', confidence: 0.8,
  }];
}
