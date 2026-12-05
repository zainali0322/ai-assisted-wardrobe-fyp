// Whering-inspired Lookbook Collage Card: renders outfit items in an editorial collage canvas,
// paired with confidence match badge, weather/occasion pills, stylist reasoning, and save/remove action.
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import type { StylistOutfit } from '@/api/types';
import { Button } from '@/components/Button';
import { useTheme } from '@/hooks/useTheme';
import { Radius } from '@/theme/radius';
import { Shadows } from '@/theme/shadows';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

type Props = {
  title?: string;
  label?: string;
  items: Garment[];
  confidence: number;
  occasionFit?: string;
  weatherFit?: string;
  why?: string;
  tip?: string;
  actionLabel?: string;
  actionVariant?: 'primary' | 'secondary' | 'danger' | 'lime';
  actionBusy?: boolean;
  onAction?: () => void;
};

export function outfitToCardProps(o: StylistOutfit): Omit<Props, 'onAction' | 'actionLabel'> {
  return {
    title: o.title,
    label: o.label,
    items: o.items,
    confidence: o.confidence,
    occasionFit: o.occasionFit,
    weatherFit: o.weatherFit,
    why: o.why,
    tip: o.tip,
  };
}

function confidenceText(pct: number): string {
  if (pct >= 85) return 'Great match';
  if (pct >= 70) return 'Good fit';
  return 'Wearable';
}

function CollageTile({ item, tall = false }: { item: Garment; tall?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, tall && styles.tileTall, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Image source={{ uri: item.imageUrl }} style={styles.tileImg} contentFit="contain" transition={150} />
      <View style={[styles.tileTag, { backgroundColor: colors.studioTile }]}>
        <Text style={[styles.tileTagText, { color: colors.text }]} numberOfLines={1}>
          {item.category}
        </Text>
      </View>
    </View>
  );
}

function LookbookCollage({ items }: { items: Garment[] }) {
  const { colors } = useTheme();
  if (items.length === 0) return null;

  if (items.length === 1) {
    return (
      <View style={[styles.collage, { backgroundColor: colors.studioTile }]}>
        <View style={styles.singleWrap}>
          <CollageTile item={items[0]} />
        </View>
      </View>
    );
  }

  if (items.length === 2) {
    return (
      <View style={[styles.collage, styles.rowGrid, { backgroundColor: colors.studioTile }]}>
        <View style={styles.halfCol}>
          <CollageTile item={items[0]} />
        </View>
        <View style={styles.halfCol}>
          <CollageTile item={items[1]} />
        </View>
      </View>
    );
  }

  if (items.length === 3) {
    return (
      <View style={[styles.collage, styles.rowGrid, { backgroundColor: colors.studioTile }]}>
        <View style={styles.heroCol}>
          <CollageTile item={items[0]} tall />
        </View>
        <View style={styles.stackCol}>
          <View style={styles.stackSlot}>
            <CollageTile item={items[1]} />
          </View>
          <View style={styles.stackSlot}>
            <CollageTile item={items[2]} />
          </View>
        </View>
      </View>
    );
  }

  const shown = items.slice(0, 4);
  const extra = items.length - 4;
  return (
    <View style={[styles.collage, styles.quadWrap, { backgroundColor: colors.studioTile }]}>
      <View style={styles.rowGrid}>
        <View style={styles.halfCol}>
          <CollageTile item={shown[0]} />
        </View>
        <View style={styles.halfCol}>
          <CollageTile item={shown[1]} />
        </View>
      </View>
      <View style={styles.rowGrid}>
        <View style={styles.halfCol}>
          <CollageTile item={shown[2]} />
        </View>
        <View style={styles.halfCol}>
          <CollageTile item={shown[3]} />
          {extra > 0 ? (
            <View style={[styles.extraBadge, { backgroundColor: colors.accent }]}>
              <Text style={[styles.extraText, { color: colors.onAccent }]}>+{extra}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function OutfitCard(p: Props) {
  const { colors } = useTheme();
  const pct = Math.round(p.confidence * 100);

  return (
    <View style={[styles.card, Shadows.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          {p.label ? (
            <View style={[styles.kickerBadge, { backgroundColor: colors.lime }]}>
              <Text style={[Typography.kicker, { color: colors.onLime, fontSize: 10 }]}>{p.label}</Text>
            </View>
          ) : null}
          {p.title ? (
            <Text style={[Typography.heading, { color: colors.text }]}>{p.title}</Text>
          ) : (
            <Text style={[Typography.heading, { color: colors.text }]}>Curated Look</Text>
          )}
        </View>

        <View style={[styles.score, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
          <Text style={[Typography.label, { color: colors.text }]}>{pct}%</Text>
          <Text style={[styles.scoreSub, { color: colors.textMuted }]}>{confidenceText(pct)}</Text>
        </View>
      </View>

      <LookbookCollage items={p.items} />

      {p.occasionFit || p.weatherFit ? (
        <View style={styles.pillsRow}>
          {p.occasionFit ? (
            <View style={[styles.metaPill, { backgroundColor: colors.surfaceMuted }]}>
              <Ionicons name="sparkles-outline" size={12} color={colors.textMuted} />
              <Text style={[Typography.caption, { color: colors.text }]}>{p.occasionFit}</Text>
            </View>
          ) : null}
          {p.weatherFit ? (
            <View style={[styles.metaPill, { backgroundColor: colors.surfaceMuted }]}>
              <Ionicons name="partly-sunny-outline" size={12} color={colors.textMuted} />
              <Text style={[Typography.caption, { color: colors.text }]}>{p.weatherFit}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {p.why ? <Text style={[Typography.body, { color: colors.text }]}>{p.why}</Text> : null}

      {p.tip ? (
        <View style={[styles.tipBox, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
          <Ionicons name="bulb-outline" size={15} color={colors.text} />
          <Text style={[Typography.caption, styles.tipText, { color: colors.text }]}>{p.tip}</Text>
        </View>
      ) : null}

      {p.onAction && p.actionLabel ? (
        <Button
          title={p.actionLabel}
          onPress={p.onAction}
          variant={p.actionVariant ?? (p.actionLabel.toLowerCase().includes('save') ? 'primary' : 'secondary')}
          icon={
            p.actionLabel.toLowerCase() === 'saved'
              ? 'checkmark-circle'
              : p.actionLabel.toLowerCase().includes('save')
              ? 'bookmark-outline'
              : p.actionLabel.toLowerCase().includes('remove')
              ? 'trash-outline'
              : undefined
          }
          loading={p.actionBusy}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md + 2,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  flex: { flex: 1, gap: 4 },
  kickerBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  score: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    alignItems: 'flex-end',
  },
  scoreSub: {
    fontSize: 10,
    fontWeight: '600',
  },
  collage: {
    borderRadius: Radius.md,
    padding: Spacing.sm,
    gap: Spacing.sm,
  },
  singleWrap: {
    height: 190,
  },
  rowGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfCol: {
    flex: 1,
    height: 150,
  },
  heroCol: {
    flex: 1.15,
    height: 232,
  },
  stackCol: {
    flex: 1,
    height: 232,
    gap: Spacing.sm,
  },
  stackSlot: {
    flex: 1,
  },
  quadWrap: {
    gap: Spacing.sm,
  },
  tile: {
    flex: 1,
    borderRadius: Radius.sm,
    borderWidth: 1,
    padding: 6,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  tileTall: {
    padding: 10,
  },
  tileImg: {
    width: '100%',
    height: '100%',
  },
  tileTag: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  tileTagText: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  extraBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  extraText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sm + 2,
  },
  tipText: {
    flex: 1,
    fontWeight: '500',
  },
});
