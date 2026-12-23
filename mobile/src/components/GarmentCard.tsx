import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/useTheme';
import { categoryIcon } from '@/lib/categories';
import { Radius } from '@/theme/radius';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

// Photo-first tile: the whole garment is shown, with a category icon + quiet label.
export function GarmentCard({ garment, onPress }: { garment: Garment; onPress: () => void }) {
  const { colors } = useTheme();
  const color = garment.colors[0] ?? '';
  const note = !garment.isAvailable ? 'In laundry' : !garment.userVerified ? 'Check tags' : null;
  const iconName = categoryIcon(garment.category);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${color} ${garment.category}`} onPress={onPress} style={styles.card}>
      <View style={[styles.tile, { backgroundColor: colors.studioTile }]}>
        <Image source={{ uri: garment.imageUrl }} style={styles.image} contentFit="contain" />
        <View style={[styles.catBadge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <MaterialCommunityIcons name={iconName} size={12} color={colors.textMuted} />
        </View>
      </View>
      <View style={styles.labelRow}>
        <MaterialCommunityIcons name={iconName} size={12} color={note ? colors.warning : colors.textMuted} />
        <Text style={[Typography.caption, styles.name, { color: note ? colors.warning : colors.textMuted }]} numberOfLines={1}>
          {note ?? garment.category}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, gap: 4 },
  tile: { borderRadius: Radius.md, padding: 6, position: 'relative' },
  image: { width: '100%', aspectRatio: 3 / 4 },
  catBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 2 },
  name: { textAlign: 'center', textTransform: 'capitalize', flexShrink: 1 },
});
