// Home: follows the app theme. Closet data comes from GarmentsContext.
import * as Location from 'expo-location';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { HomeRefresh } from '@/components/Animations';
import { Ionicons } from '@/components/Icon';
import { OutfitCollage, type Look } from '@/components/OutfitCollage';
import { API_BASE_URL } from '@/config';
import { useTheme } from '@/hooks/useTheme';
import { groupOf } from '@/lib/categories';
import { getAccessToken } from '@/lib/supabase';
import { useGarments } from '@/state/GarmentsContext';
import { useSettings } from '@/state/SettingsContext';

export interface HomeScreenProps {
  userName?: string;
  gender?: string;
  weatherLabel?: string;
  weatherRain?: number;
  items?: unknown[];
  isStylistThinking?: boolean;
  onScanAndAdd?: () => void;
  onOpenSeeAll?: () => void;
  onSelectCombo?: () => void;
}

const TIPS = [
  'Sunday reset: put clean clothes back and plan Monday tonight.',
  'Start the week sharp: a plain shirt with dark trousers.',
  'Try one piece you have not worn yet.',
  'Midweek: keep it simple with neutral colours.',
  'Pair a bold top with a calm bottom.',
  'Friday: a kurta or your smartest casual works well.',
  'Weekend: comfort first, sneakers welcome.',
];
const UNLOCK = 5;

const QUICK_CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan'];

export default function HomeScreen({
  userName = 'Zain',
  weatherLabel = 'Lahore',
  weatherRain = 0,
  onOpenSeeAll,
}: HomeScreenProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const { garments, refresh } = useGarments();
  const { city, setCity } = useSettings();
  const [refreshing, setRefreshing] = useState(false);
  const [round, setRound] = useState(0);
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [cityInput, setCityInput] = useState(city);
  const [detectingCity, setDetectingCity] = useState(false);

  const count = garments.length;
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const tempMatch = /(-?\d+°C)/.exec(weatherLabel);
  const cityLabel = weatherLabel.split('·')[0].trim();
  const tempLabel = tempMatch ? tempMatch[1] : null;
  const temp = Number(/(-?\d+)°/.exec(weatherLabel)?.[1] ?? 22);
  const weatherIcon =
    weatherRain > 0
      ? 'rainy-outline'
      : temp <= 12
      ? 'snow-outline'
      : temp <= 18
      ? 'cloudy-outline'
      : 'sunny-outline';
  const weatherTint =
    weatherRain > 0 ? '#3B82F6' : temp <= 18 ? colors.accent : '#F59E0B';
  const layer = temp <= 18 ? ' It is cool, so add a layer.' : temp >= 30 ? ' It is hot, so pick light fabric.' : '';
  const unworn = garments.filter((g) => !g.last_worn_at);
  const laundry = garments.filter((g) => !g.isAvailable).length;

  const [cutouts, setCutouts] = useState<Record<string, string>>({});
  // 2 or 4 looks, each a different top with a bottom, shoes and (if cool) a layer
  const looks = useMemo(() => {
    const hasCutoutFirst = (a: { id: string }, b: { id: string }) =>
      (cutouts[a.id] === '' ? 1 : 0) - (cutouts[b.id] === '' ? 1 : 0);
    const free = garments.filter((g) => g.isAvailable).sort(hasCutoutFirst);
    const isLayer = (c: string) => /jacket|coat|sweater|cardigan|blazer|hoodie/i.test(c);
    const tops = free.filter((g) => groupOf(g.category) === 'tops' && !isLayer(g.category));
    const bottoms = free.filter((g) => groupOf(g.category) === 'bottoms');
    const shoes = free.filter((g) => groupOf(g.category) === 'shoes');
    const layers = temp <= 18 ? free.filter((g) => isLayer(g.category)) : [];
    const day = new Date().getDate();
    const n = tops.length >= 4 ? 4 : Math.min(tops.length, 2);
    const at = <T,>(list: T[], i: number) => (list.length ? list[(day + i) % list.length] : undefined);
    return Array.from({ length: n }, (_, i): Look => ({ top: at(tops, i)!, bottom: at(bottoms, i), shoes: at(shoes, i), layer: at(layers, i) }));
  }, [garments, temp, cutouts]);

  const wanted = looks.flatMap((l) => Object.values(l).flatMap((g) => (g ? [g.id] : [])));
  const key = [...new Set(wanted)].slice(0, 16).join(',');
  useEffect(() => {
    if (!key) return;
    (async () => {
      const token = await getAccessToken();
      const res = await fetch(`${API_BASE_URL}/cutouts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ ids: key.split(',') }),
      });
      if (res.ok) {
        const found: Record<string, string> = await res.json();
        setCutouts((old) => ({ ...old, ...found }));
      }
    })().catch(() => {}); // original photos stay if the server cannot cut them
  }, [key, round]);

  const card = [s.card, { backgroundColor: colors.surface, borderColor: colors.border }];
  const text = { color: colors.text };
  const muted = { color: colors.textMuted, fontSize: 13 };

  const openCityModal = () => {
    setCityInput(city);
    setCityModalOpen(true);
  };

  const saveManualCity = () => {
    const trimmed = cityInput.trim();
    if (!trimmed) return;
    setCity(trimmed);
    setCityModalOpen(false);
  };

  const detectMyCity = async () => {
    setDetectingCity(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Needed',
          'Allow location access to detect your city automatically, or type your city name below.',
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const places = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      const first = places[0];
      const detected = first?.city || first?.subregion || first?.region;
      if (detected) {
        setCity(detected);
        setCityInput(detected);
        setCityModalOpen(false);
      } else {
        Alert.alert('City Not Found', 'Could not determine your city name. Please enter it manually.');
      }
    } catch {
      Alert.alert('Location Error', 'Could not get your location right now. Please enter your city manually.');
    } finally {
      setDetectingCity(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      // keep the animation on screen long enough to be seen
      await Promise.all([refresh(), new Promise((done) => setTimeout(done, 1400))]);
      setRound((n) => n + 1); // ask for cut-outs again
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={s.page}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="transparent" colors={['transparent']} progressBackgroundColor="transparent" />}>
      <HomeRefresh refreshing={refreshing} />
      <View style={[card, s.heroCard]}>
        <View style={[s.row, { alignItems: 'flex-start' }]}>
          <Text style={[s.hello, text, { flex: 1 }]} numberOfLines={2}>
            {greeting},{'\n'}
            <Text style={{ color: colors.accent }}>{userName} ✨</Text>
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change city"
            onPress={openCityModal}
            style={[s.chip, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
            <Text style={[text, { fontSize: 12, fontWeight: '600' }]}>{cityLabel}</Text>
            {tempLabel ? (
              <>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>·</Text>
                <Ionicons name={weatherIcon} size={15} color={weatherTint} />
                <Text style={[text, { fontSize: 12, fontWeight: '600' }]}>{tempLabel}</Text>
              </>
            ) : (
              <Ionicons name={weatherIcon} size={15} color={weatherTint} />
            )}
            <Ionicons name="chevron-down" size={12} color={colors.textMuted} />
          </Pressable>
        </View>
        {count >= UNLOCK ? (
          <View style={[s.styleNote, { borderColor: colors.border, backgroundColor: colors.background }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="sparkles" size={13} color={colors.accent} />
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>
                Today’s style tip
              </Text>
            </View>
            <Text style={[text, { lineHeight: 20, fontSize: 13.5 }]}>
              {TIPS[now.getDay()]}
              {layer}
            </Text>
          </View>
        ) : null}
        <View style={s.quickActions}>
          {([
            ['sparkles-outline', 'Ask Stylist', '/ask'],
            ['body-outline', 'Try On', '/try-on'],
            ['calendar-outline', 'Planner', '/planner'],
          ] as const).map(([icon, label, href]) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              onPress={() => router.push(href as Href)}
              style={[s.quickActionBtn, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Ionicons name={icon} size={15} color={colors.accent} />
              <Text style={[text, { fontSize: 12, fontWeight: '600' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {count < UNLOCK ? (
        <View style={card}>
          <Text style={[s.title, text]}>Build your closet</Text>
          <Text style={muted}>Snap a photo — AI tags & styles it</Text>
          <Text style={[muted, { fontWeight: '700' }]}>
            {count} / {UNLOCK} items
          </Text>
          <View style={[s.track, { backgroundColor: colors.surfaceMuted }]}>
            <View style={{ height: 8, width: `${(count / UNLOCK) * 100}%`, backgroundColor: colors.accent }} />
          </View>
          <Pressable style={[s.cta, { backgroundColor: colors.accent }]} onPress={() => router.push('/add' as Href)}>
            <Text style={{ color: colors.onAccent, fontWeight: '700' }}>Scan & Add</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={card}>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={[muted, { fontWeight: '700' }]}>Wardrobe health</Text>
          <Text style={{ color: colors.textMuted, fontSize: 11 }}>Tap to filter</Text>
        </View>
        <View style={s.row}>
          {([
            ['flame-outline', unworn.length, 'Not worn', colors.warning, 'unworn'],
            ['shirt-outline', count - laundry, 'Ready', colors.accent, 'ready'],
            ['water-outline', laundry, 'Laundry', colors.textMuted, 'laundry'],
          ] as const).map(([icon, value, label, tint, group]) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              onPress={() => router.navigate({ pathname: '/wardrobe', params: { group, at: String(Date.now()) } } as Href)}
              style={[s.stat, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <View style={[s.statIconWrap, { backgroundColor: colors.surfaceMuted }]}>
                <Ionicons name={icon} size={18} color={tint} />
              </View>
              <Text style={[s.title, text]}>{value}</Text>
              <Text style={[muted, { fontSize: 12 }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={[s.title, text]}>{"Today's Picks"}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>Curated for your daily wear</Text>
        </View>
        <Pressable
          hitSlop={10}
          onPress={() => (onOpenSeeAll ? onOpenSeeAll() : router.push('/wardrobe' as Href))}
          style={[s.seeAllBtn, { backgroundColor: colors.surfaceMuted }]}>
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12.5 }}>See all →</Text>
        </Pressable>
      </View>
      {looks.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
          {looks.map((look, i) => (
            <OutfitCollage
              key={i}
              look={look}
              cutouts={cutouts}
              onPress={() =>
                router.push({
                  pathname: '/try-on',
                  params: {
                    garmentIds: JSON.stringify(
                      [look.top, look.bottom, look.shoes, look.layer].flatMap((g) => (g ? [g.id] : [])),
                    ),
                  },
                } as Href)
              }
            />
          ))}
        </View>
      ) : (
        <Text style={muted}>Add a top to see outfit combinations.</Text>
      )}

      <Modal visible={cityModalOpen} transparent animationType="fade" onRequestClose={() => setCityModalOpen(false)}>
        <View style={[s.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[s.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={s.row}>
              <Text style={[s.title, text, { flex: 1 }]}>Select City</Text>
              <Pressable hitSlop={10} onPress={() => setCityModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <Pressable
              onPress={detectMyCity}
              disabled={detectingCity}
              style={[s.gpsBtn, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
              {detectingCity ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Ionicons name="locate" size={18} color={colors.accent} />
              )}
              <Text style={[text, { fontWeight: '700', fontSize: 14 }]}>
                {detectingCity ? 'Detecting your city...' : 'Use my current location'}
              </Text>
            </Pressable>

            <View style={[s.row, { gap: 8 }]}>
              <TextInput
                value={cityInput}
                onChangeText={setCityInput}
                placeholder="Enter city (e.g. Lahore)"
                placeholderTextColor={colors.textMuted}
                returnKeyType="done"
                onSubmitEditing={saveManualCity}
                style={[
                  s.cityInput,
                  { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
                ]}
              />
              <Pressable
                onPress={saveManualCity}
                style={[s.saveBtn, { backgroundColor: colors.accent }]}>
                <Text style={{ color: colors.onAccent, fontWeight: '700' }}>Save</Text>
              </Pressable>
            </View>

            <View style={s.quickWrap}>
              {QUICK_CITIES.map((c) => {
                const active = c.toLowerCase() === city.toLowerCase();
                return (
                  <Pressable
                    key={c}
                    onPress={() => {
                      setCity(c);
                      setCityModalOpen(false);
                    }}
                    style={[
                      s.quickChip,
                      {
                        backgroundColor: active ? colors.accent : colors.background,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}>
                    <Text style={{ fontSize: 12.5, fontWeight: '600', color: active ? colors.onAccent : colors.text }}>
                      {c}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 18, paddingTop: 52, gap: 16, paddingBottom: 32 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  eyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 },
  hello: { fontSize: 21, lineHeight: 27, fontWeight: '800' },
  title: { fontSize: 19, fontWeight: '800' },
  chip: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    gap: 5,
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  card: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 16,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  heroCard: { gap: 12 },
  styleNote: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 4 },
  quickActions: { flexDirection: 'row', gap: 8 },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  cta: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 11,
    borderRadius: 16,
    borderWidth: 1,
  },
  statIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  seeAllBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: 20 },
  modalCard: { borderWidth: 1, borderRadius: 20, padding: 18, gap: 14 },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  cityInput: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  saveBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
});
