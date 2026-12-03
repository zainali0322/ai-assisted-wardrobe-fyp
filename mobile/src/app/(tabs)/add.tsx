// Add tab: take or pick a photo, let the AI suggest tags, review them, save.
// Flow: upload (server stores the photo and suggests tags) -> review -> Save (or Discard = delete).

import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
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
  const { add, update, remove } = useGarments();
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Garment | null>(null);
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
      result = await ImagePicker.launchCameraAsync({ quality: 0.6 });
    } else {
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    }
    if (result.canceled) return;

    setUploading(true);
    try {
      setDraft(await add(result.assets[0].uri));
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
      await update(draft.id, { ...patch, userVerified: true });
      setDraft(null);
      setDone(true);
    } catch {
      setError('Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function discard() {
    if (!draft) return;
    try {
      await remove(draft.id);
    } catch {
      /* the item can still be deleted from the Wardrobe tab */
    }
    setDraft(null);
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
          <Button title="Discard" variant="secondary" onPress={discard} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={[Typography.title, { color: colors.text }]}>Add clothes</Text>
      <Text style={[Typography.body, { color: colors.textMuted }]}>
        Photograph one item on a plain background. We detect the type, colour and style for you.
      </Text>
      {demoNote}
      {uploading ? (
        <View style={styles.busy}>
          <ActivityIndicator color={colors.accent} />
          <Text style={[Typography.body, { color: colors.textMuted }]}>Uploading and analysing...</Text>
        </View>
      ) : (
        <View style={styles.actions}>
          <Button title="Take a photo" icon="camera-outline" onPress={() => pick('camera')} />
          <Button title="Choose from gallery" icon="images-outline" variant="secondary" onPress={() => pick('gallery')} />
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
});
