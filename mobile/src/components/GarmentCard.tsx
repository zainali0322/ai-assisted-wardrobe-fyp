import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/useTheme';
import { Radius } from '@/theme/radius';
import { Shadows } from '@/theme/shadows';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

export function GarmentCard({ garment, onPress }: { garment: Garment; onPress: () => void }) {
  const { colors } = useTheme();
  const color = garment.colors[0] ?? 'colour?';
  const sub = garment.size ? `${color} · ${garment.size}` : color;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${color} ${garment.category}`}
      onPress={onPress}
      style={[styles.card, Shadows.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Image source={{ uri: garment.imageUrl }} style={[styles.image, { backgroundColor: colors.skeleton }]} contentFit="cover" />
      <View style={styles.info}>
        <Text style={[Typography.button, { color: colors.text, textTransform: 'capitalize' }]} numberOfLines={1}>
          {garment.category}
        </Text>
        <Text style={[Typography.caption, { color: colors.textMuted }]} numberOfLines={1}>
          {sub}
        </Text>
        {!garment.isAvailable ? (
          <Text style={[Typography.caption, { color: colors.warning }]}>In laundry</Text>
        ) : !garment.userVerified ? (
          <Text style={[Typography.caption, { color: colors.warning }]}>Check tags</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: Radius.md, borderWidth: 1, overflow: 'hidden' },
  image: { width: '100%', aspectRatio: 4 / 5 },
  info: { padding: Spacing.sm, gap: 2 },
});
