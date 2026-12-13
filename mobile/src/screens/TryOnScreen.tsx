import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import { TryOnResult } from '@/components/TryOnResult';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

import { API_BASE_URL } from '../config';
import { useTheme } from '../hooks/useTheme';
import { groupOf } from '../lib/categories';
import { getAccessToken } from '../lib/supabase';

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const TOP_SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const BOTTOM_SIZE_OPTIONS = ['28', '30', '32', '34', '36', '38'];

function sizeOptionsForCategory(category?: string): string[] {
  const grp = groupOf(category || '');
  if (grp === 'bottoms') return BOTTOM_SIZE_OPTIONS;
  if (grp === 'tops' || grp === 'outer' || grp === 'full') return TOP_SIZE_OPTIONS;
  return [];
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += BASE64_CHARS[(triple >> 18) & 63];
    out += BASE64_CHARS[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_CHARS[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? BASE64_CHARS[triple & 63] : '=';
  }
  return out;
}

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

function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (val: T) => void;
  options: { value: T; label: string }[];
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 6,
        backgroundColor: colors.background,
        padding: 4,
        borderRadius: Radius.pill,
        borderWidth: 1,
        borderColor: colors.border,
      }}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={{
              flex: 1,
              paddingVertical: 8,
              paddingHorizontal: 10,
              borderRadius: Radius.pill,
              alignItems: 'center',
              backgroundColor: active ? colors.accent : 'transparent',
            }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: active ? colors.onAccent : colors.textMuted,
              }}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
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
  const [base, setBase] = useState({ x: initialOffset.x, y: initialOffset.y });
  const [delta, setDelta] = useState({ x: 0, y: 0 });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderMove: (_, gesture) => {
          setDelta({ x: gesture.dx, y: gesture.dy });
        },
        onPanResponderRelease: (_, gesture) => {
          setBase((b) => ({ x: b.x + gesture.dx, y: b.y + gesture.dy }));
          setDelta({ x: 0, y: 0 });
        },
        onPanResponderTerminate: () => {
          setDelta({ x: 0, y: 0 });
        },
      }),
    [],
  );

  if (!item?.imageUrl) return null;

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.overlayItem,
        {
          transform: [
            { translateX: base.x + delta.x },
            { translateY: base.y + delta.y },
            { scale },
          ],
        },
      ]}>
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
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [onlineUrl, setOnlineUrl] = useState('');
  const [onlineSize, setOnlineSize] = useState<string>('');
  const [resultUri, setResultUri] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [liveMirrorOpen, setLiveMirrorOpen] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [overlayScale, setOverlayScale] = useState(1);

  const captureAsset = async (asset?: ImagePicker.ImagePickerAsset | null) => {
    if (!asset?.uri) return;
    setPersonUri(asset.uri);
    setResultUri(null);
    setFallbackNotice(null);
    if (asset.base64) {
      setPersonBase64(asset.base64);
      return;
    }
    try {
      const resp = await fetch(normalizeUri(asset.uri));
      const buf = await resp.arrayBuffer();
      setPersonBase64(arrayBufferToBase64(buf));
    } catch {
      setPersonBase64(null);
    }
  };

  const pickPersonPhoto = async (fromCamera = false) => {
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Camera permission is needed to take your photo.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ quality: 0.55, base64: true });
      await captureAsset(res.canceled ? null : res.assets[0]);
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.55,
      base64: true,
    });
    await captureAsset(res.canceled ? null : res.assets[0]);
  };

  const toggleGarment = (item: any) => {
    if (item?.size) {
      setSelectedSizes((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: item.size }));
    }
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

  const toggleSizeForItem = (itemId: string, size: string) => {
    setSelectedSizes((prev) => {
      if (prev[itemId] === size) {
        const next = { ...prev };
        delete next[itemId];
        return next;
      }
      return { ...prev, [itemId]: size };
    });
  };

  const runPhotoTryOn = async () => {
    const validSelected = selectedItems.filter((g) => Boolean(g.imageUrl));
    const urls =
      tryOnMode === 'online'
        ? onlineUrl.trim()
          ? [onlineUrl.trim()]
          : []
        : validSelected.map((g) => g.imageUrl);

    const categories =
      tryOnMode === 'online' ? [] : validSelected.map((g) => g.category || '');

    const sizes =
      tryOnMode === 'online'
        ? [onlineSize || null]
        : validSelected.map((g) => selectedSizes[g.id] || g.size || null);

    if (!personUri || urls.length === 0) {
      Alert.alert(
        'Missing Input',
        tryOnMode === 'online'
          ? 'Upload your photo and paste an online clothing image URL first.'
          : 'Upload your photo and select 1 or more wardrobe items first.',
      );
      return;
    }

    let b64 = personBase64;
    if (!b64) {
      try {
        const resp = await fetch(normalizeUri(personUri));
        const buf = await resp.arrayBuffer();
        b64 = arrayBufferToBase64(buf);
        setPersonBase64(b64);
      } catch {
        b64 = null;
      }
    }

    if (!b64) {
      Alert.alert('Photo Error', 'Could not read your portrait photo. Please select it again.');
      return;
    }

    setFallbackNotice(null);
    setLoading(true);
    try {
      const token = await getAccessToken();
      const cleanBaseUrl = API_BASE_URL.trim().replace(/\/+$/, '');
      const res = await fetch(`${cleanBaseUrl}/try-on/photo`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          person_base64: b64,
          person_uri: personUri,
          garment_urls: urls,
          garment_categories: categories,
          garment_sizes: sizes,
          mode: tryOnMode,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const detail =
          typeof data?.detail === 'string'
            ? data.detail
            : data?.detail
            ? JSON.stringify(data.detail)
            : `Try-on failed (${res.status})`;
        throw new Error(detail);
      }

      if (!data?.image_base64) {
        throw new Error('Server did not return a try-on image.');
      }

      setResultUri(`data:image/jpeg;base64,${data.image_base64}`);
    } catch (e) {
      const reason = e instanceof Error ? e.message : 'Server quota or network limit reached.';
      setFallbackNotice(
        `AI render is busy (${reason}). Showing an instant studio fit preview — tap "Try On Now (Free)" to retry.`,
      );
      setResultUri(personUri);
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
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}>
      <View style={[styles.headerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>DAILY DRESS ME STUDIO</Text>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Virtual Try-On</Text>
        <Text style={[styles.headerSub, { color: colors.textMuted }]}>
          Preview a single piece or full outfit on your portrait or test with the live mirror.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>STEP 1 · YOUR PORTRAIT</Text>
        {personUri ? (
          <View style={[styles.previewStage, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
            <Image source={{ uri: personUri }} style={styles.preview} resizeMode="cover" />
          </View>
        ) : (
          <View style={[styles.emptyPhoto, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
            <View style={[styles.emptyIconBadge, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
              <Ionicons name="person-outline" size={24} color={colors.text} />
            </View>
            <Text style={[Typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
              Stand straight in clear lighting for the best try-on fit
            </Text>
          </View>
        )}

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
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>STEP 2 · CHOOSE PIECES & SIZE</Text>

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
                  const chosenSz = selectedSizes[g.id];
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
                        {chosenSz ? ` (${chosenSz})` : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {selectedItems.map((item) => {
                const opts = sizeOptionsForCategory(item.category);
                if (opts.length === 0) return null;
                const currentSize = selectedSizes[item.id] || '';
                return (
                  <View
                    key={`size-${item.id}`}
                    style={[
                      styles.sizePickerBox,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}>
                    <View style={styles.sizeHeaderRow}>
                      <Text style={[Typography.label, { color: colors.text, textTransform: 'capitalize' }]}>
                        {item.category} Size
                      </Text>
                      <Text style={[Typography.caption, { color: colors.textMuted }]}>
                        {currentSize ? `Selected: ${currentSize}` : 'Optional (uses saved fit)'}
                      </Text>
                    </View>
                    <View style={styles.sizeChipRow}>
                      {opts.map((sz) => {
                        const active = currentSize === sz;
                        return (
                          <Pressable
                            key={sz}
                            onPress={() => toggleSizeForItem(item.id, sz)}
                            style={[
                              styles.sizeChip,
                              {
                                backgroundColor: active ? colors.accent : colors.surface,
                                borderColor: active ? colors.accent : colors.border,
                              },
                            ]}>
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: active ? colors.onAccent : colors.text,
                              }}>
                              {sz}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          )
        ) : (
          <View style={{ gap: Spacing.sm }}>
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
            <View style={[styles.sizePickerBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>
                Garment Size (Optional)
              </Text>
              <View style={styles.sizeChipRow}>
                {[...TOP_SIZE_OPTIONS, '30', '32', '34'].map((sz) => {
                  const active = onlineSize === sz;
                  return (
                    <Pressable
                      key={sz}
                      onPress={() => setOnlineSize(active ? '' : sz)}
                      style={[
                        styles.sizeChip,
                        {
                          backgroundColor: active ? colors.accent : colors.surface,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? colors.onAccent : colors.text,
                        }}>
                        {sz}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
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
          <Text style={[styles.kicker, { color: colors.textMuted }]}>
            {fallbackNotice ? 'STUDIO PREVIEW (FALLBACK)' : 'TRY-ON RESULT'}
          </Text>
          {fallbackNotice ? (
            <Text style={[Typography.caption, { color: colors.warning }]}>{fallbackNotice}</Text>
          ) : null}
          <TryOnResult uri={resultUri} />
        </View>
      ) : null}

      <Pressable
        onPress={toggleLiveMirror}
        style={[styles.liveCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.liveIcon, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
          <Ionicons name="videocam-outline" size={18} color={colors.text} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.label, { color: colors.text }]}>
            {liveMirrorOpen ? 'Close Live Camera Mirror' : 'Live Camera Mirror (Free In-App)'}
          </Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            Drag and resize garments over live camera
          </Text>
        </View>
        <Ionicons name={liveMirrorOpen ? 'chevron-up' : 'chevron-forward'} size={18} color={colors.textMuted} />
      </Pressable>

      {liveMirrorOpen && Platform.OS !== 'web' && (
        <View style={[styles.mirrorBox, { borderColor: colors.border }]}>
          <CameraView style={StyleSheet.absoluteFill} facing={facing} />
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
              onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}>
              <Text style={styles.smallBtnText}>Flip Cam</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setOverlayScale((s) => Math.max(0.5, +(s - 0.15).toFixed(2)))}>
              <Text style={styles.smallBtnText}>Size -</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setOverlayScale((s) => Math.min(2.2, +(s + 0.15).toFixed(2)))}>
              <Text style={styles.smallBtnText}>Size +</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: Spacing.md + 2, gap: Spacing.md, paddingBottom: Spacing.xxl },
  headerCard: {
    borderRadius: Radius.xl + 4,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: 6,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  headerTitle: {
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md + 2,
    gap: Spacing.md,
  },
  row: { flexDirection: 'row', gap: Spacing.sm },
  previewStage: {
    borderRadius: Radius.lg,
    borderWidth: 1,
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
  emptyIconBadge: {
    width: 46,
    height: 46,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbScroll: { gap: Spacing.sm },
  thumbWrap: {
    borderWidth: 1.5,
    borderRadius: Radius.lg,
    padding: 5,
    alignItems: 'center',
    width: 96,
    gap: 5,
  },
  thumbStage: {
    width: 84,
    height: 90,
    borderRadius: Radius.md,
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
  thumbLabel: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  sizePickerBox: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.sm + 2,
    gap: 8,
  },
  sizeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sizeChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sizeChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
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
  liveCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  liveIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mirrorBox: {
    height: 360,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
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