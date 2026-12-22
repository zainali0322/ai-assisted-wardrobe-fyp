import { Ionicons } from '@/components/Icon';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BrandRefreshLogo } from '@/components/BrandRefreshLogo';
import { useTheme } from '@/hooks/useTheme';
import { GROUPS, groupOf } from '@/lib/categories';
import { getAccessToken } from '@/lib/supabase';
import { Radius } from '@/theme/radius';
import { Shadows } from '@/theme/shadows';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

export function parseLocationInput(raw: string, fallbackCity = 'Lahore') {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { city: fallbackCity, lat: undefined, lon: undefined };

  const coordMatch = trimmed.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (coordMatch) {
    return {
      city: `${Number(coordMatch[1]).toFixed(4)}, ${Number(coordMatch[2]).toFixed(4)}`,
      lat: Number(coordMatch[1]),
      lon: Number(coordMatch[2]),
    };
  }

  const patterns = [
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
  ];
  for (const pat of patterns) {
    const m = trimmed.match(pat);
    if (m) {
      const lat = Number(m[1]);
      const lon = Number(m[2]);
      return { city: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, lat, lon };
    }
  }

  return { city: trimmed, lat: undefined, lon: undefined };
}

interface HomeScreenProps {
  apiBaseUrl: string;
  initialLocation?: string;
  garmentCount?: number;
  garments?: Garment[];
  onLocationChange?: (location: string) => void;
  onRefresh?: () => Promise<void> | void;
  onNavigate: (route: 'Ask' | 'Add' | 'Measurements' | 'TryOn' | 'Wardrobe' | 'Outfits' | 'Profile' | 'Planner') => void;
}

type WeatherState = {
  place?: string;
  condition?: string;
  tmax?: number;
  tmin?: number;
  temp?: number;
  rain?: number;
  summary?: string;
  ok?: boolean;
};

const TARGET_ITEMS = 5;

function weatherIcon(condition?: string, rain = 0): React.ComponentProps<typeof Ionicons>['name'] {
  const c = (condition || '').toLowerCase();
  if (c.includes('thunder')) return 'thunderstorm-outline';
  if (c.includes('rain') || c.includes('drizzle') || c.includes('shower') || rain >= 50) return 'rainy-outline';
  if (c.includes('clear') || c.includes('sunny')) return 'sunny-outline';
  if (c.includes('partly')) return 'partly-sunny-outline';
  return 'cloud-outline';
}

function weatherStyleTip(weather: WeatherState | null): string {
  if (!weather) return 'Syncing forecast to tailor fabrics and layers for today.';
  const temp = weather.temp ?? 22;
  const rain = weather.rain ?? 0;
  const cond = (weather.condition || '').toLowerCase();
  if (rain >= 50 || cond.includes('rain') || cond.includes('drizzle')) {
    return 'Wet weather ahead — wear closed shoes, darker bottoms, and a light layer.';
  }
  if (temp >= 30) {
    return 'Warm day — breathable cotton, linen, and lighter shades will stay comfortable.';
  }
  if (temp <= 15) {
    return 'Crisp chill in the air — layer a jacket, sweater, or blazer over your base.';
  }
  return 'Mild & comfortable — smart-casual layers and versatile neutrals work great.';
}

type HomeRoute = HomeScreenProps['onNavigate'] extends (r: infer R) => void ? R : never;
const QUICK_ACTIONS: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; route: HomeRoute }[] = [
  { label: 'Try-On', icon: 'body-outline', route: 'TryOn' },
  { label: 'Plan', icon: 'calendar-outline', route: 'Planner' },
  { label: 'Outfits', icon: 'shirt-outline', route: 'Outfits' },
  { label: 'Stylist', icon: 'sparkles-outline', route: 'Ask' },
  { label: 'Body fit', icon: 'resize-outline', route: 'Measurements' },
];

export default function HomeScreen({
  apiBaseUrl,
  initialLocation = 'Lahore',
  garmentCount = 0,
  garments = [],
  onLocationChange,
  onRefresh,
  onNavigate,
}: HomeScreenProps) {
  const { colors } = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await onRefresh?.();
    } finally {
      setTimeout(() => setRefreshing(false), 700);
    }
  }, [onRefresh]);
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState(initialLocation);
  const [locationInput, setLocationInput] = useState(initialLocation);
  const [editingLoc, setEditingLoc] = useState(false);
  const [weather, setWeather] = useState<WeatherState | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(true);
  const [weatherError, setWeatherError] = useState('');

  if (initialLocation !== prevInitial) {
    setPrevInitial(initialLocation);
    setLocationInput(initialLocation);
  }

  const fetchWeather = useCallback(
    async (rawLoc: string, notifyParent: boolean) => {
      const parsed = parseLocationInput(rawLoc, 'Lahore');
      if (notifyParent) {
        onLocationChange?.(rawLoc.trim() || 'Lahore');
      }
      const qs = new URLSearchParams({ city: parsed.city });
      if (parsed.lat != null && parsed.lon != null) {
        qs.set('lat', String(parsed.lat));
        qs.set('lon', String(parsed.lon));
      }

      const token = await getAccessToken();
      const base = apiBaseUrl.trim().replace(/\/+$/, '');
      const res = await fetch(`${base}/weather/live?${qs.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error('Weather server did not respond.');
      }
      return (await res.json()) as WeatherState;
    },
    [apiBaseUrl, onLocationChange],
  );

  const loadWeather = async (rawLoc = locationInput) => {
    setLoadingWeather(true);
    setWeatherError('');
    try {
      const data = await fetchWeather(rawLoc, true);
      setWeather(data);
      if (data.ok === false) {
        setWeatherError('Could not match that location — showing fallback 25°C.');
      } else {
        setEditingLoc(false);
      }
    } catch (e) {
      setWeatherError(e instanceof Error ? e.message : 'Cannot reach API server right now.');
    } finally {
      setLoadingWeather(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchWeather(initialLocation || 'Lahore', false)
      .then((data) => {
        if (!active) return;
        setWeather(data);
        if (data.ok === false) {
          setWeatherError('Could not match that location — showing fallback 25°C.');
        }
      })
      .catch(() => {
        if (!active) return;
        setWeatherError('Cannot reach API server right now.');
      })
      .finally(() => {
        if (active) setLoadingWeather(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const total = Math.max(garmentCount, garments.length);
    const ready = garments.filter((g) => g.isAvailable).length;
    const laundry = garments.filter((g) => !g.isAvailable).length;
    const byGroup: Record<string, number> = {};
    for (const g of garments) {
      const grp = groupOf(g.category || '');
      byGroup[grp] = (byGroup[grp] || 0) + 1;
    }
    const breakdown = GROUPS.filter((g) => g.key !== 'all' && (byGroup[g.key] || 0) > 0).map((g) => ({
      key: g.key,
      label: g.label,
      count: byGroup[g.key] || 0,
    }));
    return { total, ready, laundry, breakdown };
  }, [garmentCount, garments]);

  const progressRatio = Math.min(1, stats.total / TARGET_ITEMS);
  const recentGarments = useMemo(() => garments.slice(0, 8), [garments]);

  const tempRange =
    weather?.tmax != null && weather?.tmin != null
      ? `${Math.round(weather.tmin)}°–${Math.round(weather.tmax)}°C`
      : weather?.temp != null
      ? `${Math.round(weather.temp)}°C`
      : '—°C';

  const bigTemp =
    weather?.temp != null
      ? `${Math.round(weather.temp)}°`
      : weather?.tmax != null
      ? `${Math.round(weather.tmax)}°`
      : '—°';

  const heroBg = colors.surface;
  const heroBorder = colors.surface;
  const LIME = colors.accent;
  const INK = colors.onAccent;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const [lead, second, third] = recentGarments;
  const openItem = (id: string) => router.push({ pathname: '/garment/[id]', params: { id } });
  const photo = (item: Garment | undefined) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item ? item.category : 'Add a garment'}
      onPress={() => (item ? openItem(item.id) : router.push('/(tabs)/add'))}
      style={[ui.photo, { backgroundColor: colors.surfaceMuted }]}>
      {item ? (
        <Image source={{ uri: item.imageUrl }} style={ui.fill} contentFit="cover" transition={150} />
      ) : (
        <Ionicons name="add" size={28} color={colors.textMuted} />
      )}
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <BrandRefreshLogo refreshing={refreshing} />
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={ui.page}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="transparent"
            colors={['transparent']}
            progressBackgroundColor="transparent"
          />
        }
        showsVerticalScrollIndicator={false}>
        <View style={{ gap: 6 }}>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>{greeting}</Text>
          <Text style={[Typography.title, { color: colors.text }]}>What will you wear today?</Text>
          <Pressable accessibilityRole="button" onPress={() => setEditingLoc((v) => !v)} style={ui.row}>
            <Ionicons name={weatherIcon(weather?.condition, weather?.rain ?? 0)} size={18} color={colors.accent} />
            <Text style={[Typography.caption, { color: colors.text, flex: 1 }]} numberOfLines={1}>
              {loadingWeather ? 'Checking weather...' : `${bigTemp} in ${weather?.place || locationInput}, change`}
            </Text>
          </Pressable>
          {editingLoc ? (
            <View style={ui.row}>
              <TextInput
                style={[ui.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="City name"
                placeholderTextColor={colors.textMuted}
                value={locationInput}
                onChangeText={setLocationInput}
                returnKeyType="search"
                onSubmitEditing={() => loadWeather(locationInput)}
              />
            </View>
          ) : null}
          {weatherError ? <Text style={[Typography.caption, { color: colors.error }]}>{weatherError}</Text> : null}
        </View>

        <View style={{ gap: Spacing.md }}>
          <View style={ui.collage}>
            <View style={{ flex: 3 }}>{photo(lead)}</View>
            <View style={{ flex: 2, gap: Spacing.sm }}>
              {photo(second)}
              {photo(third)}
            </View>
          </View>
          <Text style={[Typography.body, { color: colors.textMuted }]}>{weatherStyleTip(weather)}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onNavigate('Outfits')}
            style={({ pressed }) => [ui.cta, { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 }]}>
            <Text style={[Typography.button, { color: colors.onAccent }]}>Style me for today</Text>
          </Pressable>
        </View>

        <View style={ui.grid}>
          {QUICK_ACTIONS.filter((a) => a.route !== 'Outfits').map((a) => (
            <Pressable
              key={a.label}
              accessibilityRole="button"
              onPress={() => onNavigate(a.route)}
              style={({ pressed }) => [ui.tile, { backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 }]}>
              <Ionicons name={a.icon} size={24} color={colors.accent} />
              <Text style={[Typography.label, { color: colors.text }]}>{a.label}</Text>
            </Pressable>
          ))}
        </View>

        {stats.total < TARGET_ITEMS ? (
          <View style={{ gap: Spacing.sm }}>
            <Text style={[Typography.label, { color: colors.text }]}>
              Add {TARGET_ITEMS - stats.total} more items to unlock smart styling
            </Text>
            <View style={[ui.track, { backgroundColor: colors.surfaceMuted }]}>
              <View style={{ height: '100%', width: `${progressRatio * 100}%`, backgroundColor: colors.accent }} />
            </View>
          </View>
        ) : null}

        {recentGarments.length > 0 ? (
          <View style={{ gap: Spacing.md }}>
            <Pressable accessibilityRole="button" onPress={() => onNavigate('Wardrobe')} style={ui.row}>
              <Text style={[Typography.heading, { color: colors.text, flex: 1 }]}>Recently added</Text>
              <Text style={[Typography.label, { color: colors.accent }]}>See all {stats.total}</Text>
            </Pressable>
            <View style={ui.grid}>
              {recentGarments.slice(0, 4).map((item) => (
                <View key={item.id} style={ui.cell}>
                  {photo(item)}
                  <Text style={[Typography.caption, { color: colors.text, textTransform: 'capitalize' }]} numberOfLines={1}>
                    {item.category}
                    {item.isAvailable ? '' : ' (in laundry)'}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const ui = StyleSheet.create({
  page: { padding: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 36 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: Spacing.md, minHeight: 44 },
  collage: { flexDirection: 'row', gap: Spacing.sm, height: 340 },
  photo: { flex: 1, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fill: { width: '100%', height: '100%' },
  cta: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: Spacing.md },
  tile: { width: '48%', padding: Spacing.lg, borderRadius: 18, gap: Spacing.sm },
  cell: { width: '48%', height: 230, gap: Spacing.xs },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
});

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: Spacing.md,
    paddingTop: Spacing.md + 4,
    paddingBottom: Spacing.xxl + 16,
    gap: Spacing.md + 2,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  greetingTitle: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  locPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    maxWidth: 155,
  },
  locPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTempWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    flex: 1,
  },
  heroTemp: {
    color: '#FFFFFF',
    fontSize: 42,
    lineHeight: 46,
    fontWeight: '800',
    letterSpacing: -1,
  },
  heroCond: {
    color: '#F4EFE7',
    fontSize: 15,
    fontWeight: '700',
  },
  heroSubMeta: {
    color: '#B9B1A5',
    fontSize: 12,
    fontWeight: '500',
  },
  heroWeatherBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTip: {
    color: '#DDD5CA',
    fontSize: 13,
    lineHeight: 19,
  },
  locEditor: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: Radius.md,
    paddingLeft: Spacing.sm + 4,
    paddingRight: 4,
    paddingVertical: 4,
    gap: Spacing.sm,
  },
  locInput: {
    flex: 1,
    color: '#FFFFFF',
    minHeight: 36,
    fontSize: 13,
  },
  locBtn: {
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroErr: {
    color: '#FCA5A5',
    fontSize: 12,
  },
  heroActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  heroPrimaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  heroPrimaryText: {
    fontSize: 14,
    fontWeight: '700',
  },
  heroGhostBtn: {
    height: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroGhostText: {
    color: '#EFEAE2',
    fontSize: 13,
    fontWeight: '600',
  },
  quickRow: { gap: Spacing.md, paddingRight: Spacing.md },
  quickItem: { alignItems: 'center', gap: 6, width: 68 },
  quickCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 12, fontWeight: '600' },
  bentoRow: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
  },
  bentoCard: {
    flex: 1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 6,
  },
  bentoIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  bentoTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  bentoSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  unlockCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  unlockTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  unlockLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  unlockTitle: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  unlockCounter: {
    fontSize: 13,
    fontWeight: '800',
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  closetSection: {
    gap: Spacing.sm + 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '800',
  },
  readyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  readyDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  readyText: {
    fontSize: 11,
    fontWeight: '700',
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '700',
  },
  chipsRow: {
    gap: Spacing.xs + 2,
  },
  catPill: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyCloset: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
  },
  carousel: {
    gap: Spacing.sm + 2,
    paddingVertical: 2,
  },
  garmentCard: {
    width: 142,
    height: 196,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 8,
    gap: 6,
  },
  garmentBox: {
    flex: 1,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  garmentImg: {
    width: '100%',
    height: '100%',
  },
  garmentFoot: {
    paddingHorizontal: 2,
    gap: 1,
  },
  garmentTitle: {
    fontSize: 14,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  garmentMeta: {
    fontSize: 11,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  stylistBanner: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  ideaBadge: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ideaTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  ideaSub: {
    fontSize: 12,
  },
  askGoBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
