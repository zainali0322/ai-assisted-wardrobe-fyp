// Whering & Acloset inspired "Today" dashboard:
// Editorial header, live weather + Dress Me hero, closet stats strip, recent pieces carousel, and studio tools.
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useTheme } from '@/hooks/useTheme';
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
  onNavigate: (route: 'Ask' | 'Add' | 'Measurements' | 'TryOn' | 'Wardrobe' | 'Outfits' | 'Profile') => void;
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

export default function HomeScreen({
  apiBaseUrl,
  initialLocation = 'Lahore',
  garmentCount = 0,
  garments = [],
  onLocationChange,
  onNavigate,
}: HomeScreenProps) {
  const { colors } = useTheme();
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
      const data = (await res.json()) as WeatherState;
      return data;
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
    const review = garments.filter((g) => !g.userVerified).length;
    return { total, ready, laundry, review };
  }, [garmentCount, garments]);

  const recentGarments = useMemo(() => garments.slice(0, 8), [garments]);

  const tempDisplay =
    weather?.tmax != null && weather?.tmin != null
      ? `${Math.round(weather.tmin)}°–${Math.round(weather.tmax)}°`
      : weather?.temp != null
      ? `${Math.round(weather.temp)}°`
      : '—°';

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      {/* Editorial Top Header */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.kicker, { color: colors.textMuted }]}>{todayLabel}</Text>
          <Text style={[Typography.title, { color: colors.text }]}>My Wardrobe</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          onPress={() => onNavigate('Profile')}
          style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="person-outline" size={18} color={colors.text} />
        </Pressable>
      </View>

      {/* Whering-style Dress Me + Weather Hero */}
      <View style={[styles.heroCard, Shadows.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.heroHeaderRow}>
          <Pressable
            onPress={() => setEditingLoc((v) => !v)}
            style={[styles.weatherPill, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="location-outline" size={14} color={colors.text} />
            <Text style={[Typography.label, { color: colors.text }]} numberOfLines={1}>
              {weather?.place || locationInput || 'Lahore'}
            </Text>
            <Ionicons name={editingLoc ? 'chevron-up' : 'chevron-down'} size={13} color={colors.textMuted} />
          </Pressable>

          <View style={[styles.tempBadge, { backgroundColor: colors.lime }]}>
            {loadingWeather ? (
              <ActivityIndicator size="small" color={colors.onLime} />
            ) : (
              <>
                <Ionicons name="partly-sunny-outline" size={15} color={colors.onLime} />
                <Text style={[Typography.label, { color: colors.onLime, fontWeight: '800' }]}>{tempDisplay}</Text>
              </>
            )}
          </View>
        </View>

        <Text style={[Typography.kicker, { color: colors.textMuted, marginTop: Spacing.sm }]}>
          DAILY DRESS ME STUDIO
        </Text>
        <Text style={[Typography.display, { color: colors.text }]}>
          What are we{'\n'}wearing today?
        </Text>
        <Text style={[Typography.body, { color: colors.textMuted }]}>
          {weather?.condition ? `${weather.condition} · ${weather?.rain ?? 0}% rain chance.` : 'Checking local forecast.'}{' '}
          Build curated outfits from your {stats.total} {stats.total === 1 ? 'piece' : 'pieces'}.
        </Text>

        {editingLoc ? (
          <View style={[styles.locEditor, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <TextInput
              style={[styles.locInput, Typography.body, { color: colors.text }]}
              placeholder="City, lat,lon, or Google Maps URL"
              placeholderTextColor={colors.textMuted}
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
                <Text style={[Typography.label, { color: colors.onAccent }]}>Set</Text>
              )}
            </Pressable>
          </View>
        ) : null}

        {weatherError ? <Text style={[Typography.caption, { color: colors.error }]}>{weatherError}</Text> : null}

        <View style={styles.heroActions}>
          <Pressable
            onPress={() => onNavigate('Outfits')}
            style={({ pressed }) => [
              styles.primaryCta,
              { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 },
            ]}>
            <Ionicons name="sparkles" size={16} color={colors.onAccent} />
            <Text style={[Typography.button, { color: colors.onAccent }]}>Dress Me</Text>
          </Pressable>
          <Pressable
            onPress={() => onNavigate('Ask')}
            style={({ pressed }) => [
              styles.secondaryCta,
              { backgroundColor: colors.limeSoft, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
            ]}>
            <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.text} />
            <Text style={[Typography.button, { color: colors.text }]}>Ask Stylist</Text>
          </Pressable>
        </View>
      </View>

      {/* Acloset-style Closet Stats Strip */}
      <View style={styles.statsRow}>
        <Pressable
          onPress={() => onNavigate('Wardrobe')}
          style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.title, { color: colors.text }]}>{stats.total}</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>In Closet</Text>
        </Pressable>
        <Pressable
          onPress={() => onNavigate('Wardrobe')}
          style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.title, { color: colors.success }]}>{stats.ready}</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>Ready</Text>
        </Pressable>
        <Pressable
          onPress={() => onNavigate('Wardrobe')}
          style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.title, { color: colors.warning }]}>{stats.laundry}</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>Laundry</Text>
        </Pressable>
      </View>

      {/* Recent Wardrobe Cutouts Strip */}
      <View style={styles.sectionHeader}>
        <Text style={[Typography.heading, { color: colors.text }]}>Your Closet</Text>
        <Pressable onPress={() => onNavigate('Wardrobe')} style={styles.seeAll}>
          <Text style={[Typography.label, { color: colors.textMuted }]}>View all</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.textMuted} />
        </Pressable>
      </View>

      {recentGarments.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
          <Pressable
            onPress={() => onNavigate('Add')}
            style={[styles.addThumbCard, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
            <View style={[styles.addCircle, { backgroundColor: colors.accent }]}>
              <Ionicons name="add" size={20} color={colors.onAccent} />
            </View>
            <Text style={[Typography.caption, { color: colors.text, fontWeight: '600' }]}>Add item</Text>
          </Pressable>

          {recentGarments.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => router.push({ pathname: '/garment/[id]', params: { id: item.id } })}
              style={[styles.miniGarment, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.miniStage, { backgroundColor: colors.studioTile }]}>
                <Image source={{ uri: item.imageUrl }} style={styles.miniImg} contentFit="contain" transition={150} />
              </View>
              <Text style={[styles.miniLabel, { color: colors.text }]} numberOfLines={1}>
                {item.category}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Pressable
          onPress={() => onNavigate('Add')}
          style={[styles.emptyCloset, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.addCircle, { backgroundColor: colors.lime }]}>
            <Ionicons name="camera-outline" size={20} color={colors.onLime} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.label, { color: colors.text }]}>Digitize your first garments</Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              Snap a single piece or a full outfit — AI crops and tags everything.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      )}

      {/* Studio Tools 2x2 Grid */}
      <View style={styles.sectionHeader}>
        <Text style={[Typography.heading, { color: colors.text }]}>Studio Tools</Text>
      </View>

      <View style={styles.grid}>
        <Pressable
          onPress={() => onNavigate('Add')}
          style={({ pressed }) => [
            styles.toolTile,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
          ]}>
          <View style={[styles.toolIcon, { backgroundColor: colors.studioTile }]}>
            <Ionicons name="camera-outline" size={20} color={colors.text} />
          </View>
          <Text style={[Typography.label, { color: colors.text }]}>Scan Clothes</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>Auto-crop & tag items</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('TryOn')}
          style={({ pressed }) => [
            styles.toolTile,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
          ]}>
          <View style={[styles.toolIcon, { backgroundColor: colors.limeSoft }]}>
            <Ionicons name="body-outline" size={20} color={colors.text} />
          </View>
          <Text style={[Typography.label, { color: colors.text }]}>Virtual Try-On</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>Preview on your photo</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('Outfits')}
          style={({ pressed }) => [
            styles.toolTile,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
          ]}>
          <View style={[styles.toolIcon, { backgroundColor: colors.studioTile }]}>
            <Ionicons name="layers-outline" size={20} color={colors.text} />
          </View>
          <Text style={[Typography.label, { color: colors.text }]}>Lookbook</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>Saved outfit collages</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('Measurements')}
          style={({ pressed }) => [
            styles.toolTile,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
          ]}>
          <View style={[styles.toolIcon, { backgroundColor: colors.studioTile }]}>
            <Ionicons name="resize-outline" size={20} color={colors.text} />
          </View>
          <Text style={[Typography.label, { color: colors.text }]}>Fit Profile</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>Measurements & fit</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  weatherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    maxWidth: '64%',
  },
  tempBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  locEditor: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingLeft: Spacing.md,
    paddingRight: 4,
    paddingVertical: 4,
    gap: Spacing.sm,
    marginTop: 4,
  },
  locInput: {
    flex: 1,
    minHeight: 36,
    fontSize: 13,
  },
  locBtn: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  primaryCta: {
    flex: 1,
    height: 46,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  secondaryCta: {
    flex: 1,
    height: 46,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statCard: {
    flex: 1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    gap: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  carousel: {
    gap: Spacing.sm,
  },
  addThumbCard: {
    width: 92,
    height: 124,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  addCircle: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniGarment: {
    width: 96,
    height: 124,
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  miniStage: {
    flex: 1,
    padding: 6,
  },
  miniImg: {
    width: '100%',
    height: '100%',
  },
  miniLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'capitalize',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  emptyCloset: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm + 2,
  },
  toolTile: {
    width: '48.2%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 5,
  },
  toolIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
});
