// Lists used by the forms and filters. Keep CATEGORIES in sync with SLOTS in api/outfits.py,
// otherwise the server cannot tell which slot (top, bottom, shoes...) a category belongs to.

export const CATEGORIES = [
  'shirt', 't-shirt', 'polo', 'kurta', 'kameez', 'blouse', 'sweater', 'hoodie',
  'jacket', 'coat', 'blazer', 'cardigan',
  'jeans', 'trousers', 'pants', 'chinos', 'joggers', 'cargo pants', 'leggings', 'shalwar', 'skirt', 'shorts',
  'dress', 'suit',
  'shoes', 'sneakers', 'sandals', 'heels', 'boots',
  'haar', 'watch', 'necklace', 'bracelet', 'ring',
];

export const PATTERNS = ['solid', 'striped', 'checked', 'printed', 'other'];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const FORMALITY_LABELS = ['Very casual', 'Casual', 'Smart casual', 'Formal', 'Very formal'];
export const EVENTS = ['Wedding', 'Interview', 'Office', 'University', 'Party', 'Eid', 'Casual'];

export const TOP_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const BOTTOM_SIZES = ['28', '30', '32', '34', '36', '38'];
export const SHOE_SIZES = ['6', '7', '8', '9', '10', '11', '12'];
export const ACCESSORY_SIZES = ['Free Size'];

export const GROUPS = [
  { key: 'all', label: 'All' },
  { key: 'tops', label: 'Tops' },
  { key: 'bottoms', label: 'Bottoms' },
  { key: 'full', label: 'Dresses' },
  { key: 'shoes', label: 'Shoes' },
  { key: 'outer', label: 'Outerwear' },
  { key: 'accessories', label: 'Accessories' },
] as const;

const GROUP_WORDS: Record<string, string[]> = {
  tops: ['shirt', 't-shirt', 'tshirt', 'kurta', 'kameez', 'blouse', 'sweater', 'hoodie', 'top', 'polo', 'tunic'],
  bottoms: ['jeans', 'trousers', 'pants', 'shalwar', 'skirt', 'shorts', 'chino', 'jogger', 'cargo', 'legging', 'palazzo'],
  full: ['dress', 'suit', 'abaya', 'gown', 'saree', 'lehnga', 'sherwani'],
  shoes: ['shoe', 'sneaker', 'sandal', 'heel', 'boot', 'loafer'],
  outer: ['jacket', 'coat', 'blazer', 'cardigan'],
  accessories: ['haar', 'watch', 'necklace', 'jewelry', 'bracelet', 'ring'],
};

export function groupOf(category: string): string {
  const c = category.toLowerCase();
  for (const [key, words] of Object.entries(GROUP_WORDS)) {
    if (words.some((w) => c.includes(w))) return key;
  }
  return 'other';
}

export function sizeOptionsFor(category: string): string[] {
  const grp = groupOf(category);
  if (grp === 'accessories') return ACCESSORY_SIZES;
  if (grp === 'bottoms') return BOTTOM_SIZES;
  if (grp === 'shoes') return SHOE_SIZES;
  if (grp === 'tops' || grp === 'outer' || grp === 'full') return TOP_SIZES;
  return TOP_SIZES;
}
