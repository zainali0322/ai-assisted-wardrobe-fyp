// Shared data shapes. These mirror the backend contract exactly so the mock
// data and the real API can be swapped without changing any screen.

export type Garment = {
  id: string;
  imageUrl: string; // background-removed photo
  category: string; // "shirt", "jeans", "sneakers"...
  colors: string[];
  pattern: string; // "solid" | "striped" | "checked" | "printed" | "other"
  formality: number; // 1 (very casual) to 5 (very formal)
  seasons: string[]; // "spring" | "summer" | "autumn" | "winter"
  isAvailable: boolean; // false when in laundry
  userVerified: boolean; // true after the user confirmed the tags
};

export type Outfit = {
  id: string;
  items: Garment[];
  occasionFit: string;
  weatherFit: string;
  why: string;
  confidence: number; // 0 to 1
};

export type OutfitRequest = {
  eventType: string;
  dateTime: string; // ISO string
  city: string;
  mood?: string[];
};
