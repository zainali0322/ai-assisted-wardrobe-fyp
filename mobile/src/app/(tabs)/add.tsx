// Add tab: take or pick a photo (single item or full outfit), let the AI detect and crop all garments, review them, save.
// Flow: smart-upload (returns 1 or more detected garments) -> review/edit -> Save to wardrobe (or Discard).

import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Ionicons } from '@/components/Icon';
import { GarmentForm } from '@/components/GarmentForm';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { USE_MOCK_API } from '@/config';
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
    } catch {
      setError('Could not save. Try again.');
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
    <Text style={[Typography.caption, { color: colors.warning }]}>
      Demo mode: the detected tags are fake (no AI, no server). In mock mode you must pick the category yourself.
      To get real AI detection, deploy the API and set USE_MOCK_API = false in src/config.ts.
    </Text>
  ) : null;

  if (draft) {
    return (
      <Screen padded={false}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={[Typography.title, { color: colors.text }]}>Check the details</Text>
          <Text style={[Typography.body, { color: colors.textMuted }]}>
            The AI suggested these tags. Fix anything that is wrong, then save.
          </Text>
          {demoNote}
          <Image source={{ uri: draft.imageUrl }} style={[styles.photo, { backgroundColor: colors.skeleton }]} contentFit="contain" />
          <GarmentForm initial={draft} submitLabel="Save to wardrobe" saving={saving} onSubmit={save} />
          {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}
          <Button
            title={multiDraft.length > 0 ? 'Back to detected items' : 'Discard'}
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
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={[Typography.title, { color: colors.text }]}>
            Detected {multiDraft.length} items
          </Text>
          <Text style={[Typography.body, { color: colors.textMuted }]}>
            Each garment was cropped and added to your wardrobe. Edit tags or remove anything unwanted.
          </Text>
          {multiDraft.map((item) => (
            <View key={item.id} style={[styles.multiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Image source={{ uri: item.imageUrl }} style={[styles.thumb, { backgroundColor: colors.skeleton }]} contentFit="cover" />
              <View style={styles.multiInfo}>
                <Text style={[Typography.heading, { color: colors.text, textTransform: 'capitalize' }]}>
                  {item.category}
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted }]}>
                  {item.colors.join(', ') || 'No colour'} · {item.pattern} · Formality {item.formality}/5
                </Text>
                <View style={styles.multiBtns}>
                  <Button title="Edit" variant="secondary" onPress={() => setDraft(item)} />
                  <Button title="Remove" variant="secondary" onPress={() => discardOne(item)} />
                </View>
              </View>
            </View>
          ))}
          <Button
            title="Done — View wardrobe"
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
    <Screen>
      <Text style={[Typography.title, { color: colors.text }]}>Add clothes</Text>
      <Text style={[Typography.body, { color: colors.textMuted }]}>
        Photograph one item or a full outfit (e.g. shirt + pants + shoes). We detect, crop, and tag every piece for you.
      </Text>
      {demoNote}
      {uploading ? (
        <View style={styles.busy}>
          <ActivityIndicator color={colors.accent} />
          <Text style={[Typography.body, { color: colors.textMuted }]}>Uploading and analysing items...</Text>
        </View>
      ) : (
        <View style={{ backgroundColor: colors.surface, borderRadius: 20, padding: 8, borderWidth: 1, borderColor: colors.border }}>
          {([
            ['camera', 'camera-outline', 'Take a photo', 'One item or a full outfit'],
            ['gallery', 'images-outline', 'Choose from gallery', 'We find and tag each piece'],
          ] as const).map(([source, icon, label, sub]) => (
            <Pressable key={source} accessibilityRole="button" onPress={() => pick(source)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 }}>
              <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={icon} size={22} color={colors.onAccent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.body, { color: colors.text, fontWeight: '700' }]}>{label}</Text>
                <Text style={[Typography.caption, { color: colors.textMuted }]}>{sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      )}
      {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}
      {done ? (
        <View style={styles.actions}>
          <Text style={[Typography.body, { color: colors.success }]}>Saved to your wardrobe.</Text>
          <Button title="View wardrobe" variant="secondary" onPress={() => router.push('/wardrobe')} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxl },
  photo: { width: '100%', height: 260, borderRadius: Radius.lg },
  actions: { gap: Spacing.md },
  busy: { alignItems: 'center', gap: Spacing.md, marginTop: Spacing.xl },
  multiCard: {
    flexDirection: 'row',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  thumb: { width: 90, height: 110, borderRadius: Radius.md },
  multiInfo: { flex: 1, gap: Spacing.xs },
  multiBtns: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
});
