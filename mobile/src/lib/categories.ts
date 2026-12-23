// Lists used by the forms and filters. Keep CATEGORIES in sync with SLOTS in api/outfits.py,
// otherwise the server cannot tell which slot (top, bottom, shoes...) a category belongs to.

export const CATEGORIES = [
  'shirt', 't-shirt', 'polo', 'kurta', 'kameez', 'blouse', 'sweater', 'hoodie',
  'jacket', 'coat', 'blazer', 'cardigan',
  'jeans', 'trousers', 'pants', 'chinos', 'joggers', 'cargo pants', 'leggings', 'shalwar', 'skirt', 'shorts',
  'dress', 'suit', 'abaya', 'burqa', 'jilbab',
  'shoes', 'sneakers', 'sandals', 'heels', 'boots',
  'hijab', 'niqab', 'dupatta', 'chador',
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
  full: ['dress', 'suit', 'abaya', 'burqa', 'jilbab', 'gown', 'saree', 'lehnga', 'sherwani'],
  shoes: ['shoe', 'sneaker', 'sandal', 'heel', 'boot', 'loafer'],
  outer: ['jacket', 'coat', 'blazer', 'cardigan'],
  accessories: ['hijab', 'niqab', 'dupatta', 'chador', 'haar', 'watch', 'necklace', 'jewelry', 'bracelet', 'ring'],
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

export type CategoryMciIcon =
  | 'tshirt-crew-outline'
  | 'human-male'
  | 'hanger'
  | 'shoe-sneaker'
  | 'shoe-heel'
  | 'shoe-formal'
  | 'coat-rack'
  | 'watch'
  | 'necklace'
  | 'sunglasses'
  | 'dresser-outline'
  | 'tag-outline';

export function categoryIcon(categoryOrGroup: string): CategoryMciIcon {
  const c = (categoryOrGroup || '').toLowerCase();
  if (c === 'all') return 'dresser-outline';
  if (c.includes('heel') || c.includes('sandal')) return 'shoe-heel';
  if (c.includes('loafer') || c.includes('boot')) return 'shoe-formal';
  if (c.includes('shoe') || c.includes('sneaker')) return 'shoe-sneaker';
  if (c.includes('watch')) return 'watch';
  if (c.includes('necklace') || c.includes('haar') || c.includes('jewelry')) return 'necklace';
  if (c.includes('glass')) return 'sunglasses';
  if (c === 'accessories' || c.includes('bracelet') || c.includes('ring')) return 'watch';
  if (c === 'outer' || c.includes('jacket') || c.includes('coat') || c.includes('blazer') || c.includes('cardigan')) {
    return 'coat-rack';
  }
  if (c === 'full' || c.includes('dress') || c.includes('suit') || c.includes('abaya') || c.includes('burqa') || c.includes('jilbab') || c.includes('gown')) {
    return 'hanger';
  }
  if (
    c === 'bottoms' ||
    c.includes('pant') ||
    c.includes('jean') ||
    c.includes('trouser') ||
    c.includes('shalwar') ||
    c.includes('short') ||
    c.includes('skirt') ||
    c.includes('chino') ||
    c.includes('jogger') ||
    c.includes('legging')
  ) {
    return 'human-male';
  }
  if (c === 'tops' || groupOf(c) === 'tops') return 'tshirt-crew-outline';
  return 'tag-outline';
}
