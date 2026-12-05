import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  StyleSheet,
  PanResponder,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';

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

      const resp = await fetch(`${cleanBaseUrl}/try-on/photo`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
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
        ) : (
          <Text style={[styles.btnText, { color: colors.onAccent }]}>
            {tryOnMode === 'outfit' && selectedItems.length > 1
              ? `Try On Complete Outfit (${selectedItems.length} items)`
              : 'Try On Now (Free)'}
          </Text>
        )}
      </TouchableOpacity>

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
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 12 },
  subtitle: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  hint: { fontSize: 12, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  tabText: { fontWeight: '600', fontSize: 12 },
  btn: {
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  btnText: { fontWeight: '700' },
  proBtn: {
    borderWidth: 1,
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  proText: { fontWeight: '700' },
  preview: { width: '100%', height: 220, borderRadius: 12, marginBottom: 12 },
  resultImg: { width: '100%', height: 360, borderRadius: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  thumbWrap: {
    borderWidth: 2,
    borderRadius: 10,
    marginRight: 8,
    padding: 4,
    alignItems: 'center',
    width: 82,
  },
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