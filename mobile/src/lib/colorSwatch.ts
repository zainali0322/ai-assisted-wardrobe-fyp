// Maps plain-language colour tags (e.g. "light blue", "olive") to subtle visual swatch dots.

const COLOR_MAP: Record<string, string> = {
  black: '#1A1A1A',
  charcoal: '#363636',
  white: '#FAFAFA',
  ivory: '#F5F2E8',
  cream: '#F3ECD8',
  beige: '#DDD2BC',
  khaki: '#C3B091',
  tan: '#C8A27A',
  brown: '#6F4E37',
  camel: '#B88B58',
  grey: '#8E8E93',
  gray: '#8E8E93',
  silver: '#C0C0C4',
  navy: '#1D2D44',
  'dark blue': '#1F3A5F',
  blue: '#3569B3',
  'light blue': '#89B4E8',
  denim: '#4A6FA5',
  teal: '#2A7B7B',
  green: '#2E6F40',
  olive: '#6B7B3A',
  sage: '#9CAF88',
  mint: '#98D8B8',
  lime: '#A9D63E',
  yellow: '#E6C229',
  mustard: '#D4A017',
  orange: '#DF6D2D',
  rust: '#A44225',
  red: '#C62828',
  maroon: '#6D1D29',
  burgundy: '#6E2232',
  pink: '#E289A7',
  blush: '#EBC2C9',
  purple: '#734B9C',
  lavender: '#B8A4D6',
  gold: '#CFA949',
};

export function colorToHex(name?: string): string | null {
  if (!name) return null;
  const clean = name.trim().toLowerCase();
  if (COLOR_MAP[clean]) return COLOR_MAP[clean];
  for (const [key, hex] of Object.entries(COLOR_MAP)) {
    if (clean.includes(key)) return hex;
  }
  return null;
}
