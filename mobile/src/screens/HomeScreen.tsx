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

const TARGET_ITEMS = 5;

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
    return { total, ready, laundry };
  }, [garmentCount, garments]);

  const progressRatio = Math.min(1, stats.total / TARGET_ITEMS);
  const recentGarments = useMemo(() => garments.slice(0, 8), [garments]);

  const tempDisplay =
    weather?.tmax != null && weather?.tmin != null
      ? `${Math.round(weather.tmin)}°–${Math.round(weather.tmax)}°`
      : weather?.temp != null
      ? `${Math.round(weather.temp)}°`
      : '—°';

  const quickActions = [
    { key: 'upload', label: 'Upload', icon: 'shirt-outline' as const, onPress: () => onNavigate('Add') },
    { key: 'create', label: 'Styling', icon: 'sparkles-outline' as const, onPress: () => onNavigate('Outfits') },
    { key: 'tryon', label: 'Try-On', icon: 'body-outline' as const, onPress: () => onNavigate('TryOn') },
    { key: 'ask', label: 'Ask AI', icon: 'chatbubble-ellipses-outline' as const, onPress: () => onNavigate('Ask') },
    { key: 'fit', label: 'Fit', icon: 'resize-outline' as const, onPress: () => onNavigate('Measurements') },
  ];

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.topHeader}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={[styles.greetingTitle, { color: colors.text }]}>Hello, Stylist</Text>
          <Pressable onPress={() => setEditingLoc((v) => !v)} style={styles.locInline}>
            <Ionicons name="location-outline" size={13} color={colors.textMuted} />
            <Text style={[Typography.caption, { color: colors.textMuted, fontWeight: '600' }]} numberOfLines={1}>
              {weather?.place || locationInput || 'Lahore'} ·{' '}
              {loadingWeather ? 'Checking...' : `${tempDisplay} · ${weather?.condition || 'Pleasant'}`}
            </Text>
            <Ionicons name={editingLoc ? 'chevron-up' : 'chevron-down'} size={12} color={colors.textMuted} />
          </Pressable>
        </View>

        <View style={styles.topIconsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Virtual Try-On"
            onPress={() => onNavigate('TryOn')}
            style={[styles.iconCircle, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="body-outline" size={19} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            onPress={() => onNavigate('Profile')}
            style={[styles.iconCircle, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="person-outline" size={19} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {editingLoc ? (
        <View style={[styles.locEditor, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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
            style={[styles.locBtn, { backgroundColor: '#141416' }]}
            onPress={() => loadWeather(locationInput)}
            disabled={loadingWeather}>
            {loadingWeather ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={[Typography.label, { color: '#FFFFFF' }]}>Set</Text>
            )}
          </Pressable>
        </View>
      ) : null}

      {weatherError ? <Text style={[Typography.caption, { color: colors.error }]}>{weatherError}</Text> : null}

      <View style={styles.quickRow}>
        {quickActions.map((act) => (
          <Pressable key={act.key} onPress={act.onPress} style={styles.quickItem}>
            <View style={[styles.quickCircle, { backgroundColor: colors.surfaceMuted }]}>
              <Ionicons name={act.icon} size={22} color={colors.text} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]} numberOfLines={1}>
              {act.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={[styles.unlockCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.unlockTop}>
          <View style={styles.unlockLeft}>
            <Ionicons name="sparkles" size={20} color="#EAB308" />
            <Text style={[styles.unlockTitle, { color: colors.text }]}>
              Add {TARGET_ITEMS} items to unlock your{'\n'}personalized styling
            </Text>
          </View>
          <Text style={[styles.unlockCounter, { color: colors.textMuted }]}>
            {Math.min(stats.total, TARGET_ITEMS)} / {TARGET_ITEMS}
          </Text>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.max(5, Math.round(progressRatio * 100))}%`,
                backgroundColor: '#2563EB',
              },
            ]}
          />
        </View>

        <Pressable
          onPress={() => onNavigate('Add')}
          style={({ pressed }) => [
            styles.primaryAddBtn,
            { backgroundColor: '#141416', opacity: pressed ? 0.9 : 1 },
          ]}>
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.primaryAddText}>Add item</Text>
        </Pressable>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Your Closet</Text>
        <Pressable onPress={() => onNavigate('Wardrobe')} style={styles.viewAllBtn}>
          <Text style={[styles.viewAllText, { color: colors.textMuted }]}>
            {stats.total} items · {stats.ready} ready
          </Text>
          <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
        <Pressable
          onPress={() => onNavigate('Add')}
          style={({ pressed }) => [
            styles.addTileCard,
            { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.88 : 1 },
          ]}>
          <View style={styles.addTileCircle}>
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </View>
          <Text style={[styles.addTileText, { color: colors.text }]}>Add items</Text>
        </Pressable>

        {recentGarments.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => router.push({ pathname: '/garment/[id]', params: { id: item.id } })}
            style={({ pressed }) => [
              styles.garmentCard,
              { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.9 : 1 },
            ]}>
            <View style={[styles.garmentBox, { backgroundColor: colors.surfaceMuted }]}>
              <Image
                source={{ uri: item.imageUrl }}
                style={styles.garmentImg}
                contentFit="contain"
                transition={150}
              />
            </View>
            <Text style={[styles.garmentTitle, { color: colors.text }]} numberOfLines={1}>
              {item.category}
            </Text>
            <Text style={[styles.garmentMeta, { color: colors.textMuted }]} numberOfLines={1}>
              {item.isAvailable ? 'Ready' : `Laundry (${stats.laundry})`}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Outfit Ideas</Text>
        <Pressable onPress={() => onNavigate('Outfits')} style={styles.viewAllBtn}>
          <Text style={[styles.viewAllText, { color: colors.textMuted }]}>Dress me</Text>
          <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
        </Pressable>
      </View>

      <View style={styles.ideasGrid}>
        <Pressable
          onPress={() => onNavigate('Outfits')}
          style={[styles.ideaCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.ideaBadge, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="sparkles-outline" size={22} color={colors.text} />
          </View>
          <Text style={[styles.ideaTitle, { color: colors.text }]}>Daily Look</Text>
          <Text style={[styles.ideaSub, { color: colors.textMuted }]}>Curated for today</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('TryOn')}
          style={[styles.ideaCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.ideaBadge, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="body-outline" size={22} color={colors.text} />
          </View>
          <Text style={[styles.ideaTitle, { color: colors.text }]}>Photo Try-On</Text>
          <Text style={[styles.ideaSub, { color: colors.textMuted }]}>Test fit on selfie</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl + 12,
    gap: Spacing.lg,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  greetingTitle: {
    fontSize: 25,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  locInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  topIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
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
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  quickItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  quickCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  unlockCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md + 2,
    gap: Spacing.md,
  },
  unlockTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  unlockLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
  },
  unlockTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    flex: 1,
  },
  unlockCounter: {
    fontSize: 14,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  primaryAddBtn: {
    height: 50,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryAddText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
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
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '600',
  },
  carousel: {
    gap: Spacing.sm + 2,
  },
  addTileCard: {
    width: 126,
    height: 178,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  addTileCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#141416',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTileText: {
    fontSize: 14,
    fontWeight: '700',
  },
  garmentCard: {
    width: 130,
    height: 178,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 8,
    gap: 4,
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
  garmentTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'capitalize',
    marginTop: 2,
  },
  garmentMeta: {
    fontSize: 11,
    fontWeight: '500',
  },
  ideasGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm + 2,
  },
  ideaCard: {
    flex: 1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 6,
  },
  ideaBadge: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  ideaTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  ideaSub: {
    fontSize: 12,
  },
});