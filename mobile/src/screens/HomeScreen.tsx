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
    return { total, ready, laundry };
  }, [garmentCount, garments]);

  const recentGarments = useMemo(() => garments.slice(0, 8), [garments]);

  const tempDisplay =
    weather?.tmax != null && weather?.tmin != null
      ? `${Math.round(weather.tmin)}°–${Math.round(weather.tmax)}°`
      : weather?.temp != null
      ? `${Math.round(weather.temp)}°`
      : '—°';

  const weatherLine = useMemo(() => {
    const cond = weather?.condition || (loadingWeather ? 'Checking local forecast' : 'Pleasant day');
    const rainPart = weather?.rain != null ? `${weather.rain}% rain chance` : 'local forecast';
    const piecesPart = `Build curated outfits from your ${stats.total} ${stats.total === 1 ? 'piece' : 'pieces'}.`;
    return `${cond} · ${rainPart}. ${piecesPart}`;
  }, [weather, loadingWeather, stats.total]);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View
        style={[
          styles.heroCard,
          Shadows.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.studioKicker, { color: colors.textMuted }]}>
              DAILY DRESS ME STUDIO
            </Text>
            <Text style={[styles.heroTitle, { color: colors.text }]}>
              What are we{'\n'}wearing today?
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open profile settings"
            onPress={() => onNavigate('Profile')}
            style={({ pressed }) => [
              styles.settingsBtn,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
                opacity: pressed ? 0.82 : 1,
              },
            ]}>
            <Ionicons name="settings-outline" size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.metaRow}>
          <Pressable
            onPress={() => setEditingLoc((v) => !v)}
            style={[styles.locChip, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
            <Ionicons name="location-outline" size={13} color={colors.textMuted} />
            <Text style={[Typography.caption, { color: colors.text, fontWeight: '600' }]} numberOfLines={1}>
              {weather?.place || locationInput || 'Lahore'}
            </Text>
            <Ionicons name={editingLoc ? 'chevron-up' : 'chevron-down'} size={12} color={colors.textMuted} />
          </Pressable>

          <View style={[styles.tempPill, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
            {loadingWeather ? (
              <ActivityIndicator size="small" color={colors.text} />
            ) : (
              <>
                <Ionicons name="partly-sunny-outline" size={14} color={colors.text} />
                <Text style={[Typography.caption, { color: colors.text, fontWeight: '700' }]}>
                  {tempDisplay}
                </Text>
              </>
            )}
          </View>
        </View>

        <Text style={[styles.heroSubtitle, { color: colors.textMuted }]}>{weatherLine}</Text>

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
              styles.dressMeBtn,
              { backgroundColor: colors.accent, opacity: pressed ? 0.88 : 1 },
            ]}>
            <Ionicons name="sparkles-outline" size={17} color={colors.onAccent} />
            <Text style={[styles.dressMeText, { color: colors.onAccent }]}>Dress Me</Text>
          </Pressable>

          <Pressable
            onPress={() => onNavigate('Ask')}
            style={({ pressed }) => [
              styles.askStylistBtn,
              {
                backgroundColor: colors.limeSoft,
                borderColor: colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}>
            <Ionicons name="chatbubble-ellipses-outline" size={17} color={colors.text} />
            <Text style={[styles.askStylistText, { color: colors.text }]}>Ask Stylist</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.statsRow}>
        <Pressable
          onPress={() => onNavigate('Wardrobe')}
          style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.statValue, { color: colors.text }]}>{stats.total}</Text>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>In Closet</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('Wardrobe')}
          style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.statValue, { color: colors.success }]}>{stats.ready}</Text>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>Ready</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('Wardrobe')}
          style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.statValue, { color: colors.warning }]}>{stats.laundry}</Text>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>Laundry</Text>
        </Pressable>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Your Closet</Text>
        <Pressable onPress={() => onNavigate('Wardrobe')} style={styles.viewAllBtn}>
          <Text style={[styles.viewAllText, { color: colors.textMuted }]}>View all</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.textMuted} />
        </Pressable>
      </View>

      {recentGarments.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
          <Pressable
            onPress={() => onNavigate('Add')}
            style={({ pressed }) => [
              styles.addItemCard,
              {
                backgroundColor: colors.limeSoft,
                borderColor: colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}>
            <View style={[styles.addCircle, { backgroundColor: 'rgba(0,0,0,0.25)', borderColor: colors.border }]}>
              <Ionicons name="add" size={22} color={colors.text} />
            </View>
            <Text style={[styles.addItemText, { color: colors.text }]}>Add item</Text>
          </Pressable>

          {recentGarments.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => router.push({ pathname: '/garment/[id]', params: { id: item.id } })}
              style={({ pressed }) => [
                styles.closetCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}>
              <View style={[styles.closetStage, { backgroundColor: colors.studioTile }]}>
                <Image
                  source={{ uri: item.imageUrl }}
                  style={styles.closetImg}
                  contentFit="cover"
                  transition={150}
                />
              </View>
              <Text style={[styles.closetLabel, { color: colors.text }]} numberOfLines={1}>
                {item.category}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Pressable
          onPress={() => onNavigate('Add')}
          style={[styles.emptyCloset, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.addCircle, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
            <Ionicons name="add" size={22} color={colors.text} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[Typography.label, { color: colors.text }]}>Add your first item</Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              Snap a single piece or a full outfit — AI crops and tags everything.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      )}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Studio Tools</Text>
      </View>

      <View style={styles.studioGrid}>
        <Pressable
          onPress={() => onNavigate('Add')}
          style={({ pressed }) => [
            styles.studioCard,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.88 : 1 },
          ]}>
          <View style={[styles.studioIconBox, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
            <Ionicons name="camera-outline" size={20} color={colors.text} />
          </View>
          <Text style={[styles.studioCardTitle, { color: colors.text }]}>Scan Clothes</Text>
          <Text style={[styles.studioCardSub, { color: colors.textMuted }]}>Auto-crop & tag items</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('TryOn')}
          style={({ pressed }) => [
            styles.studioCard,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.88 : 1 },
          ]}>
          <View style={[styles.studioIconBox, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
            <Ionicons name="body-outline" size={20} color={colors.text} />
          </View>
          <Text style={[styles.studioCardTitle, { color: colors.text }]}>Virtual Try-On</Text>
          <Text style={[styles.studioCardSub, { color: colors.textMuted }]}>Preview on your photo</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('Outfits')}
          style={({ pressed }) => [
            styles.studioCard,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.88 : 1 },
          ]}>
          <View style={[styles.studioIconBox, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
            <Ionicons name="layers-outline" size={20} color={colors.text} />
          </View>
          <Text style={[styles.studioCardTitle, { color: colors.text }]}>Lookbook</Text>
          <Text style={[styles.studioCardSub, { color: colors.textMuted }]}>Saved outfit collages</Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigate('Measurements')}
          style={({ pressed }) => [
            styles.studioCard,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.88 : 1 },
          ]}>
          <View style={[styles.studioIconBox, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
            <Ionicons name="resize-outline" size={20} color={colors.text} />
          </View>
          <Text style={[styles.studioCardTitle, { color: colors.text }]}>Fit Profile</Text>
          <Text style={[styles.studioCardSub, { color: colors.textMuted }]}>Measurements & fit</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: Spacing.md + 2,
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  heroCard: {
    borderRadius: Radius.xl + 4,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  studioKicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontSize: 32,
    lineHeight: 37,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  locChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    maxWidth: '66%',
  },
  tempPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  heroSubtitle: {
    fontSize: 14,
    lineHeight: 21,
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
  heroActions: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
    marginTop: 2,
  },
  dressMeBtn: {
    flex: 1,
    height: 52,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dressMeText: {
    fontSize: 15,
    fontWeight: '700',
  },
  askStylistBtn: {
    flex: 1,
    height: 52,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  askStylistText: {
    fontSize: 15,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
  },
  statCard: {
    flex: 1,
    borderRadius: Radius.xl,
    borderWidth: 1,
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.md,
    gap: 4,
  },
  statValue: {
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '600',
  },
  carousel: {
    gap: Spacing.sm + 2,
  },
  addItemCard: {
    width: 112,
    height: 162,
    borderRadius: Radius.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  addCircle: {
    width: 46,
    height: 46,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addItemText: {
    fontSize: 13,
    fontWeight: '700',
  },
  closetCard: {
    width: 118,
    height: 162,
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  closetStage: {
    flex: 1,
  },
  closetImg: {
    width: '100%',
    height: '100%',
  },
  closetLabel: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'capitalize',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  emptyCloset: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  studioGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm + 4,
  },
  studioCard: {
    width: '48.4%',
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md + 2,
    gap: 6,
  },
  studioIconBox: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  studioCardTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '700',
  },
  studioCardSub: {
    fontSize: 12,
    lineHeight: 17,
  },
});