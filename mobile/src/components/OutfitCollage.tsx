// Flat-lay of one outfit on white, like a fashion magazine page.
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Garment } from '@/types';

export type Look = { layer?: Garment; top: Garment; bottom?: Garment; shoes?: Garment };

// positions in % of the white board
const SPOTS = {
  layer: { left: '2%', top: '2%', width: '50%', height: '58%' },
  bottom: { left: '30%', top: '34%', width: '44%', height: '62%' },
  top: { right: '2%', top: '4%', width: '50%', height: '42%' },
  shoes: { right: '2%', bottom: '4%', width: '34%', height: '28%' },
} as const;

export function OutfitCollage({
  look,
  cutouts,
  onPress,
}: {
  look: Look;
  cutouts: Record<string, string>;
  onPress: () => void;
}) {
  const names = [look.layer, look.top, look.bottom].flatMap((g) =>
    g ? [g.category.toLowerCase()] : [],
  );

  const visibleItems = (['layer', 'bottom', 'top', 'shoes'] as const).filter((spot) => {
    const g = look[spot];
    return Boolean(g && (cutouts[g.id] || g.imageUrl));
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={names.join(' and ')}
      onPress={onPress}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.9 }]}
    >
      <View style={s.board}>
        {visibleItems.length > 0 ? (
          visibleItems.map((spot) => {
            const g = look[spot]!;
            const uri = cutouts[g.id] || g.imageUrl;
            return (
              <Image
                key={spot}
                source={{ uri }}
                style={[s.item, SPOTS[spot]]}
                contentFit="contain"
                transition={220}
              />
            );
          })
        ) : (
          <View style={s.placeholder}>
            <Text style={s.placeholderText}>Cutouts ready soon</Text>
          </View>
        )}
      </View>
      <Text style={s.caption} numberOfLines={1}>
        {names.join(' + ')}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  board: { aspectRatio: 3 / 4, position: 'relative' },
  item: { position: 'absolute' },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#F7F8FA',
    padding: 8,
  },
  placeholderText: { fontSize: 11, color: '#6B7280', textAlign: 'center' },
  caption: { textAlign: 'center', fontSize: 11.5, fontWeight: '600', color: '#333333' },
});
