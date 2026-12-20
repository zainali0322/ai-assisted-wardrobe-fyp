// Garment details: edit tags, mark as in laundry, view the photo full screen (zoom), or delete.
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { GarmentForm } from '@/components/GarmentForm';
import { PhotoViewer } from '@/components/PhotoViewer';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { errorText } from '@/lib/errors';
import { useGarments } from '@/state/GarmentsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

export default function GarmentDetailScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { garments, update, remove } = useGarments();
  const garment = garments.find((g) => g.id === id);

  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);

  if (!garment) {
    return (
      <Screen>
        <Text style={[Typography.body, { color: colors.textMuted }]}>This item no longer exists.</Text>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  async function save(patch: Partial<Garment>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await update(garment!.id, { ...patch, userVerified: true });
      router.back();
    } catch (e) {
      setError('Could not save: ' + errorText(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function toggleLaundry(inLaundry: boolean) {
    try {
      await update(garment!.id, { isAvailable: !inLaundry });
    } catch (e) {
      setError('Could not update laundry status: ' + errorText(e));
    }
  }

  async function doDelete() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await remove(garment!.id);
      router.back();
    } catch (e) {
      console.warn('Delete failed', e);
      setError('Could not delete: ' + errorText(e));
      inFlight.current = false;
      setBusy(false);
    }
  }

  const src = (garment as any).source;
  const sourceLine = src
    ? [
        src.brand,
        src.price ? `${src.price} ${src.currency ?? ''}`.trim() : '',
        src.sizes?.length ? `Sizes: ${src.sizes.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Button title="Back" icon="chevron-back" variant="secondary" onPress={() => router.back()} />

        <Pressable onPress={() => setViewerOpen(true)} accessibilityRole="imagebutton" accessibilityLabel="Open photo full screen">
          <Image source={{ uri: garment.imageUrl }} style={[styles.photo, { backgroundColor: colors.skeleton }]} contentFit="contain" />
          <View style={[styles.zoomBadge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[Typography.caption, { color: colors.text }]}>Tap to zoom</Text>
          </View>
        </Pressable>

        {src?.name ? (
          <View style={[styles.sourceCard, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
            <Text style={[Typography.body, { color: colors.text }]}>{src.name}</Text>
            {sourceLine ? <Text style={[Typography.caption, { color: colors.textMuted }]}>{sourceLine}</Text> : null}
            {src.url ? <Button title="Open store page" variant="secondary" compact onPress={() => Linking.openURL(src.url!)} /> : null}
          </View>
        ) : null}

        <View style={styles.row}>
          <Text style={[Typography.body, { color: colors.text }]}>In laundry (leave out of outfits)</Text>
          <Switch value={!garment.isAvailable} onValueChange={toggleLaundry} trackColor={{ true: colors.accent }} />
        </View>

        <GarmentForm key={garment.id + garment.category} initial={garment} submitLabel="Save changes" saving={busy} onSubmit={save} />

        {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}
        {confirming ? (
          <View style={styles.gap}>
            <Text style={[Typography.body, { color: colors.text }]}>Delete this item and its photo?</Text>
            <Button title="Yes, delete" variant="danger" onPress={doDelete} loading={busy} />
            <Button title="Cancel" variant="secondary" onPress={() => setConfirming(false)} />
          </View>
        ) : (
          <Button title="Delete item" variant="secondary" icon="trash-outline" onPress={() => setConfirming(true)} />
        )}
      </ScrollView>
      <PhotoViewer uri={garment.imageUrl} visible={viewerOpen} onClose={() => setViewerOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxl },
  photo: { width: '100%', height: 320, borderRadius: Radius.lg },
  zoomBadge: {
    position: 'absolute',
    right: Spacing.sm,
    bottom: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  sourceCard: { gap: Spacing.xs, padding: Spacing.md, borderRadius: Radius.lg, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
  gap: { gap: Spacing.sm },
});