export type Garment = {
  id: string;
  imageUrl: string;
  category: string;
  colors: string[];
  pattern: string;
  formality: number;
  seasons: string[];
  size?: string | null;
  isAvailable: boolean;
  userVerified: boolean;
  last_worn_at?: string | null;
  daysSinceWorn?: number;
};

export type Outfit = {
  id: string;
  items: Garment[];
  occasionFit: string;
  weatherFit: string;
  why: string;
  confidence: number;
};

export type OutfitRequest = {
  eventType: string;
  dateTime: string;
  city: string;
  mood?: string[];
};