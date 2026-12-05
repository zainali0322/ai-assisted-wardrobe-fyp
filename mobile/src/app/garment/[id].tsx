// Garment Studio Detail: large studio cutout preview, laundry toggle, quick Try-On link, tag editor, and delete.

import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { GarmentForm } from '@/components/GarmentForm';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { FORMALITY_LABELS } from '@/lib/categories';
import { colorToHex } from '@/lib/colorSwatch';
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

  if (!garment) {
    return (
      <Screen>
        <View style={[styles.missingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.heading, { color: colors.text }]}>Item not found</Text>
          <Text style={[Typography.body, { color: colors.textMuted }]}>This garment is no longer in your closet.</Text>
          <Button title="Back to closet" variant="secondary" onPress={() => router.back()} />
        </View>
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

  const primaryColor = garment.colors[0] ?? 'Unspecified';
  const swatch = colorToHex(primaryColor);
  const formalityLabel = FORMALITY_LABELS[(garment.formality ?? 1) - 1] ?? `Formality ${garment.formality}`;

  return (
    <Screen padded={false}>
      {/* Studio Top Bar */}
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <View style={styles.topCenter}>
          <Text style={[Typography.kicker, { color: colors.textMuted }]}>ITEM STUDIO</Text>
          <Text style={[Typography.heading, styles.capitalize, { color: colors.text }]} numberOfLines={1}>
            {primaryColor} {garment.category}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete item"
          onPress={() => setConfirming((v) => !v)}
          style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="trash-outline" size={18} color={colors.error} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {confirming ? (
          <View style={[styles.confirmBox, { backgroundColor: colors.surface, borderColor: colors.error }]}>
            <Text style={[Typography.label, { color: colors.text }]}>Delete this item permanently?</Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              This removes the garment and its photo from your closet.
            </Text>
            <View style={styles.confirmRow}>
              <View style={{ flex: 1 }}>
                <Button title="Cancel" compact variant="secondary" onPress={() => setConfirming(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Delete" compact variant="danger" onPress={doDelete} loading={busy} />
              </View>
            </View>
          </View>
        ) : null}

        {/* Large Cutout Studio Showcase */}
        <View style={[styles.studioStage, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
          <Image source={{ uri: garment.imageUrl }} style={styles.photo} contentFit="contain" transition={150} />
          <View style={styles.pillBar}>
            <View style={[styles.specPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {swatch ? <View style={[styles.dot, { backgroundColor: swatch, borderColor: colors.border }]} /> : null}
              <Text style={[Typography.caption, styles.capitalize, { color: colors.text }]}>{primaryColor}</Text>
            </View>
            <View style={[styles.specPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[Typography.caption, styles.capitalize, { color: colors.text }]}>{garment.pattern}</Text>
            </View>
            <View style={[styles.specPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[Typography.caption, { color: colors.text }]}>{formalityLabel}</Text>
            </View>
          </View>
        </View>

        {/* Quick Status + Try-On Actions */}
        <View style={[styles.laundryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.laundryIcon, { backgroundColor: garment.isAvailable ? colors.limeSoft : colors.surfaceMuted }]}>
            <Ionicons name="water-outline" size={18} color={garment.isAvailable ? colors.text : colors.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.label, { color: colors.text }]}>In Laundry</Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              {garment.isAvailable ? 'Available for Dress Me outfits' : 'Paused from outfit suggestions'}
            </Text>
          </View>
          <Switch value={!garment.isAvailable} onValueChange={toggleLaundry} trackColor={{ true: colors.accent }} />
        </View>

        <Button
          title="Try on in Fitting Room"
          icon="body-outline"
          variant="lime"
          onPress={() => router.push('/try-on' as Href)}
        />

        {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}

        {/* Structured Tag Editor */}
        <GarmentForm
          key={garment.id + garment.category}
          initial={garment}
          submitLabel="Save changes"
          saving={busy}
          onSubmit={save}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: 1,
    gap: Spacing.sm,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCenter: {
    flex: 1,
    alignItems: 'center',
  },
  capitalize: {
    textTransform: 'capitalize',
  },
  scroll: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  confirmBox: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  confirmRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 4,
  },
  studioStage: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  photo: {
    width: '100%',
    height: 290,
    borderRadius: Radius.md,
  },
  pillBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.xs + 2,
  },
  specPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: Radius.pill,
    borderWidth: 0.5,
  },
  laundryCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  laundryIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    gap: Spacing.md,
    marginTop: Spacing.xl,
  },
});
