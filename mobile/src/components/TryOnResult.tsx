import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { PhotoViewer } from '@/components/PhotoViewer';
import { useTheme } from '@/hooks/useTheme';
import { saveToGallery, shareImage } from '@/lib/saveImage';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export function TryOnResult({ uri }: { uri: string }) {
  const { colors } = useTheme();
  const [viewerOpen, setViewerOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onShare() {
    try {
      const ok = await shareImage(uri);
      if (!ok) Alert.alert('Sharing not available', 'Sharing is not supported on this device.');
    } catch {
      Alert.alert('Could not share', 'Please try again.');
    }
  }

  async function onSave() {
    setBusy(true);
    try {
      const r = await saveToGallery(uri);
      if (r === 'saved') Alert.alert('Saved', 'The try-on photo is in your gallery.');
      else Alert.alert('Permission needed', 'Allow photo access in Settings so the app can save pictures.');
    } catch {
      Alert.alert(
        'Could not save to gallery',
        'You can still share the photo and choose "Save image" from the share sheet.',
        [
          { text: 'Share', onPress: onShare },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setViewerOpen(true)}
        accessibilityRole="imagebutton"
        accessibilityLabel="Open try-on photo full screen"
      >
        <Image source={{ uri }} style={[styles.img, { backgroundColor: colors.surfaceMuted }]} resizeMode="contain" />
        <View style={[styles.badge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.caption, { color: colors.text }]}>Tap to zoom</Text>
        </View>
      </Pressable>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button title="Save to gallery" icon="download-outline" onPress={onSave} loading={busy} />
        </View>
        <View style={styles.flex}>
          <Button title="Share" icon="share-outline" variant="secondary" onPress={onShare} disabled={busy} />
        </View>
      </View>
      <PhotoViewer uri={uri} visible={viewerOpen} onClose={() => setViewerOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.md },
  img: { width: '100%', aspectRatio: 3 / 4, borderRadius: Radius.lg },
  badge: {
    position: 'absolute',
    right: Spacing.sm,
    bottom: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
});