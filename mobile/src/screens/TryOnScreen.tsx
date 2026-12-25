import { Ionicons } from '@/components/Icon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import { useRouter, type Href } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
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

import {
  estimateMeasurements,
  getMeasurements,
  saveMeasurements,
  validateVtonPerson,
  type MeasurementsPayload,
} from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import { ModelSilhouette } from '@/components/BrandRefreshLogo';
import { Button } from '@/components/Button';
import { useSettings } from '@/state/SettingsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

import { API_BASE_URL } from '../config';
import { useTheme } from '../hooks/useTheme';
import { groupOf } from '../lib/categories';
import { getAccessToken } from '../lib/supabase';

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const TOP_SIZE_CHIPS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const BOTTOM_SIZE_CHIPS = ['28', '30', '32', '34', '36', '38'];
const FOOTWEAR_SIZE_CHIPS = ['39', '40', '41', '42', '43', '44', '45', '46'];

const TOP_CHEST_BANDS: Record<string, [number, number]> = {
  XS: [76, 84],
  S: [84, 92],
  M: [92, 100],
  L: [100, 108],
  XL: [108, 116],
  XXL: [116, 124],
};

const BOTTOM_WAIST_BANDS: Record<string, [number, number]> = {
  '28': [70, 74],
  '30': [75, 79],
  '32': [80, 84],
  '34': [85, 89],
  '36': [90, 94],
  '38': [95, 99],
  XS: [64, 72],
  S: [72, 80],
  M: [80, 88],
  L: [88, 96],
  XL: [96, 104],
  XXL: [104, 112],
};

const FOOTWEAR_SIZE_BANDS: Record<string, [number, number]> = {
  '39': [24.5, 25.0],
  '40': [25.0, 25.5],
  '41': [25.5, 26.0],
  '42': [26.0, 26.5],
  '43': [26.5, 27.0],
  '44': [27.0, 27.5],
  '45': [27.5, 28.0],
  '46': [28.0, 28.5],
};

function isFootwearCategory(cat: string): boolean {
  const c = (cat || '').toLowerCase();
  return [
    'shoe',
    'sneaker',
    'sandal',
    'heel',
    'boot',
    'loafer',
    'slipper',
    'khussa',
    'footwear',
    'chappal',
  ].some((w) => c.includes(w));
}

function isBottomCategory(cat: string): boolean {
  if (isFootwearCategory(cat)) return false;
  const c = (cat || '').toLowerCase();
  return [
    'pant',
    'pants',
    'trouser',
    'jeans',
    'chinos',
    'chino',
    'skirt',
    'jogger',
    'short',
    'cargo',
    'legging',
    'palazzo',
  ].some((w) => c.includes(w));
}

function sizeOptionsForCategory(cat: string): string[] {
  if (isFootwearCategory(cat)) return FOOTWEAR_SIZE_CHIPS;
  if (!cat) return [...TOP_SIZE_CHIPS, '28', '30', '32', '34', '36'];
  return isBottomCategory(cat) ? BOTTOM_SIZE_CHIPS : TOP_SIZE_CHIPS;
}

type FitComparison = {
  fit: string;
  label: string;
  tone: 'good' | 'warn' | 'neutral';
  message: string;
};

function compareSizeWithProfile(
  category: string,
  size: string | undefined,
  profile: Partial<MeasurementsPayload> | null,
): FitComparison {
  const cleanSize = (size || '').trim().toUpperCase();

  if (isFootwearCategory(category)) {
    if (!cleanSize) {
      return {
        fit: 'unselected',
        label: 'Select shoe size',
        tone: 'neutral',
        message: 'Pick your shoe number (EU 39–46). Fit brand aur last shape pe depend karta hai.',
      };
    }
    const band = FOOTWEAR_SIZE_BANDS[cleanSize];
    const footCm = (profile as any)?.foot_length_cm ?? null;
    if (band && footCm != null) {
      const [low, high] = band;
      if (footCm > high) {
        return {
          fit: 'likely_tight',
          label: 'Likely Tight',
          tone: 'warn',
          message: `EU ${cleanSize} (${low}–${high} cm) vs your foot (${footCm} cm) → may feel tight.`,
        };
      }
      if (footCm < low) {
        return {
          fit: 'likely_loose',
          label: 'Likely Loose',
          tone: 'warn',
          message: `EU ${cleanSize} (${low}–${high} cm) vs your foot (${footCm} cm) → may feel loose.`,
        };
      }
      return {
        fit: 'good_fit',
        label: 'Good Fit',
        tone: 'good',
        message: `EU ${cleanSize} (${low}–${high} cm) matches your foot (${footCm} cm).`,
      };
    }
    return {
      fit: 'footwear',
      label: `EU ${cleanSize}`,
      tone: 'neutral',
      message: `Shoe size EU ${cleanSize} selected. Exact fit brand ke hisaab se vary karta hai.`,
    };
  }

  if (!cleanSize) {
    return {
      fit: 'unselected',
      label: 'Select size',
      tone: 'neutral',
      message: 'Pick this garment size to compare against your body measurements.',
    };
  }

  const bottom = isBottomCategory(category) || /^\d+$/.test(cleanSize);
  if (bottom) {
    const band = BOTTOM_WAIST_BANDS[cleanSize];
    const waistCm = profile?.waist_cm ?? null;
    if (band && waistCm != null) {
      const [low, high] = band;
      if (waistCm > high + 2) {
        return {
          fit: 'likely_tight',
          label: 'Likely Tight',
          tone: 'warn',
          message: `Size ${cleanSize} (${low}–${high} cm) vs your waist (${waistCm} cm) → may feel tight.`,
        };
      }
      if (waistCm < low - 2) {
        return {
          fit: 'likely_loose',
          label: 'Likely Loose',
          tone: 'warn',
          message: `Size ${cleanSize} (${low}–${high} cm) vs your waist (${waistCm} cm) → may feel loose.`,
        };
      }
      return {
        fit: 'good_fit',
        label: 'Good Fit',
        tone: 'good',
        message: `Size ${cleanSize} (${low}–${high} cm) matches your waist (${waistCm} cm).`,
      };
    }
    return {
      fit: 'no_measurement',
      label: `Size ${cleanSize}`,
      tone: 'neutral',
      message: band
        ? `Size ${cleanSize} (${band[0]}–${band[1]} cm waist). Add your waist in Measurements for exact fit check.`
        : `Selected size ${cleanSize}.`,
    };
  }

  const band = TOP_CHEST_BANDS[cleanSize];
  const chestCm = profile?.chest_cm ?? null;
  if (band && chestCm != null) {
    const [low, high] = band;
    if (chestCm > high + 2) {
      return {
        fit: 'likely_tight',
        label: 'Likely Tight',
        tone: 'warn',
        message: `Size ${cleanSize} (${low}–${high} cm) vs your chest (${chestCm} cm) → may feel tight.`,
      };
    }
    if (chestCm < low - 2) {
      return {
        fit: 'likely_loose',
        label: 'Likely Loose',
        tone: 'warn',
        message: `Size ${cleanSize} (${low}–${high} cm) vs your chest (${chestCm} cm) → may feel loose.`,
      };
    }
    return {
      fit: 'good_fit',
      label: 'Good Fit',
      tone: 'good',
      message: `Size ${cleanSize} (${low}–${high} cm) matches your chest (${chestCm} cm).`,
    };
  }
  return {
    fit: 'no_measurement',
    label: `Size ${cleanSize}`,
    tone: 'neutral',
    message: band
      ? `Size ${cleanSize} (${band[0]}–${band[1]} cm chest). Add your chest in Measurements for exact fit check.`
      : `Selected size ${cleanSize}.`,
  };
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

export default function TryOnScreen({
  wardrobeItems = [],
  initialSelectedIds = [],
}: {
  wardrobeItems: any[];
  initialSelectedIds?: string[];
}) {
  const { colors } = useTheme();
  const { userId } = useAuth();
  const { gender } = useSettings();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();

  const [personUri, setPersonUri] = useState<string | null>(null);
  const [personBase64, setPersonBase64] = useState<string | null>(null);
  const [tryOnMode, setTryOnMode] = useState<'single' | 'outfit' | 'online'>('outfit');
  const [selectedItems, setSelectedItems] = useState<any[]>([]);
  const [showAllCloset, setShowAllCloset] = useState(initialSelectedIds.length === 0);
  const [itemSizes, setItemSizes] = useState<Record<string, string>>({});
  const [onlineSize, setOnlineSize] = useState<string>('');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [profile, setProfile] = useState<Partial<MeasurementsPayload> | null>(null);
  const [autoMeasureNote, setAutoMeasureNote] = useState<string | null>(null);
  const [sizePromptOpen, setSizePromptOpen] = useState(false);
  const [fitNotes, setFitNotes] = useState<
    { category?: string; normalized_size?: string; message?: string; fit?: string }[]
  >([]);
  const [resultUri, setResultUri] = useState<string | null>(null);
  const [resultBase64, setResultBase64] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'share' | null>(null);

  const [liveMirrorOpen, setLiveMirrorOpen] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [overlayScale, setOverlayScale] = useState(1);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const clearPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearPolling();
    };
  }, []);

  const defaultPhotoPath = `${(FileSystem as any).documentDirectory || ''}vton_default_${userId || 'local'}.jpg`;

  useEffect(() => {
    const cacheKey = `measurements:${userId || 'local'}`;
    (async () => {
      try {
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) setProfile(JSON.parse(cached));
      } catch {
        // ignore cache error
      }
      try {
        const remote = await getMeasurements();
        if (remote) setProfile(remote);
      } catch {
        // offline or not saved yet
      }
      // Load 1-time saved default full-body VTON photo if present
      try {
        if (defaultPhotoPath) {
          const info = await FileSystem.getInfoAsync(defaultPhotoPath);
          if (info.exists) {
            setPersonUri(defaultPhotoPath);
            const b64 = await FileSystem.readAsStringAsync(defaultPhotoPath, {
              encoding: (FileSystem as any).EncodingType?.Base64 ?? 'base64',
            });
            if (b64) setPersonBase64(b64);
          }
        }
      } catch {
        // ignore missing saved photo
      }
    })();
  }, [userId, defaultPhotoPath]);

  const captureAsset = async (asset?: ImagePicker.ImagePickerAsset | null, fromCamera = false) => {
    if (!asset?.uri) return;
    clearPolling();
    setPersonUri(asset.uri);
    setResultUri(null);
    setResultBase64(null);
    setFallbackNotice(null);
    setErrorText(null);

    let b64 = asset.base64 ?? null;
    if (!b64) {
      try {
        const resp = await fetch(normalizeUri(asset.uri));
        const buf = await resp.arrayBuffer();
        b64 = arrayBufferToBase64(buf);
      } catch {
        b64 = null;
      }
    }
    setPersonBase64(b64);

    // Validate full-body & no 2nd outer layer (chaddar, jacket, cap, etc.)
    if (b64) {
      try {
        const check = await validateVtonPerson(b64);
        if (!check.ok) {
          setPersonUri(null);
          setPersonBase64(null);
          Alert.alert(
            'Photo Not Suitable for Try-On',
            check.reason ||
            'Please use a full-body standing photo without a jacket, chaddar/shawl, or cap.',
          );
          return;
        }
      } catch {
        // allow if offline/server unreachable
      }
    }

    // Save as 1-time default full-body photo for future VTON sessions
    if (b64 && defaultPhotoPath) {
      FileSystem.writeAsStringAsync(defaultPhotoPath, b64, {
        encoding: (FileSystem as any).EncodingType?.Base64 ?? 'base64',
      }).catch(() => { });
    }

    // Auto-detect height, shoulder & chest from camera photo (or if measurements are empty)
    const needsMeasure =
      fromCamera || (profile?.height_cm == null && profile?.shoulder_cm == null && profile?.chest_cm == null);
    if (b64 && needsMeasure) {
      estimateMeasurements(b64)
        .then(async (est) => {
          const merged: MeasurementsPayload = {
            preferred_unit: profile?.preferred_unit || 'in',
            city: profile?.city || 'Lahore',
            fit_preference: profile?.fit_preference || 'regular',
            height_cm: est.height_cm ?? profile?.height_cm ?? null,
            shoulder_cm: est.shoulder_cm ?? profile?.shoulder_cm ?? null,
            chest_cm: est.chest_cm ?? profile?.chest_cm ?? null,
            waist_cm: est.waist_cm ?? profile?.waist_cm ?? null,
            hip_cm: est.hip_cm ?? profile?.hip_cm ?? null,
            shirt_size: est.shirt_size ?? profile?.shirt_size ?? null,
            collar_size: profile?.collar_size ?? null,
            pant_waist: profile?.pant_waist ?? null,
            pant_type: profile?.pant_type ?? null,
          };
          setProfile(merged);
          await AsyncStorage.setItem(`measurements:${userId || 'local'}`, JSON.stringify(merged)).catch(() => { });
          saveMeasurements(merged).catch(() => { });
          setAutoMeasureNote(
            `Detected: Height ${merged.height_cm ?? '—'} cm · Shoulder ${merged.shoulder_cm ?? '—'} cm · Chest ${merged.chest_cm ?? '—'} cm`,
          );
        })
        .catch(() => { });
    }
  };

  const pickPersonPhoto = async (fromCamera = false) => {
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Camera permission is needed to take your photo.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ quality: 0.9, base64: true });
      await captureAsset(res.canceled ? null : res.assets[0], true);
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      base64: true,
    });
    await captureAsset(res.canceled ? null : res.assets[0], false);
  };

  // Pre-select the outfit the stylist recommended, once, as soon as the wardrobe has loaded.
  // (State is adjusted during render, which React allows, instead of inside an effect.)
  const [preselectDone, setPreselectDone] = useState(false);
  if (!preselectDone && initialSelectedIds.length > 0 && wardrobeItems.length > 0) {
    const byId = new Map(wardrobeItems.map((g) => [String(g.id), g]));
    const picked = initialSelectedIds.map((id) => byId.get(String(id))).filter(Boolean);
    setPreselectDone(true);
    if (picked.length > 0) {
      setTryOnMode(picked.length > 1 ? 'outfit' : 'single');
      setSelectedItems(picked.slice(0, 4));
      setShowAllCloset(false);
    }
  }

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

  const applyTryOnResult = (data: any) => {
    if (!data?.image_base64) {
      throw new Error('Server did not return a try-on image.');
    }
    if (Array.isArray(data?.fit_notes) && data.fit_notes.length > 0) {
      setFitNotes(data.fit_notes);
    }
    setResultBase64(data.image_base64);
    setResultUri(`data:image/jpeg;base64,${data.image_base64}`);
    setFallbackNotice(null);
    setErrorText(null);
  };

  const runPhotoTryOn = async (skipSizePrompt = false) => {
    clearPolling();
    const activeItems = tryOnMode === 'single' ? selectedItems.slice(0, 1) : selectedItems;

    const urls =
      tryOnMode === 'online'
        ? onlineUrl.trim()
          ? [onlineUrl.trim()]
          : []
        : activeItems.map((g) => g.imageUrl).filter(Boolean);

    const categories =
      tryOnMode === 'online' ? ['garment'] : activeItems.map((g) => g.category || '');

    const sizes =
      tryOnMode === 'online'
        ? [onlineSize.trim() || null]
        : activeItems.map((g) => (itemSizes[g.id] ?? g.size ?? '').trim() || null);

    if (!personUri || urls.length === 0) {
      Alert.alert(
        'Missing Input',
        tryOnMode === 'online'
          ? 'Upload your photo and paste an online clothing image URL first.'
          : 'Upload your photo and select 1 or more wardrobe items first.',
      );
      return;
    }

    if (!skipSizePrompt && sizes.some((s) => !s)) {
      setSizePromptOpen(true);
      return;
    }
    setSizePromptOpen(false);

    const localNotes = categories.map((cat, idx) => {
      const cmp = compareSizeWithProfile(cat, sizes[idx] || undefined, profile);
      return {
        category: cat,
        normalized_size: sizes[idx] || undefined,
        fit: cmp.fit,
        message: cmp.message,
      };
    });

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
    setErrorText(null);
    setFitNotes(localNotes);
    setLoading(true);
    setLoadingText('Generating try-on… 15–40 seconds');

    const payload = {
      person_base64: b64,
      person_uri: personUri,
      garment_urls: urls,
      garment_categories: categories,
      garment_sizes: sizes,
      mode: tryOnMode,
    };

    try {
      const token = await getAccessToken();
      const cleanBaseUrl = API_BASE_URL.trim().replace(/\/+$/, '');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const startRes = await fetch(`${cleanBaseUrl}/try-on/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (startRes.status === 404) {
        const legacyRes = await fetch(`${cleanBaseUrl}/try-on/photo`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const legacyData = await legacyRes.json().catch(() => null);
        if (!legacyRes.ok) {
          throw new Error(legacyData?.detail || `Try-on failed (${legacyRes.status})`);
        }
        applyTryOnResult(legacyData);
        setLoading(false);
        setLoadingText('');
        return;
      }

      const startData = await startRes.json().catch(() => null);
      if (!startRes.ok) {
        const detail =
          typeof startData?.detail === 'string'
            ? startData.detail
            : `Try-on start failed (${startRes.status})`;
        throw new Error(detail);
      }

      if (startData?.status === 'done' && startData?.result) {
        applyTryOnResult(startData.result);
        setLoading(false);
        setLoadingText('');
        return;
      }

      const jobId = startData?.job_id;
      if (!jobId) {
        throw new Error('Server did not return a try-on job ID.');
      }

      let attempts = 0;
      const maxAttempts = 100; // 3 s each = 5 minutes

      pollTimerRef.current = setInterval(async () => {
        attempts += 1;
        if (!mountedRef.current) {
          clearPolling();
          return;
        }
        try {
          const stRes = await fetch(`${cleanBaseUrl}/try-on/status/${jobId}`, { headers });
          const stData = await stRes.json().catch(() => null);
          if (!stRes.ok) {
            throw new Error(stData?.detail || `Status check failed (${stRes.status})`);
          }
          if (attempts >= maxAttempts && stData?.status !== 'done') {
            throw new Error('Try-on is taking longer than expected. Tap Retry.');
          }
          if (stData?.status === 'processing') {
            setLoadingText('Rendering outfit on your photo… please wait');
          } else if (stData?.status === 'done') {
            clearPolling();
            applyTryOnResult(stData.result);
            setLoading(false);
            setLoadingText('');
          } else if (stData?.status === 'failed') {
            clearPolling();
            throw new Error(stData?.error || 'Try-on job failed.');
          }
        } catch (pollErr) {
          clearPolling();
          const reason = pollErr instanceof Error ? pollErr.message : 'Polling failed.';
          setErrorText(reason);
          setFallbackNotice(
            `AI render is busy (${reason}). Showing an instant studio fit preview — tap Retry to try again.`,
          );
          setResultUri(personUri);
          setLoading(false);
          setLoadingText('');
        }
      }, 3000);
    } catch (e) {
      clearPolling();
      const reason = e instanceof Error ? e.message : 'Server quota or network limit reached.';
      setErrorText(reason);
      setFallbackNotice(
        `AI render is busy (${reason}). Showing an instant studio fit preview — tap Retry to try again.`,
      );
      setResultUri(personUri);
      setLoading(false);
      setLoadingText('');
    }
  };

  const materializeResultFileUri = async (): Promise<string | null> => {
    const fsAny = FileSystem as any;
    const cacheDir = fsAny.cacheDirectory ?? fsAny.documentDirectory;

    if (resultBase64 && cacheDir) {
      const target = `${cacheDir}tryon_${Date.now()}.jpg`;
      if (typeof fsAny.writeAsStringAsync === 'function') {
        await fsAny.writeAsStringAsync(target, resultBase64, {
          encoding: fsAny.EncodingType?.Base64 ?? 'base64',
        });
        return target;
      }
    }

    if (resultUri?.startsWith('data:') && cacheDir) {
      const base64Part = resultUri.split(',')[1] ?? '';
      if (base64Part && typeof fsAny.writeAsStringAsync === 'function') {
        const target = `${cacheDir}tryon_${Date.now()}.jpg`;
        await fsAny.writeAsStringAsync(target, base64Part, {
          encoding: fsAny.EncodingType?.Base64 ?? 'base64',
        });
        return target;
      }
    }

    if (resultUri && !resultUri.startsWith('data:')) {
      const normalized = normalizeUri(resultUri);
      if (normalized.startsWith('file://')) return normalized;
      if (cacheDir && typeof fsAny.downloadAsync === 'function') {
        const dl = await fsAny.downloadAsync(normalized, `${cacheDir}tryon_${Date.now()}.jpg`);
        return dl?.uri ?? normalized;
      }
      return normalized;
    }

    return null;
  };

  const saveResultToGallery = async () => {
    if (!resultUri) return;
    setBusyAction('save');
    try {
      const fileUri = await materializeResultFileUri();
      if (!fileUri) {
        Alert.alert('Save Unavailable', 'Could not prepare image file for saving.');
        return;
      }

      try {
        const perm = await (MediaLibrary as any).requestPermissionsAsync(true);
        if (!perm?.granted) {
          throw new Error('Permission denied');
        }
        await MediaLibrary.saveToLibraryAsync(fileUri);
        Alert.alert('Saved', 'Try-on image saved to your gallery.');
      } catch {
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' });
        } else {
          Alert.alert('Save Failed', 'Allow gallery permission in app settings or use a dev build.');
        }
      }
    } catch (e) {
      Alert.alert('Save Failed', e instanceof Error ? e.message : 'Could not save image.');
    } finally {
      setBusyAction(null);
    }
  };

  const shareResult = async () => {
    if (!resultUri) return;
    setBusyAction('share');
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Share Unavailable', 'Sharing is not supported on this device.');
        return;
      }
      const fileUri = await materializeResultFileUri();
      if (!fileUri) {
        Alert.alert('Share Unavailable', 'Could not prepare image file for sharing.');
        return;
      }
      await Sharing.shareAsync(fileUri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' });
    } catch (e) {
      Alert.alert('Share Failed', e instanceof Error ? e.message : 'Could not share image.');
    } finally {
      setBusyAction(null);
    }
  };

  const deleteDefaultPhoto = async () => {
    clearPolling();
    setPersonUri(null);
    setPersonBase64(null);
    setResultUri(null);
    setResultBase64(null);
    setAutoMeasureNote(null);
    setFallbackNotice(null);
    setErrorText(null);
    if (defaultPhotoPath) {
      await FileSystem.deleteAsync(defaultPhotoPath, { idempotent: true }).catch(() => { });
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
  const onlyFootwearSelected =
    selectedItems.length > 0 && selectedItems.every((i) => isFootwearCategory(i.category || ''));

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}>
      <View style={[styles.headerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.kicker, { color: colors.accent }]}>AI FITTING ROOM</Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: Radius.pill,
              backgroundColor: colors.limeSoft,
            }}>
            <Ionicons name="sparkles" size={12} color={colors.accent} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.accent }}>Free Studio</Text>
          </View>
        </View>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Virtual Try-On</Text>
        <Text style={[styles.headerSub, { color: colors.textMuted }]}>
          Upload your full-body photo once — we remember it for future try-ons and auto-estimate your fit.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.kicker, { color: colors.textMuted }]}>STEP 1 · FULL-BODY PHOTO</Text>
          {personUri ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete uploaded photo"
              onPress={deleteDefaultPhoto}
              hitSlop={8}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: Radius.pill,
                backgroundColor: colors.background,
                borderWidth: 1,
                borderColor: colors.border,
              }}>
              <Ionicons name="trash-outline" size={13} color={colors.error} />
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.error }}>Delete</Text>
            </Pressable>
          ) : null}
        </View>
        {personUri ? (
          <View style={[styles.previewStage, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
            <Image source={{ uri: personUri }} style={styles.preview} resizeMode="cover" />
            <View
              style={{
                position: 'absolute',
                top: 10,
                left: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: Radius.pill,
                backgroundColor: 'rgba(15, 23, 42, 0.72)',
              }}>
              <Ionicons name="checkmark-circle" size={13} color="#A3E635" />
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>Default VTON Photo</Text>
            </View>
          </View>
        ) : (
          <View style={[styles.emptyPhoto, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
            <ModelSilhouette gender={gender} size={88} variant="stage" />
            <Text style={[Typography.label, { color: colors.text, textAlign: 'center' }]}>
              Add your full-body photo once
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
              Stand straight in a full-body photo without a jacket, chaddar, shawl, or cap
            </Text>
          </View>
        )}

        {autoMeasureNote ? (
          <Pressable
            onPress={() => router.push('/measurements' as Href)}
            style={{
              padding: 10,
              borderRadius: Radius.md,
              backgroundColor: colors.limeSoft,
              borderWidth: 1,
              borderColor: colors.accent,
            }}>
            <Text style={[Typography.caption, { color: colors.text, fontWeight: '700' }]}>
              {autoMeasureNote} · Tap to edit
            </Text>
          </Pressable>
        ) : null}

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
        <Text style={[styles.kicker, { color: colors.textMuted }]}>STEP 2 · CHOOSE PIECES</Text>

        <SegmentedControl
          value={tryOnMode}
          onChange={(m) => {
            setTryOnMode(m);
            setSelectedItems([]);
            setItemSizes({});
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
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={[Typography.caption, { color: colors.textMuted, flex: 1 }]}>
                  {tryOnMode === 'outfit'
                    ? `Selected outfit (${selectedItems.length} items${selectedItems.length ? ': ' + selectedItems.map((i) => i.category).join(' + ') : ''
                    })`
                    : `Select 1 piece${selectedItems[0] ? ': ' + selectedItems[0].category : ''}`}
                </Text>
                {initialSelectedIds.length > 0 ? (
                  <Pressable onPress={() => setShowAllCloset((v) => !v)} hitSlop={8}>
                    <Text style={[Typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                      {showAllCloset ? 'Only outfit' : 'Show all closet'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbScroll}>
                {(showAllCloset || selectedItems.length === 0
                  ? wardrobeItems
                  : wardrobeItems.filter((g) => selectedIds.has(g.id))
                ).map((g) => {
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

      {(tryOnMode !== 'online' ? selectedItems.length > 0 : Boolean(onlineUrl.trim())) ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.fitHeaderRow}>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[styles.kicker, styles.fitHeaderTitle, { color: colors.textMuted }]}>
              STEP 3 · SIZE & FIT CHECK
            </Text>
            <Pressable onPress={() => router.push('/measurements' as Href)} style={styles.fitHeaderAction}>
              <Text numberOfLines={1} style={[Typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                {profile?.chest_cm != null || profile?.waist_cm != null ? 'Edit Measurements' : 'Add Measurements'}
              </Text>
            </Pressable>
          </View>

          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            {profile?.chest_cm != null || profile?.waist_cm != null
              ? `Your profile: ${profile?.chest_cm != null ? `Chest ${profile.chest_cm} cm` : 'Chest —'} · ${profile?.waist_cm != null ? `Waist ${profile.waist_cm} cm` : 'Waist —'
              } · Fit: ${(profile?.fit_preference || 'regular').toUpperCase()}`
              : 'No body measurements saved yet — add them to check whether each size fits tight or loose.'}
          </Text>

          {tryOnMode === 'online' ? (
            <View style={[styles.sizeBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={[Typography.label, { color: colors.text }]}>Online Item Size</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sizeChipsRow}>
                {sizeOptionsForCategory('').map((sz) => {
                  const active = onlineSize === sz;
                  return (
                    <Pressable
                      key={sz}
                      onPress={() => setOnlineSize(sz)}
                      style={[
                        styles.sizeChip,
                        {
                          backgroundColor: active ? colors.accent : colors.surface,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: active ? colors.onAccent : colors.text }}>
                        {sz}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {(() => {
                const cmp = compareSizeWithProfile('', onlineSize, profile);
                const badgeColor =
                  cmp.tone === 'good' ? colors.success : cmp.tone === 'warn' ? colors.warning : colors.textMuted;
                return (
                  <Text style={[Typography.caption, { color: badgeColor }]}>
                    {cmp.label}: {cmp.message}
                  </Text>
                );
              })()}
            </View>
          ) : (
            selectedItems.map((item) => {
              const currentSize = itemSizes[item.id] ?? item.size ?? '';
              const cmp = compareSizeWithProfile(item.category || '', currentSize, profile);
              const badgeColor =
                cmp.tone === 'good' ? colors.success : cmp.tone === 'warn' ? colors.warning : colors.textMuted;
              return (
                <View
                  key={item.id}
                  style={[styles.sizeBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <View style={styles.sizeTopRow}>
                    <Text style={[Typography.label, { color: colors.text, textTransform: 'capitalize' }]}>
                      {item.category || 'Garment'}
                    </Text>
                    <Text style={[Typography.caption, { color: badgeColor, fontWeight: '700' }]}>{cmp.label}</Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sizeChipsRow}>
                    {sizeOptionsForCategory(item.category || '').map((sz) => {
                      const active = currentSize.toUpperCase() === sz;
                      return (
                        <Pressable
                          key={sz}
                          onPress={() => setItemSizes((prev) => ({ ...prev, [item.id]: sz }))}
                          style={[
                            styles.sizeChip,
                            {
                              backgroundColor: active ? colors.accent : colors.surface,
                              borderColor: active ? colors.accent : colors.border,
                            },
                          ]}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: active ? colors.onAccent : colors.text }}>
                            {sz}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <Text style={[Typography.caption, { color: badgeColor }]}>{cmp.message}</Text>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      <Button
        title={
          loading
            ? 'Generating preview...'
            : errorText
              ? 'Retry Try-On'
              : tryOnMode === 'outfit' && selectedItems.length > 1
                ? `Try On Complete Outfit (${selectedItems.length} items)`
                : 'Try On Now (Free)'
        }
        icon={errorText ? 'refresh' : 'sparkles'}
        variant="lime"
        loading={loading}
        onPress={() => runPhotoTryOn(false)}
      />

      <Modal visible={sizePromptOpen} transparent animationType="fade" onRequestClose={() => setSizePromptOpen(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[Typography.heading, { color: colors.text }]}>
              {onlyFootwearSelected ? 'What size are these shoes?' : 'What size are these items?'}
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              {onlyFootwearSelected
                ? 'Choose your shoe size (39–46) before generating the try-on.'
                : 'Choose each item size so we can compare it with your saved measurements and tailor the try-on fit.'}
            </Text>

            <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: Spacing.sm }}>
              {tryOnMode === 'online' ? (
                <View style={{ gap: 6 }}>
                  <Text style={[Typography.label, { color: colors.text }]}>Online Garment Size</Text>
                  <View style={styles.modalChipsWrap}>
                    {sizeOptionsForCategory('').map((sz) => {
                      const active = onlineSize === sz;
                      return (
                        <Pressable
                          key={sz}
                          onPress={() => setOnlineSize(sz)}
                          style={[
                            styles.sizeChip,
                            {
                              backgroundColor: active ? colors.accent : colors.background,
                              borderColor: active ? colors.accent : colors.border,
                            },
                          ]}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: active ? colors.onAccent : colors.text }}>
                            {sz}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={[Typography.caption, { color: colors.textMuted }]}>
                    {compareSizeWithProfile('', onlineSize, profile).message}
                  </Text>
                </View>
              ) : (
                selectedItems.map((item) => {
                  const currentSize = itemSizes[item.id] ?? item.size ?? '';
                  const cmp = compareSizeWithProfile(item.category || '', currentSize, profile);
                  return (
                    <View key={item.id} style={{ gap: 6 }}>
                      <Text style={[Typography.label, { color: colors.text, textTransform: 'capitalize' }]}>
                        {item.category || 'Garment'} ({cmp.label})
                      </Text>
                      <View style={styles.modalChipsWrap}>
                        {sizeOptionsForCategory(item.category || '').map((sz) => {
                          const active = currentSize.toUpperCase() === sz;
                          return (
                            <Pressable
                              key={sz}
                              onPress={() => setItemSizes((prev) => ({ ...prev, [item.id]: sz }))}
                              style={[
                                styles.sizeChip,
                                {
                                  backgroundColor: active ? colors.accent : colors.background,
                                  borderColor: active ? colors.accent : colors.border,
                                },
                              ]}>
                              <Text style={{ fontSize: 12, fontWeight: '700', color: active ? colors.onAccent : colors.text }}>
                                {sz}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      <Text
                        style={[
                          Typography.caption,
                          { color: cmp.tone === 'warn' ? colors.warning : colors.textMuted },
                        ]}>
                        {cmp.message}
                      </Text>
                    </View>
                  );
                })
              )}
            </ScrollView>

            {autoMeasureNote ? (
              <Pressable
                onPress={() => router.push('/measurements' as Href)}
                style={{
                  padding: 10,
                  borderRadius: Radius.md,
                  backgroundColor: colors.limeSoft,
                  borderWidth: 1,
                  borderColor: colors.accent,
                }}>
                <Text style={[Typography.caption, { color: colors.text, fontWeight: '700' }]}>
                  {autoMeasureNote} · Tap to edit
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button title="Cancel" variant="secondary" compact onPress={() => setSizePromptOpen(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Compare & Generate" compact onPress={() => runPhotoTryOn(true)} />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {loading ? (
        <View style={[styles.loadingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ModelSilhouette gender={gender} size={94} variant="processing" />
          <Text style={[Typography.label, { color: colors.text, textAlign: 'center' }]}>
            {loadingText || 'Rendering your virtual try-on look...'}
          </Text>
          <Text style={[Typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
            Fitting the garment to your silhouette — this may take a moment.
          </Text>
        </View>
      ) : null}

      {resultUri ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.kicker, { color: colors.textMuted }]}>
            {fallbackNotice ? 'STUDIO PREVIEW (FALLBACK)' : 'TRY-ON RESULT'}
          </Text>
          {fitNotes.length > 0 ? (
            <View style={[styles.fitSummaryBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              {fitNotes.map((n, i) => (
                <Text
                  key={i}
                  style={[
                    Typography.caption,
                    { color: n.fit === 'likely_tight' || n.fit === 'likely_loose' ? colors.warning : colors.success },
                  ]}>
                  - {n.category || 'Garment'}
                  {n.normalized_size ? ` (${n.normalized_size})` : ''}: {n.message}
                </Text>
              ))}
            </View>
          ) : null}
          {fallbackNotice ? (
            <Text style={[Typography.caption, { color: colors.warning }]}>{fallbackNotice}</Text>
          ) : null}

          {personUri && !fallbackNotice ? (
            <View style={{ alignItems: 'center' }}>
              <BeforeAfterSlider before={personUri} after={resultUri} width={316} height={390} />
            </View>
          ) : (
            <Image source={{ uri: resultUri }} style={styles.resultImg} resizeMode="cover" />
          )}

          {autoMeasureNote ? (
            <Pressable
              onPress={() => router.push('/measurements' as Href)}
              style={{
                padding: 10,
                borderRadius: Radius.md,
                backgroundColor: colors.limeSoft,
                borderWidth: 1,
                borderColor: colors.accent,
              }}>
              <Text style={[Typography.caption, { color: colors.text, fontWeight: '700' }]}>
                {autoMeasureNote} · Tap to edit
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button
                title={busyAction === 'save' ? 'Saving...' : 'Save'}
                icon="download-outline"
                variant="secondary"
                compact
                loading={busyAction === 'save'}
                onPress={saveResultToGallery}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title={busyAction === 'share' ? 'Sharing...' : 'Share'}
                icon="share-outline"
                variant="secondary"
                compact
                loading={busyAction === 'share'}
                onPress={shareResult}
              />
            </View>
          </View>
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
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 46,
  },
  loadingCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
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
  fitHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  fitHeaderTitle: {
    flex: 1,
    minWidth: 0,
  },
  fitHeaderAction: {
    flexShrink: 0,
  },
  sizeBox: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.sm + 2,
    gap: 6,
  },
  sizeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sizeChipsRow: {
    gap: 6,
    paddingVertical: 2,
  },
  sizeChip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  modalChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fitSummaryBox: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    gap: 4,
  },
});
