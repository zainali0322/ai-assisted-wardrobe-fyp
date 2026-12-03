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

export default function TryOnScreen({ wardrobeItems = [] }: { wardrobeItems: any[] }) {
  const [personUri, setPersonUri] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<'wardrobe' | 'online'>('wardrobe');
  const [selectedWardrobeUrl, setSelectedWardrobeUrl] = useState<string | null>(null);
  const [onlineUrl, setOnlineUrl] = useState('');
  const [resultUri, setResultUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pickPersonPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPersonUri(res.assets[0].uri);
      setResultUri(null);
    }
  };

  const runPhotoTryOn = async () => {
    const garmentUrl = sourceMode === 'wardrobe' ? selectedWardrobeUrl : onlineUrl.trim();
    if (!personUri || !garmentUrl) {
      Alert.alert('Missing Input', 'Select your photo and a wardrobe or online garment first.');
      return;
    }

    setLoading(true);
    try {
      const cleanBaseUrl = API_BASE_URL.trim().replace(/\/+$/, '');
      const form = new FormData();
      form.append('person_image', {
        uri: personUri,
        name: 'person.jpg',
        type: 'image/jpeg',
      } as any);
      form.append('garment_url', garmentUrl);

      const resp = await fetch(`${cleanBaseUrl}/try-on/photo`, {
        method: 'POST',
        body: form,
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        Alert.alert('Try-On Failed', err.detail || 'Could not generate try-on preview.');
        return;
      }

      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onloadend = () => setResultUri(reader.result as string);
      reader.readAsDataURL(blob);
    } finally {
      setLoading(false);
    }
  };

  const openLiveDemo = async () => {
    const cleanBaseUrl = API_BASE_URL.trim().replace(/\/+$/, '');
    const resp = await fetch(`${cleanBaseUrl}/try-on/decart-token`, { method: 'POST' });
    if (!resp.ok) {
      Alert.alert(
        'Live Camera Try-On (Pro / Web Demo)',
        'Real-time camera try-on runs in our Web Demo / Pro tier. Photo Try-On above is 100% free!'
      );
      return;
    }
    Alert.alert('Live Session Ready', 'Decart live session token minted.');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={styles.title}>Virtual Try-On</Text>

      <TouchableOpacity style={styles.btn} onPress={pickPersonPhoto}>
        <Text style={styles.btnText}>{personUri ? 'Change My Photo' : '1. Upload Your Photo'}</Text>
      </TouchableOpacity>
      {personUri && <Image source={{ uri: personUri }} style={styles.preview} />}

      {/* Source Toggle: Wardrobe vs Online Store URL */}
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.tab, sourceMode === 'wardrobe' && styles.tabActive]}
          onPress={() => setSourceMode('wardrobe')}
        >
          <Text style={[styles.tabText, sourceMode === 'wardrobe' && styles.tabTextActive]}>
            My Wardrobe
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, sourceMode === 'online' && styles.tabActive]}
          onPress={() => setSourceMode('online')}
        >
          <Text style={[styles.tabText, sourceMode === 'online' && styles.tabTextActive]}>
            Online Store URL
          </Text>
        </TouchableOpacity>
      </View>

      {sourceMode === 'wardrobe' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {wardrobeItems.map((g) => (
            <TouchableOpacity
              key={g.id}
              onPress={() => setSelectedWardrobeUrl(g.imageUrl)}
              style={[
                styles.thumbWrap,
                selectedWardrobeUrl === g.imageUrl && styles.thumbSelected,
              ]}
            >
              <Image source={{ uri: g.imageUrl }} style={styles.thumb} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : (
        <TextInput
          style={styles.input}
          placeholder="Paste online clothing image URL (https://...)"
          autoCapitalize="none"
          value={onlineUrl}
          onChangeText={setOnlineUrl}
        />
      )}

      <TouchableOpacity style={styles.btn} onPress={runPhotoTryOn} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnText}>Try On Now (Free)</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.proBtn} onPress={openLiveDemo}>
        <Text style={styles.proText}>Live Camera Mirror (Web Demo / Pro)</Text>
      </TouchableOpacity>

      {resultUri && (
        <View style={{ marginTop: 16 }}>
          <Text style={styles.subtitle}>Try-On Result</Text>
          <Image source={{ uri: resultUri }} style={styles.resultImg} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  subtitle: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    alignItems: 'center',
  },
  tabActive: { backgroundColor: '#111827', borderColor: '#111827' },
  tabText: { fontWeight: '600', color: '#374151' },
  tabTextActive: { color: '#fff' },
  btn: {
    backgroundColor: '#111827',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 10,
  },
  btnText: { color: '#fff', fontWeight: '700' },
  proBtn: {
    borderWidth: 1,
    borderColor: '#6366f1',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  proText: { color: '#4f46e5', fontWeight: '700' },
  preview: { width: '100%', height: 220, borderRadius: 12, marginBottom: 12 },
  resultImg: { width: '100%', height: 340, borderRadius: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  thumbWrap: {
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 10,
    marginRight: 8,
    padding: 2,
  },
  thumbSelected: { borderColor: '#111827' },
  thumb: { width: 70, height: 70, borderRadius: 8 },
});