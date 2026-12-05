<<<<<<< HEAD
import React, { useRef, useState } from 'react';
=======
// Whering-inspired Virtual Fitting Room: portrait upload, studio garment picker, and result showcase.
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
>>>>>>> f6104ea (UI redesigned)
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
<<<<<<< HEAD
  PanResponder,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
=======
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
>>>>>>> f6104ea (UI redesigned)

import { API_BASE_URL } from '../config';
import { useTheme } from '../hooks/useTheme';
import { groupOf } from '../lib/categories';
import { getAccessToken } from '../lib/supabase';

function normalizeUri(uri: string): string {
  if (
    uri.startsWith('file://') ||
    uri.startsWith('content://') ||
    uri.startsWith('http://') ||
    uri.startsWith('https://') ||
    uri.startsWith('data:')
  ) {
    return uri;
  }
  return `file://${uri}`;
}

function DraggableGarmentOverlay({
  item,
  scale,
  initialOffset,
}: {
  item: any;
  scale: number;
  initialOffset: { x: number; y: number };
}) {
  const offset = useRef({ x: initialOffset.x, y: initialOffset.y });
  const [pos, setPos] = useState({ x: initialOffset.x, y: initialOffset.y });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, gesture) => {
        setPos({
          x: offset.current.x + gesture.dx,
          y: offset.current.y + gesture.dy,
        });
      },
      onPanResponderRelease: (_, gesture) => {
        offset.current = {
          x: offset.current.x + gesture.dx,
          y: offset.current.y + gesture.dy,
        };
      },
    }),
  ).current;

  if (!item?.imageUrl) return null;

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.overlayItem,
        {
          transform: [
            { translateX: pos.x },
            { translateY: pos.y },
            { scale },
          ],
        },
      ]}
    >
      <Image source={{ uri: item.imageUrl }} style={styles.overlayImg} resizeMode="contain" />
    </View>
  );
}

export default function TryOnScreen({ wardrobeItems = [] }: { wardrobeItems: any[] }) {
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();

  const [personUri, setPersonUri] = useState<string | null>(null);
  const [personBase64, setPersonBase64] = useState<string | null>(null);
  const [tryOnMode, setTryOnMode] = useState<'single' | 'outfit' | 'online'>('outfit');
  const [selectedItems, setSelectedItems] = useState<any[]>([]);
  const [onlineUrl, setOnlineUrl] = useState('');
  const [resultUri, setResultUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Free In-App Live Camera Mirror state
  const [liveMirrorOpen, setLiveMirrorOpen] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [overlayScale, setOverlayScale] = useState(1);

  const pickPersonPhoto = async (fromCamera = false) => {
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Camera permission is needed to take your photo.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        quality: 0.75,
        base64: true,
      });
      const asset = res.canceled ? null : res.assets[0];
      if (asset?.uri) {
        setPersonUri(asset.uri);
        setPersonBase64(asset.base64 || null);
        setResultUri(null);
      }
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.75,
      base64: true,
    });
    const asset = res.canceled ? null : res.assets[0];
    if (asset?.uri) {
      setPersonUri(asset.uri);
      setPersonBase64(asset.base64 || null);
      setResultUri(null);
    }
  };

  const toggleGarment = (item: any) => {
    if (tryOnMode === 'single') {
      setSelectedItems([item]);
      return;
    }
    setSelectedItems((prev) => {
      if (prev.some((x) => x.id === item.id)) {
        return prev.filter((x) => x.id !== item.id);
      }
      const g = groupOf(item.category || '');
      const filtered = g !== 'other' ? prev.filter((x) => groupOf(x.category || '') !== g) : prev;
      return [...filtered, item].slice(0, 3);
    });
  };

  const runPhotoTryOn = async () => {
    const urls =
      tryOnMode === 'online'
        ? onlineUrl.trim()
          ? [onlineUrl.trim()]
          : []
        : selectedItems.map((g) => g.imageUrl).filter(Boolean);

    if ((!personUri && !personBase64) || urls.length === 0) {
      Alert.alert(
        'Missing Input',
        tryOnMode === 'online'
          ? 'Upload your photo and paste an online clothing image URL first.'
          : 'Upload your photo and select 1 or more wardrobe items first.',
      );
      return;
    }

    setLoading(true);
    try {
      const token = await getAccessToken();
      const cleanBaseUrl = API_BASE_URL.trim().replace(/\/+$/, '');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const payload = {
        person_base64: personBase64 || null,
        person_uri: personUri ? normalizeUri(personUri) : null,
        garment_urls: urls,
        mode: tryOnMode,
      };

<<<<<<< HEAD
      const resp = await fetch(`${cleanBaseUrl}/try-on/photo`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
=======
      const dataUri = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${cleanBaseUrl}/try-on/photo`);
        xhr.responseType = 'arraybuffer';
        xhr.timeout = 180000;
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const b64 = arrayBufferToBase64(xhr.response as ArrayBuffer);
            resolve(`data:image/jpeg;base64,${b64}`);
          } else {
            let msg = `Try-on failed (${xhr.status})`;
            try {
              const dec = new TextDecoder().decode(xhr.response as ArrayBuffer);
              const parsed = JSON.parse(dec);
              if (parsed?.detail) msg = String(parsed.detail);
            } catch {
              // ignore decode error
            }
            reject(new Error(msg));
          }
        };
        xhr.onerror = () => reject(new Error(`Cannot reach ${cleanBaseUrl}. Make sure the API server is running.`));
        xhr.ontimeout = () => reject(new Error('Try-on timed out. Please try again.'));
        xhr.send(form);
>>>>>>> f6104ea (UI redesigned)
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.detail || `Try-on failed (${resp.status})`);
      }

      if (data?.image_base64) {
        const cleanB64 = String(data.image_base64).replace(/^data:image\/\w+;base64,/, '');
        setResultUri(`data:image/jpeg;base64,${cleanB64}`);
      } else if (data?.image_url) {
        setResultUri(String(data.image_url));
      } else {
        throw new Error('Server did not return a try-on image.');
      }
    } catch (e) {
      Alert.alert('Try-On Failed', e instanceof Error ? e.message : 'Could not generate try-on preview.');
    } finally {
      setLoading(false);
    }
  };

  const toggleLiveMirror = async () => {
    if (liveMirrorOpen) {
      setLiveMirrorOpen(false);
      return;
    }
    if (Platform.OS === 'web') {
      Alert.alert(
        'Camera Preview',
        'Live camera stream works on Android/iOS Expo Go. On Web, use Photo Try-On above.',
      );
      return;
    }
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert('Camera Permission Needed', 'Allow camera access to use the free Live Camera Mirror.');
        return;
      }
    }
    setLiveMirrorOpen(true);
  };

  const selectedIds = new Set(selectedItems.map((x) => x.id));

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
<<<<<<< HEAD
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      <Text style={[styles.title, { color: colors.text }]}>Virtual Try-On</Text>

      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.btn, { flex: 1, backgroundColor: colors.accent }]}
          onPress={() => pickPersonPhoto(true)}
        >
          <Text style={[styles.btnText, { color: colors.onAccent }]}>Take My Photo</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.btn,
            { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
          ]}
          onPress={() => pickPersonPhoto(false)}
        >
          <Text style={[styles.btnText, { color: colors.text }]}>
            {personUri ? 'Change Photo' : 'Gallery Photo'}
          </Text>
        </TouchableOpacity>
      </View>

      {personUri && <Image source={{ uri: personUri }} style={styles.preview} />}

      {/* Mode Toggle: Complete Outfit | Single Item | Online URL */}
      <View style={styles.row}>
        {(
          [
            { key: 'outfit', label: 'Complete Outfit' },
            { key: 'single', label: 'Single Item' },
            { key: 'online', label: 'Online URL' },
          ] as const
        ).map((m) => {
          const active = tryOnMode === m.key;
          return (
            <TouchableOpacity
              key={m.key}
              style={[
                styles.tab,
                {
                  backgroundColor: active ? colors.accent : colors.surface,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
              onPress={() => {
                setTryOnMode(m.key);
                if (m.key === 'single' && selectedItems.length > 1) {
                  setSelectedItems([selectedItems[0]]);
                }
              }}
            >
              <Text style={[styles.tabText, { color: active ? colors.onAccent : colors.text }]}>
                {m.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {tryOnMode !== 'online' ? (
        wardrobeItems.length === 0 ? (
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            No wardrobe items yet. Add clothes first or switch to Online URL.
          </Text>
        ) : (
          <View>
            <Text style={[styles.hint, { color: colors.textMuted }]}>
              {tryOnMode === 'outfit'
                ? `Tap items to build an outfit (${selectedItems.length}/3 selected${
                    selectedItems.length ? ': ' + selectedItems.map((i) => i.category).join(' + ') : ''
                  })`
                : `Select 1 item${selectedItems[0] ? ': ' + selectedItems[0].category : ''}`}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {wardrobeItems.map((g) => {
                const isSelected = selectedIds.has(g.id);
                return (
                  <TouchableOpacity
                    key={g.id}
                    onPress={() => toggleGarment(g)}
                    style={[
                      styles.thumbWrap,
                      {
                        borderColor: isSelected ? colors.accent : 'transparent',
                        backgroundColor: colors.surface,
                      },
                    ]}
                  >
                    <Image source={{ uri: g.imageUrl }} style={styles.thumb} />
                    <Text style={[styles.thumbLabel, { color: colors.text }]} numberOfLines={1}>
                      {g.category}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )
      ) : (
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          placeholder="Paste online clothing image URL (https://...)"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          value={onlineUrl}
          onChangeText={setOnlineUrl}
        />
      )}

      <TouchableOpacity
        style={[styles.btn, { backgroundColor: colors.accent }]}
        onPress={runPhotoTryOn}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={colors.onAccent} />
=======
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}>
      {/* Step 1: Your Photo */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.kicker, { color: colors.textMuted }]}>STEP 1 · YOUR PORTRAIT</Text>
        {personUri ? (
          <View style={[styles.previewStage, { backgroundColor: colors.studioTile }]}>
            <Image source={{ uri: personUri }} style={styles.preview} resizeMode="cover" />
          </View>
>>>>>>> f6104ea (UI redesigned)
        ) : (
          <View style={[styles.emptyPhoto, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
            <Ionicons name="person-circle-outline" size={34} color={colors.textMuted} />
            <Text style={[Typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
              Stand straight in clear lighting for the best try-on fit
            </Text>
          </View>
        )}

<<<<<<< HEAD
      <TouchableOpacity
        style={[styles.proBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
        onPress={toggleLiveMirror}
      >
        <Text style={[styles.proText, { color: colors.accent }]}>
          {liveMirrorOpen ? 'Close Live Camera Mirror' : 'Live Camera Mirror (Free In-App)'}
        </Text>
      </TouchableOpacity>

      {liveMirrorOpen && Platform.OS !== 'web' && (
        <View style={[styles.mirrorBox, { borderColor: colors.border }]}>
          <CameraView style={styles.camera} facing={facing} />
          {selectedItems.map((item, idx) => (
            <DraggableGarmentOverlay
              key={item.id || idx}
              item={item}
              scale={overlayScale}
              initialOffset={{ x: 0, y: idx === 0 ? -35 : 55 }}
            />
          ))}
          <View style={styles.mirrorControls}>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
            >
              <Text style={styles.smallBtnText}>Flip Cam</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setOverlayScale((s) => Math.max(0.5, +(s - 0.15).toFixed(2)))}
            >
              <Text style={styles.smallBtnText}>Size -</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setOverlayScale((s) => Math.min(2.2, +(s + 0.15).toFixed(2)))}
            >
              <Text style={styles.smallBtnText}>Size +</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {resultUri && (
        <View style={{ marginTop: 16 }}>
          <Text style={[styles.subtitle, { color: colors.text }]}>Try-On Result</Text>
          <Image source={{ uri: resultUri }} style={styles.resultImg} />
=======
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Button title="Take Photo" icon="camera-outline" compact onPress={() => pickPersonPhoto(true)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              title={personUri ? 'Change Photo' : 'Gallery'}
              icon="images-outline"
              variant="secondary"
              compact
              onPress={() => pickPersonPhoto(false)}
            />
          </View>
>>>>>>> f6104ea (UI redesigned)
        </View>
      </View>

      {/* Step 2: Choose Clothes */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.kicker, { color: colors.textMuted }]}>STEP 2 · CHOOSE PIECES</Text>

        <SegmentedControl
          value={tryOnMode}
          onChange={(m) => {
            setTryOnMode(m);
            if (m === 'single' && selectedItems.length > 1) {
              setSelectedItems([selectedItems[0]]);
            }
          }}
          options={[
            { value: 'outfit', label: 'Full Outfit' },
            { value: 'single', label: 'Single Item' },
            { value: 'online', label: 'Online URL' },
          ]}
        />

        {tryOnMode !== 'online' ? (
          wardrobeItems.length === 0 ? (
            <Text style={[Typography.body, { color: colors.textMuted }]}>
              No wardrobe items yet. Add clothes first or switch to Online URL.
            </Text>
          ) : (
            <View style={{ gap: Spacing.sm }}>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>
                {tryOnMode === 'outfit'
                  ? `Tap items to build an outfit (${selectedItems.length}/3 selected${
                      selectedItems.length ? ': ' + selectedItems.map((i) => i.category).join(' + ') : ''
                    })`
                  : `Select 1 piece${selectedItems[0] ? ': ' + selectedItems[0].category : ''}`}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbScroll}>
                {wardrobeItems.map((g) => {
                  const isSelected = selectedIds.has(g.id);
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => toggleGarment(g)}
                      style={[
                        styles.thumbWrap,
                        {
                          borderColor: isSelected ? colors.accent : colors.border,
                          backgroundColor: isSelected ? colors.limeSoft : colors.surface,
                        },
                      ]}>
                      <View style={[styles.thumbStage, { backgroundColor: colors.studioTile }]}>
                        <Image source={{ uri: g.imageUrl }} style={styles.thumb} resizeMode="contain" />
                        {isSelected ? (
                          <View style={[styles.checkDot, { backgroundColor: colors.accent }]}>
                            <Ionicons name="checkmark" size={11} color={colors.onAccent} />
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.thumbLabel, { color: colors.text }]} numberOfLines={1}>
                        {g.category}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )
        ) : (
          <TextInput
            style={[
              styles.input,
              Typography.body,
              { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
            ]}
            placeholder="Paste online clothing image URL (https://...)"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            value={onlineUrl}
            onChangeText={setOnlineUrl}
          />
        )}
      </View>

      <Button
        title={
          loading
            ? 'Generating preview...'
            : tryOnMode === 'outfit' && selectedItems.length > 1
            ? `Try On Complete Outfit (${selectedItems.length} items)`
            : 'Try On Now (Free)'
        }
        icon="sparkles"
        variant="lime"
        loading={loading}
        onPress={runPhotoTryOn}
      />

      {loading ? (
        <View style={styles.loadingHint}>
          <ActivityIndicator size="small" color={colors.textMuted} />
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            Rendering your virtual try-on look...
          </Text>
        </View>
      ) : null}

      {resultUri ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.kicker, { color: colors.textMuted }]}>TRY-ON RESULT</Text>
          <Image source={{ uri: resultUri }} style={styles.resultImg} resizeMode="cover" />
        </View>
      ) : null}

      <Pressable
        onPress={openLiveDemo}
        style={[styles.liveCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.liveIcon, { backgroundColor: colors.studioTile }]}>
          <Ionicons name="videocam-outline" size={18} color={colors.text} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.label, { color: colors.text }]}>Live Camera Mirror</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>Web Demo / Pro real-time preview</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxl },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  row: { flexDirection: 'row', gap: Spacing.sm },
  previewStage: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  preview: { width: '100%', height: 240 },
  emptyPhoto: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  thumbScroll: { gap: Spacing.sm },
  thumbWrap: {
    borderWidth: 1.5,
    borderRadius: Radius.md,
    padding: 5,
    alignItems: 'center',
    width: 92,
    gap: 5,
  },
  thumbStage: {
    width: 80,
    height: 86,
    borderRadius: Radius.sm,
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumb: { width: '100%', height: '100%' },
  checkDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbLabel: { fontSize: 11, fontWeight: '600', textTransform: 'capitalize' },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 46,
  },
  loadingHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  resultImg: {
    width: '100%',
    height: 380,
    borderRadius: Radius.lg,
  },
  liveCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  liveIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
<<<<<<< HEAD
  thumb: { width: 70, height: 70, borderRadius: 8 },
  thumbLabel: { fontSize: 11, fontWeight: '600', marginTop: 4, textTransform: 'capitalize' },
  mirrorBox: {
    marginTop: 12,
    height: 360,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  camera: {
    ...StyleSheet.absoluteFillObject,
  },
  overlayItem: {
    position: 'absolute',
    width: 150,
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayImg: {
    width: '100%',
    height: '100%',
    opacity: 0.92,
  },
  mirrorControls: {
    position: 'absolute',
    bottom: 10,
    flexDirection: 'row',
    gap: 8,
  },
  smallBtn: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});
=======
});
>>>>>>> f6104ea (UI redesigned)
