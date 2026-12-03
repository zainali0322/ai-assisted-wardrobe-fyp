// Lists used by the forms and filters. Keep CATEGORIES in sync with SLOTS in api/outfits.py,
// otherwise the server cannot tell which slot (top, bottom, shoes...) a category belongs to.

export const CATEGORIES = [
  'shirt', 't-shirt', 'polo', 'kurta', 'kameez', 'blouse', 'sweater', 'hoodie',
  'jacket', 'coat', 'blazer', 'cardigan',
  'jeans', 'trousers', 'pants', 'chinos', 'joggers', 'cargo pants', 'leggings', 'shalwar', 'skirt', 'shorts',
  'dress', 'suit',
  'shoes', 'sneakers', 'sandals', 'heels', 'boots',
];

export const PATTERNS = ['solid', 'striped', 'checked', 'printed', 'other'];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const FORMALITY_LABELS = ['Very casual', 'Casual', 'Smart casual', 'Formal', 'Very formal'];
export const EVENTS = ['Wedding', 'Interview', 'Office', 'University', 'Party', 'Eid', 'Casual'];

export const GROUPS = [
  { key: 'all', label: 'All' },
  { key: 'tops', label: 'Tops' },
  { key: 'bottoms', label: 'Bottoms' },
  { key: 'full', label: 'Dresses' },
  { key: 'shoes', label: 'Shoes' },
  { key: 'outer', label: 'Outerwear' },
] as const;

const GROUP_WORDS: Record<string, string[]> = {
  tops: ['shirt', 't-shirt', 'tshirt', 'kurta', 'kameez', 'blouse', 'sweater', 'hoodie', 'top', 'polo', 'tunic'],
  bottoms: ['jeans', 'trousers', 'pants', 'shalwar', 'skirt', 'shorts', 'chino', 'jogger', 'cargo', 'legging', 'palazzo'],
  full: ['dress', 'suit', 'abaya', 'gown', 'saree', 'lehnga', 'sherwani'],
  shoes: ['shoe', 'sneaker', 'sandal', 'heel', 'boot', 'loafer'],
  outer: ['jacket', 'coat', 'blazer', 'cardigan'],
};

export function groupOf(category: string): string {
  const c = category.toLowerCase();
  for (const [key, words] of Object.entries(GROUP_WORDS)) {
    if (words.some((w) => c.includes(w))) return key;
  }
  return 'other';
}
