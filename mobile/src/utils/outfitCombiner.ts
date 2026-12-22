import { GenderIdentity } from '../../theme/tokens';

export type ClosetItem = {
  id: string;
  title: string;
  category: 'top' | 'bottom' | 'layer' | 'shoes' | 'accessory';
  color: string;
  imageUrl: string;
  daysSinceWorn?: number;
  costPerWear?: number;
  genderFit?: GenderIdentity | 'unisex';
};

export type OutfitCombo = {
  id: string;
  tag: string;
  fitLabel: string;
  title: string;
  items: ClosetItem[];
  score: number;
};

const COLOR_PAIRS: Record<string, string[]> = {
  black: ['white', 'beige', 'denim', 'stone', 'gray', 'olive'],
  white: ['black', 'denim', 'navy', 'brown', 'olive'],
  brown: ['cream', 'beige', 'black', 'denim', 'white'],
  navy: ['white', 'beige', 'gray', 'tan'],
  denim: ['white', 'black', 'brown', 'cream'],
};

/**
 * Automatically builds the top 2 outfit combinations from the user's closet.
 */
export function buildTopTwoCombos(
  items: ClosetItem[],
  gender: GenderIdentity,
  tempC = 15
): OutfitCombo[] {
  const filtered = items.filter(
    (it) => !it.genderFit || it.genderFit === 'unisex' || it.genderFit === gender
  );
  const pool = filtered.length >= 2 ? filtered : items;

  const tops = pool.filter((i) => i.category === 'top');
  const bottoms = pool.filter((i) => i.category === 'bottom');
  const layers = pool.filter((i) => i.category === 'layer');
  const shoes = pool.filter((i) => i.category === 'shoes');

  const combos: OutfitCombo[] = [];

  for (let i = 0; i < 2; i++) {
    const top = tops[i % Math.max(tops.length, 1)] || pool[0];
    const bottom = bottoms[i % Math.max(bottoms.length, 1)] || pool[1] || top;
    const picked: ClosetItem[] = [top, bottom].filter(Boolean);

    if (tempC <= 18 && layers.length > 0) {
      picked.push(layers[i % layers.length]);
    } else if (shoes.length > 0) {
      picked.push(shoes[i % shoes.length]);
    }

    const baseKey = (top?.color || '').toLowerCase();
    const pairBonus =
      bottom && (COLOR_PAIRS[baseKey] || []).includes(bottom.color.toLowerCase()) ? 15 : 5;
    const deadStockBonus = picked.some((p) => (p.daysSinceWorn || 0) >= 45) ? 10 : 0;

    combos.push({
      id: `combo-${i + 1}`,
      tag: i === 0 ? 'Casual' : 'Smart Layer',
      fitLabel: 'Good Fit',
      title: i === 0 ? 'Everyday Balance' : 'Weather-Ready Pick',
      items: picked.slice(0, 3),
      score: 75 + pairBonus + deadStockBonus,
    });
  }

  return combos;
}

/**
 * Returns a personalized styling tip once the user has added at least 5 items.
 */
export function getPostFiveItemTip(items: ClosetItem[], gender: GenderIdentity): string | null {
  if (items.length < 5) return null;

  const deadStock = items.filter((i) => (i.daysSinceWorn || 0) >= 45);
  if (deadStock.length > 0) {
    return `Put "${deadStock[0].title}" in today's rotation—pairing unused basics lowers cost-per-wear fastest.`;
  }

  if (gender === 'female') {
    return 'Balance relaxed silhouettes with a structured layer or belt to anchor proportions.';
  }
  if (gender === 'trans') {
    return 'Layer an open overshirt or jacket over a fitted base to create clean, adaptable lines.';
  }
  return 'Anchor dark tops with mid-wash denim or stone trousers so texture does the heavy lifting.';
}
