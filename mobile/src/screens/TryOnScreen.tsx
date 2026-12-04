import React, { useState } from 'react';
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
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { API_BASE_URL } from '../config';
import { useTheme } from '../hooks/useTheme';
import { groupOf } from '../lib/categories';
import { getAccessToken } from '../lib/supabase';

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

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
  if (uri.startsWith('file://') || uri.startsWith('content://') || uri.startsWith('http')) {
    return uri;
  }
  return `file://${uri}`;
}

export default function TryOnScreen({ wardrobeItems = [] }: { wardrobeItems: any[] }) {
  const { colors } = useTheme();
  const [personUri, setPersonUri] = useState<string | null>(null);
  const [tryOnMode, setTryOnMode] = useState<'single' | 'outfit' | 'online'>('outfit');
  const [selectedItems, setSelectedItems] = useState<any[]>([]);
  const [onlineUrl, setOnlineUrl] = useState('');
  const [resultUri, setResultUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pickPersonPhoto = async (fromCamera = false) => {
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Camera permission is needed to take your photo.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ quality: 0.85 });
      if (!res.canceled && res.assets[0]?.uri) {
        setPersonUri(res.assets[0].uri);
        setResultUri(null);
      }
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPersonUri(res.assets[0].uri);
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
      // In Complete Outfit mode, replace any existing item from the same group (e.g. another top or bottom)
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

    if (!personUri || urls.length === 0) {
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
      const normalized = normalizeUri(personUri);
      const filename = normalized.split('/').pop() || 'person.jpg';
      const mime = filename.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

      const form = new FormData();
      form.append('person_image', {
        uri: normalized,
        name: filename,
        type: mime,
      } as any);
      if (urls.length === 1) {
        form.append('garment_url', urls[0]);
      } else {
        form.append('garment_urls', JSON.stringify(urls));
      }

      const dataUri = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${cleanBaseUrl}/try-on/photo`);
        xhr.responseType = 'arraybuffer';
        xhr.timeout = 180000; // HF Kolors can take up to ~60s per garment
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
      });

      setResultUri(dataUri);
    } catch (e) {
      Alert.alert('Try-On Failed', e instanceof Error ? e.message : 'Could not generate try-on preview.');
    } finally {
      setLoading(false);
    }
  };

  const openLiveDemo = async () => {
    try {
      const token = await getAccessToken();
      const cleanBaseUrl = API_BASE_URL.trim().replace(/\/+$/, '');
      const resp = await fetch(`${cleanBaseUrl}/try-on/decart-token`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) {
        Alert.alert(
          'Live Camera Try-On (Pro / Web Demo)',
          'Real-time camera try-on needs a Decart API key (Pro / Web Demo). Photo Try-On above is 100% free!',
        );
        return;
      }
      Alert.alert('Live Session Ready', 'Decart live session token minted.');
    } catch {
      Alert.alert('Live Camera Try-On', 'Could not reach server right now.');
    }
  };

  const selectedIds = new Set(selectedItems.map((x) => x.id));

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={[styles.title, { color: colors.text }]}>Virtual Try-On</Text>

      <View style={styles.row}>
        <TouchableOpacity style={[styles.btn, { flex: 1, backgroundColor: colors.accent }]} onPress={() => pickPersonPhoto(true)}>
          <Text style={[styles.btnText, { color: colors.onAccent }]}>Take My Photo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]} onPress={() => pickPersonPhoto(false)}>
          <Text style={[styles.btnText, { color: colors.text }]}>{personUri ? 'Change Photo' : 'Gallery Photo'}</Text>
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
                { backgroundColor: active ? colors.accent : colors.surface, borderColor: active ? colors.accent : colors.border },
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
                ? `Tap items to build an outfit (${selectedItems.length}/3 selected${selectedItems.length ? ': ' + selectedItems.map((i) => i.category).join(' + ') : ''})`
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
                      { borderColor: isSelected ? colors.accent : 'transparent', backgroundColor: colors.surface },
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
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          placeholder="Paste online clothing image URL (https://...)"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          value={onlineUrl}
          onChangeText={setOnlineUrl}
        />
      )}

      <TouchableOpacity style={[styles.btn, { backgroundColor: colors.accent }]} onPress={runPhotoTryOn} disabled={loading}>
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

      <TouchableOpacity style={[styles.proBtn, { borderColor: colors.border, backgroundColor: colors.surface }]} onPress={openLiveDemo}>
        <Text style={[styles.proText, { color: colors.accent }]}>Live Camera Mirror (Web Demo / Pro)</Text>
      </TouchableOpacity>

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
});
