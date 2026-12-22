import { Ionicons } from '@expo/vector-icons';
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

  return (
    <View style={styles.screen}>
    <BrandRefreshLogo refreshing={refreshing} />
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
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
      {/* Top Editorial Greeting */}
      <View style={styles.topHeader}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={[styles.kicker, { color: colors.accent }]}>SMART WARDROBE STUDIO</Text>
          <Text style={[styles.greetingTitle, { color: colors.text }]}>Hello, Stylist</Text>
        </View>
        <Pressable
          onPress={() => setEditingLoc((v) => !v)}
          style={[styles.locPill, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
          <Ionicons name="location-outline" size={14} color={colors.accent} />
          <Text style={[styles.locPillText, { color: colors.text }]} numberOfLines={1}>
            {weather?.place || locationInput || 'Lahore'}
          </Text>
          <Ionicons name={editingLoc ? 'chevron-up' : 'chevron-down'} size={13} color={colors.textMuted} />
        </Pressable>
      </View>

      {/* Editorial Weather & Daily Style Hero Card */}
      <View style={[styles.heroCard, { backgroundColor: heroBg, borderColor: heroBorder }, Shadows.card]}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroTempWrap}>
            <Text style={[styles.heroTemp, { color: colors.text }]}>{loadingWeather ? '—°' : bigTemp}</Text>
            <View style={{ gap: 2 }}>
              <Text style={[styles.heroCond, { color: colors.text }]} numberOfLines={1}>
                {loadingWeather ? 'Checking weather...' : weather?.condition || 'Pleasant'}
              </Text>
              <Text style={[styles.heroSubMeta, { color: colors.textMuted }]}>
                {tempRange} · Rain {weather?.rain ?? 0}%
              </Text>
            </View>
          </View>
          <View style={[styles.heroWeatherBadge, { backgroundColor: colors.background }]}>
            <Ionicons name={weatherIcon(weather?.condition, weather?.rain ?? 0)} size={24} color={colors.text} />
          </View>
        </View>

        <Text style={[styles.heroTip, { color: colors.textMuted }]}>{weatherStyleTip(weather)}</Text>

        {editingLoc ? (
          <View style={[styles.locEditor, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <TextInput
              style={[styles.locInput, { color: colors.text }]}
              placeholder="City, lat,lon, or Google Maps URL"
              placeholderTextColor="#9C958B"
              value={locationInput}
              onChangeText={setLocationInput}
              autoCapitalize="none"
              returnKeyType="search"
              onSubmitEditing={() => loadWeather(locationInput)}
            />
            <Pressable
              style={[styles.locBtn, { backgroundColor: colors.accent }]}
              onPress={() => loadWeather(locationInput)}
              disabled={loadingWeather}>
              {loadingWeather ? (
                <ActivityIndicator color={colors.onAccent} size="small" />
              ) : (
                <Text style={[styles.locBtnText, { color: colors.onAccent }]}>Update</Text>
              )}
            </Pressable>
          </View>
        ) : null}

        {weatherError ? <Text style={styles.heroErr}>{weatherError}</Text> : null}

        <View style={styles.heroActions}>
          <Pressable
            onPress={() => onNavigate('Outfits')}
            style={({ pressed }) => [
              styles.heroPrimaryBtn,
              { backgroundColor: LIME, opacity: pressed ? 0.9 : 1 },
            ]}>
            <Ionicons name="sparkles" size={16} color={INK} />
            <Text style={[styles.heroPrimaryText, { color: INK }]}>Daily Look</Text>
          </Pressable>
          <Pressable
            onPress={() => setEditingLoc((v) => !v)}
            style={({ pressed }) => [styles.heroGhostBtn, { backgroundColor: colors.background, opacity: pressed ? 0.8 : 1 }]}>
            <Ionicons name="map-outline" size={15} color={colors.text} />
            <Text style={[styles.heroGhostText, { color: colors.text }]}>{editingLoc ? 'Close' : 'Location'}</Text>
          </Pressable>
        </View>
      </View>

      {/* Quick actions: round buttons like a phone launcher */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
        {QUICK_ACTIONS.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            onPress={() => onNavigate(a.route)}
            style={({ pressed }) => [styles.quickItem, { opacity: pressed ? 0.7 : 1 }]}>
            <View style={[styles.quickCircle, { backgroundColor: colors.surface }]}>
              <Ionicons name={a.icon} size={26} color={colors.text} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>{a.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Onboarding Progress (only shown when < 5 garments) */}
      {stats.total < TARGET_ITEMS ? (
        <View style={[styles.unlockCard, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
          <View style={styles.unlockTop}>
            <View style={styles.unlockLeft}>
              <Ionicons name="sparkles" size={18} color={colors.accent} />
              <Text style={[styles.unlockTitle, { color: colors.text }]}>
                Add {TARGET_ITEMS} items to unlock smart styling
              </Text>
            </View>
            <Text style={[styles.unlockCounter, { color: colors.accent }]}>
              {stats.total}/{TARGET_ITEMS}
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.max(8, Math.round(progressRatio * 100))}%`,
                  backgroundColor: colors.accent,
                },
              ]}
            />
          </View>
        </View>
      ) : null}

      {/* Your Closet Section */}
      <View style={styles.closetSection}>
        <View style={styles.sectionHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Your Closet</Text>
            <View style={[styles.readyPill, { backgroundColor: colors.surfaceMuted }]}>
              <View style={[styles.readyDot, { backgroundColor: colors.success }]} />
              <Text style={[styles.readyText, { color: colors.text }]}>{stats.ready} ready</Text>
            </View>
          </View>
          <Pressable onPress={() => onNavigate('Wardrobe')} style={styles.viewAllBtn}>
            <Text style={[styles.viewAllText, { color: colors.accent }]}>All {stats.total}</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.accent} />
          </Pressable>
        </View>

        {stats.breakdown.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {stats.breakdown.map((b) => (
              <Pressable
                key={b.key}
                onPress={() => onNavigate('Wardrobe')}
                style={[styles.catPill, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
                <Text style={[styles.catPillText, { color: colors.text }]}>
                  {b.label} <Text style={{ color: colors.textMuted }}>({b.count})</Text>
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {recentGarments.length === 0 ? (
          <View style={[styles.emptyCloset, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[Typography.body, { color: colors.textMuted }]}>
              Your closet is empty — tap + Add below to photograph your first garment.
            </Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
            {recentGarments.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => router.push({ pathname: '/garment/[id]', params: { id: item.id } })}
                style={({ pressed }) => [
                  styles.garmentCard,
                  { backgroundColor: colors.surface, borderColor: colors.surface, opacity: pressed ? 0.92 : 1 },
                ]}>
                <View style={[styles.garmentBox, { backgroundColor: colors.studioTile }]}>
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={styles.garmentImg}
                    contentFit="cover"
                    transition={150}
                  />
                </View>
                <View style={styles.garmentFoot}>
                  <Text style={[styles.garmentTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.category}
                  </Text>
                  <Text style={[styles.garmentMeta, { color: colors.textMuted }]} numberOfLines={1}>
                    {item.colors[0] ? `${item.colors[0]} · ` : ''}
                    {item.isAvailable ? 'Ready' : 'Laundry'}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Ask AI Stylist Banner */}
      <Pressable
        onPress={() => onNavigate('Ask')}
        style={({ pressed }) => [
          styles.stylistBanner,
          { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.92 : 1 },
          Shadows.card,
        ]}>
        <View style={[styles.ideaBadge, { backgroundColor: colors.accent }]}>
          <Ionicons name="chatbubble-ellipses" size={20} color={colors.onAccent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.ideaTitle, { color: colors.text }]}>Ask AI Stylist</Text>
          <Text style={[styles.ideaSub, { color: colors.textMuted }]} numberOfLines={1}>
            &ldquo;Shaadi ke liye kya pehnu?&rdquo; · English &amp; Roman Urdu
          </Text>
        </View>
        <View style={[styles.askGoBadge, { backgroundColor: colors.surfaceMuted }]}>
          <Ionicons name="arrow-forward" size={16} color={colors.text} />
        </View>
      </Pressable>
    </ScrollView>
    </View>
  );
}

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
