import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/useTheme';
import { Radius } from '@/theme/radius';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

// Photo-first tile: the whole garment is shown, text stays quiet.
export function GarmentCard({ garment, onPress }: { garment: Garment; onPress: () => void }) {
  const { colors } = useTheme();
  const color = garment.colors[0] ?? '';
  const note = !garment.isAvailable ? 'In laundry' : !garment.userVerified ? 'Check tags' : null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${color} ${garment.category}`} onPress={onPress} style={styles.card}>
      <View style={[styles.tile, { backgroundColor: colors.studioTile }]}>
        <Image source={{ uri: garment.imageUrl }} style={styles.image} contentFit="contain" />
      </View>
      <Text style={[Typography.caption, styles.name, { color: note ? colors.warning : colors.textMuted }]} numberOfLines={1}>
        {note ?? garment.category}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, gap: 4 },
  tile: { borderRadius: Radius.md, padding: 6 },
  image: { width: '100%', aspectRatio: 3 / 4 },
  name: { textAlign: 'center', textTransform: 'capitalize' },
});
