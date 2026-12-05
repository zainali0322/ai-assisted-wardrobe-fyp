// Whering-inspired Closet Scanner (Add tab):
// Take or pick a photo (single item or full outfit), AI detects & crops every garment, review & save.

import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { GarmentForm } from '@/components/GarmentForm';
import { Screen } from '@/components/Screen';
import { USE_MOCK_API } from '@/config';
import { useTheme } from '@/hooks/useTheme';
import { useGarments } from '@/state/GarmentsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

export default function AddScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { addSmart, update, remove } = useGarments();
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Garment | null>(null);
  const [multiDraft, setMultiDraft] = useState<Garment[]>([]);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function pick(source: 'camera' | 'gallery') {
    setError('');
    setDone(false);
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setError('Camera permission is needed to take a photo.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    } else {
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    }
    if (result.canceled) return;

    setUploading(true);
    try {
      const items = await addSmart(result.assets[0].uri);
      if (items.length === 1) {
        setDraft(items[0]);
      } else if (items.length > 1) {
        setMultiDraft(items);
      } else {
        setError('No clothing items detected in that photo.');
      }
    } catch (e) {
      console.warn('Upload failed', e);
      setError('Upload failed: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setUploading(false);
    }
  }

  async function save(patch: Partial<Garment>) {
    if (!draft) return;
    setSaving(true);
    try {
      const updated = await update(draft.id, { ...patch, userVerified: true });
      setDraft(null);
      if (multiDraft.length > 0) {
        setMultiDraft((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      } else {
        setDone(true);
      }
    } catch (e) {
      setError('Could not save: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setSaving(false);
    }
  }

  async function discardOne(target: Garment) {
    try {
      await remove(target.id);
    } catch {
      /* the item can still be deleted from the Wardrobe tab */
    }
    if (draft?.id === target.id) setDraft(null);
    setMultiDraft((prev) => prev.filter((g) => g.id !== target.id));
  }

  const demoNote = USE_MOCK_API ? (
    <View style={[styles.demoBanner, { backgroundColor: colors.surface, borderColor: colors.warning }]}>
      <Ionicons name="information-circle-outline" size={16} color={colors.warning} />
      <Text style={[Typography.caption, { color: colors.warning, flex: 1 }]}>
        Demo mode: detected tags are placeholders. Pick the category below or set USE_MOCK_API = false for live AI.
      </Text>
    </View>
  ) : null;

  if (draft) {
    return (
      <Screen padded={false}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Text style={[Typography.kicker, { color: colors.textMuted }]}>TAG REVIEW</Text>
            <Text style={[Typography.title, { color: colors.text }]}>Check item details</Text>
            <Text style={[Typography.body, { color: colors.textMuted }]}>
              Confirm the AI-suggested tags below, then save to your closet.
            </Text>
          </View>
          {demoNote}
          <View style={[styles.previewStage, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
            <Image source={{ uri: draft.imageUrl }} style={styles.photo} contentFit="contain" />
          </View>
          <GarmentForm initial={draft} submitLabel="Save to closet" saving={saving} onSubmit={save} />
          {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}
          <Button
            title={multiDraft.length > 0 ? 'Back to detected items' : 'Discard item'}
            variant="secondary"
            onPress={() => (multiDraft.length > 0 ? setDraft(null) : discardOne(draft))}
          />
        </ScrollView>
      </Screen>
    );
  }

  if (multiDraft.length > 0) {
    return (
      <Screen padded={false}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Text style={[Typography.kicker, { color: colors.textMuted }]}>OUTFIT SCAN COMPLETE</Text>
            <Text style={[Typography.title, { color: colors.text }]}>
              Detected {multiDraft.length} pieces
            </Text>
            <Text style={[Typography.body, { color: colors.textMuted }]}>
              Every garment was cropped and added to your closet. Fine-tune tags or remove anything unwanted.
            </Text>
          </View>

          {multiDraft.map((item) => (
            <View key={item.id} style={[styles.multiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.thumbStage, { backgroundColor: colors.studioTile }]}>
                <Image source={{ uri: item.imageUrl }} style={styles.thumb} contentFit="contain" />
              </View>
              <View style={styles.multiInfo}>
                <Text style={[Typography.heading, styles.capitalize, { color: colors.text }]}>
                  {item.category}
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted }]}>
                  {item.colors.join(', ') || 'No colour'} · {item.pattern} · Formality {item.formality}/5
                </Text>
                <View style={styles.multiBtns}>
                  <Button title="Edit tags" compact variant="secondary" onPress={() => setDraft(item)} />
                  <Button title="Remove" compact variant="ghost" onPress={() => discardOne(item)} />
                </View>
              </View>
            </View>
          ))}

          <Button
            title="Done — Open my closet"
            icon="shirt-outline"
            variant="lime"
            onPress={() => {
              setMultiDraft([]);
              setDone(true);
              router.push('/wardrobe');
            }}
          />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[Typography.kicker, { color: colors.textMuted }]}>CLOSET SCANNER</Text>
          <Text style={[Typography.title, { color: colors.text }]}>Add Clothes</Text>
          <Text style={[Typography.body, { color: colors.textMuted }]}>
            Photograph one garment or a full outfit. We automatically detect, remove the background, and tag each piece.
          </Text>
        </View>

        {demoNote}

        {uploading ? (
          <View style={[styles.scanCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.scanBadge, { backgroundColor: colors.lime }]}>
              <ActivityIndicator color={colors.onLime} />
            </View>
            <Text style={[Typography.heading, { color: colors.text }]}>Processing your photo...</Text>
            <View style={styles.stepsChecklist}>
              <View style={styles.stepLine}>
                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                <Text style={[Typography.caption, { color: colors.text }]}>Uploading image securely</Text>
              </View>
              <View style={styles.stepLine}>
                <Ionicons name="sparkles-outline" size={16} color={colors.text} />
                <Text style={[Typography.caption, { color: colors.text }]}>Detecting & removing background</Text>
              </View>
              <View style={styles.stepLine}>
                <Ionicons name="pricetag-outline" size={16} color={colors.textMuted} />
                <Text style={[Typography.caption, { color: colors.textMuted }]}>Tagging category, colours & style</Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={[styles.scanCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.scanFrame, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
              <View style={[styles.scanBadge, { backgroundColor: colors.lime }]}>
                <Ionicons name="camera-outline" size={24} color={colors.onLime} />
              </View>
              <Text style={[Typography.heading, { color: colors.text, textAlign: 'center' }]}>
                Single piece or full outfit
              </Text>
              <Text style={[Typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
                Upload a flat-lay, hanger shot, or mirror outfit photo
              </Text>
            </View>

            <View style={styles.actions}>
              <Button title="Take a photo" icon="camera-outline" onPress={() => pick('camera')} />
              <Button
                title="Choose from gallery"
                icon="images-outline"
                variant="secondary"
                onPress={() => pick('gallery')}
              />
            </View>

            <View style={styles.tipsRow}>
              {['Good lighting', 'Plain backdrop', 'Full view'].map((tip) => (
                <View key={tip} style={[styles.tipPill, { backgroundColor: colors.surfaceMuted }]}>
                  <Ionicons name="checkmark" size={12} color={colors.textMuted} />
                  <Text style={[styles.tipText, { color: colors.textMuted }]}>{tip}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {error ? (
          <View style={[styles.demoBanner, { backgroundColor: colors.surface, borderColor: colors.error }]}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.error} />
            <Text style={[Typography.caption, { color: colors.error, flex: 1 }]}>{error}</Text>
          </View>
        ) : null}

        {done ? (
          <View style={[styles.doneCard, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            <View style={{ flex: 1 }}>
              <Text style={[Typography.label, { color: colors.text }]}>Saved to your closet</Text>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>Ready for Dress Me & Try-On.</Text>
            </View>
            <Button title="View" compact onPress={() => router.push('/wardrobe')} />
          </View>
        ) : null}

        {/* Fitting Room Shortcut */}
        <Pressable
          onPress={() => router.push('/try-on' as Href)}
          style={({ pressed }) => [
            styles.shortcutCard,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
          ]}>
          <View style={[styles.shortcutIcon, { backgroundColor: colors.limeSoft }]}>
            <Ionicons name="body-outline" size={20} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.label, { color: colors.text }]}>Virtual Fitting Room</Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              Upload your photo to preview clothes before wearing
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxl },
  header: { gap: 4 },
  capitalize: { textTransform: 'capitalize' },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.sm + 2,
  },
  scanCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.md,
    alignItems: 'center',
  },
  scanFrame: {
    width: '100%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  scanBadge: {
    width: 52,
    height: 52,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsChecklist: {
    gap: Spacing.sm,
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.md,
  },
  stepLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  actions: {
    width: '100%',
    gap: Spacing.sm,
  },
  tipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.xs + 2,
  },
  tipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  tipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  previewStage: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
  },
  photo: {
    width: '100%',
    height: 260,
    borderRadius: Radius.md,
  },
  multiCard: {
    flexDirection: 'row',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  thumbStage: {
    width: 88,
    height: 108,
    borderRadius: Radius.md,
    padding: 6,
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  multiInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  multiBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  doneCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  shortcutCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  shortcutIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
