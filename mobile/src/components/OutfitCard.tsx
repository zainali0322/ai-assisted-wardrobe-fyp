// One outfit: photos of its items, why it works, and Save / I Wore This / Delete buttons.
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { markWorn } from '@/api/client';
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
  actionVariant?: 'primary' | 'secondary' | 'danger';
  actionBusy?: boolean;
  onAction?: () => void;
};

export function outfitToCardProps(o: StylistOutfit): Omit<Props, 'onAction' | 'actionLabel'> {
  return {
    title: o.title, label: o.label, items: o.items, confidence: o.confidence,
    occasionFit: o.occasionFit, weatherFit: o.weatherFit, why: o.why, tip: o.tip,
  };
}

export function OutfitCard(p: Props) {
  const { colors } = useTheme();
  const [wearing, setWearing] = useState(false);

  const handleMarkWorn = async () => {
    if (!p.items.length || wearing) return;
    setWearing(true);
    try {
      await markWorn(p.items.map((i) => i.id));
      Alert.alert('Marked as Worn', 'AI will avoid suggesting these items for 3 days.');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not mark outfit as worn.');
    } finally {
      setWearing(false);
    }
  };

  return (
    <View style={[styles.card, Shadows.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          {p.label ? <Text style={[Typography.caption, { color: colors.accent }]}>{p.label}</Text> : null}
          {p.title ? <Text style={[Typography.heading, { color: colors.text }]}>{p.title}</Text> : null}
        </View>
        <View style={[styles.score, { backgroundColor: colors.surfaceMuted }]}>
          <Text style={[Typography.button, { color: colors.text }]}>{Math.round(p.confidence * 100)}%</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.items}>
        {p.items.map((g) => (
          <View key={g.id} style={styles.item}>
            <Image source={{ uri: g.imageUrl }} style={[styles.photo, { backgroundColor: colors.skeleton }]} contentFit="cover" />
            <Text style={[Typography.caption, { color: colors.textMuted }]} numberOfLines={1}>
              {g.category}
            </Text>
          </View>
        ))}
      </ScrollView>

      {p.occasionFit ? <Text style={[Typography.caption, { color: colors.textMuted }]}>{p.occasionFit}</Text> : null}
      {p.weatherFit ? <Text style={[Typography.caption, { color: colors.textMuted }]}>{p.weatherFit}</Text> : null}
      {p.why ? <Text style={[Typography.body, { color: colors.text }]}>{p.why}</Text> : null}
      {p.tip ? <Text style={[Typography.caption, { color: colors.success }]}>Tip: {p.tip}</Text> : null}

      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button
            title="I Wore This"
            variant="primary"
            onPress={handleMarkWorn}
            loading={wearing}
          />
        </View>
        {p.onAction && p.actionLabel ? (
          <View style={styles.flex}>
            <Button
              title={p.actionLabel}
              onPress={p.onAction}
              variant={p.actionVariant ?? 'secondary'}
              loading={p.actionBusy}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.lg, gap: Spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
  score: { borderRadius: Radius.pill, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs },
  items: { gap: Spacing.sm },
  item: { width: 84, gap: 2 },
  photo: { width: 84, height: 104, borderRadius: Radius.sm },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
});