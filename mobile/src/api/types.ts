// Extra shapes for the stylist chat and saved outfits. The core shapes live in src/types/index.ts.
import type { Garment, Outfit } from '@/types';

// An outfit from the chat/stylist can carry a label ("Best Recommended Outfit") and a tip.
export type StylistOutfit = Outfit & { label?: string; title?: string; tip?: string };

export type ShoppingLink = {
  item: string;
  store: string;
  reason?: string;
  url: string;
};

export type ChatTurn = { role: 'user' | 'assistant'; text: string };
export type ChatReply = {
  reply: string;
  outfits: StylistOutfit[];
  items?: Garment[];
  shoppingLinks?: ShoppingLink[];
};

export type SavedOutfit = {
  id: string;
  name: string;
  occasion: string;
  why: string;
  confidence: number;
  createdAt: string;
  items: Garment[];
};