// Whering-inspired studio cutout garment card for 2-column and 3-column closet grids.
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/useTheme';
import { colorToHex } from '@/lib/colorSwatch';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

type Props = {
  garment: Garment;
  onPress: () => void;
  compact?: boolean;
};

export function GarmentCard({ garment, onPress, compact = false }: Props) {
  const { colors } = useTheme();
  const primaryColor = garment.colors[0] ?? 'Unspecified';
  const swatch = colorToHex(primaryColor);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${primaryColor} ${garment.category}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.88 : 1,
        },
      ]}>
      <View style={[styles.stage, compact && styles.stageCompact, { backgroundColor: colors.studioTile }]}>
        <Image
          source={{ uri: garment.imageUrl }}
          style={[styles.image, !garment.isAvailable && styles.dimmed]}
          contentFit="contain"
          transition={150}
        />

        {!garment.isAvailable ? (
          <View style={[styles.badge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="water-outline" size={11} color={colors.warning} />
            {!compact ? <Text style={[styles.badgeText, { color: colors.warning }]}>Laundry</Text> : null}
          </View>
        ) : !garment.userVerified ? (
          <View style={[styles.badge, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
            <View style={[styles.reviewDot, { backgroundColor: colors.warning }]} />
            {!compact ? <Text style={[styles.badgeText, { color: colors.text }]}>Review</Text> : null}
          </View>
        ) : null}
      </View>

      <View style={[styles.info, compact && styles.infoCompact]}>
        <Text
          style={[compact ? Typography.caption : Typography.label, styles.category, { color: colors.text }]}
          numberOfLines={1}>
          {garment.category}
        </Text>
        <View style={styles.metaRow}>
          {swatch ? <View style={[styles.swatch, { backgroundColor: swatch, borderColor: colors.border }]} /> : null}
          <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
            {primaryColor}
            {!compact && garment.pattern && garment.pattern !== 'solid' ? ` · ${garment.pattern}` : ''}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  stage: {
    width: '100%',
    aspectRatio: 4 / 5,
    padding: Spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stageCompact: {
    aspectRatio: 1,
    padding: 6,
  },
  image: {
    width: '100%',
    height: '100%',
    borderRadius: Radius.sm,
  },
  dimmed: {
    opacity: 0.48,
  },
  badge: {
    position: 'absolute',
    top: 7,
    right: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  reviewDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.pill,
  },
  info: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
    gap: 2,
  },
  infoCompact: {
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  category: {
    textTransform: 'capitalize',
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  swatch: {
    width: 8,
    height: 8,
    borderRadius: Radius.pill,
    borderWidth: 0.5,
  },
  metaText: {
    fontSize: 11,
    textTransform: 'capitalize',
    flex: 1,
  },
});
