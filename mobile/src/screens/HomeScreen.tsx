import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/hooks/useTheme';
import { getAccessToken } from '@/lib/supabase';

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
  onLocationChange?: (location: string) => void;
  onNavigate: (route: 'Ask' | 'Add' | 'Measurements' | 'TryOn' | 'Wardrobe') => void;
}

export default function HomeScreen({
  apiBaseUrl,
  initialLocation = 'Lahore',
  garmentCount = 0,
  onLocationChange,
  onNavigate,
}: HomeScreenProps) {
  const { colors, isDark } = useTheme();
  const [locationInput, setLocationInput] = useState(initialLocation);
  const [weather, setWeather] = useState<{
    place?: string;
    condition?: string;
    tmax?: number;
    tmin?: number;
    temp?: number;
    rain?: number;
    summary?: string;
    ok?: boolean;
  } | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState('');

  useEffect(() => {
    setLocationInput(initialLocation);
  }, [initialLocation]);

  const loadWeather = async (rawLoc = locationInput) => {
    setLoadingWeather(true);
    setWeatherError('');
    try {
      const parsed = parseLocationInput(rawLoc, 'Lahore');
      onLocationChange?.(rawLoc.trim() || 'Lahore');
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
      if (res.ok) {
        const data = await res.json();
        setWeather(data);
        if (data.ok === false) {
          setWeatherError('Could not match that location — showing fallback 25°C.');
        }
      } else {
        setWeatherError('Weather server did not respond.');
      }
    } catch {
      setWeatherError('Cannot reach API server right now.');
    } finally {
      setLoadingWeather(false);
    }
  };

  useEffect(() => {
    loadWeather(initialLocation || 'Lahore');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tempDisplay =
    weather?.tmax != null && weather?.tmin != null
      ? `${Math.round(weather.tmin)}° – ${Math.round(weather.tmax)}°C`
      : weather?.temp != null
      ? `${Math.round(weather.temp)}°C`
      : '— °C';

  return (
    <ScrollView style={[styles.screen, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      {/* Hero Weather & Location Card */}
      <View style={[styles.heroCard, { backgroundColor: isDark ? '#1E1B18' : '#1C1B19', borderColor: colors.border }]}>
        <View style={styles.heroTop}>
          <Text style={[styles.kicker, { color: colors.accent }]}>SMART WARDROBE · LIVE WEATHER</Text>
          <View style={styles.badge}>
            <Ionicons name="shirt-outline" size={13} color="#F4EFE7" />
            <Text style={styles.badgeText}>{garmentCount} items</Text>
          </View>
        </View>

        <Text style={styles.heroTemp}>{tempDisplay}</Text>
        <Text style={styles.heroCondition}>
          {weather?.place || locationInput || 'Lahore'} · {weather?.condition || 'Loading weather...'}
        </Text>
        <Text style={styles.heroMeta}>
          Rain chance: {weather?.rain ?? 0}% · Supports city name, lat,lon, or Google Maps link
        </Text>

        {/* City name, Google Maps link, or lat,lon input */}
        <View style={styles.locRow}>
          <TextInput
            style={styles.locInput}
            placeholder="City (Lahore), Maps URL, or lat,lon"
            placeholderTextColor="#9ca3af"
            value={locationInput}
            onChangeText={setLocationInput}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={() => loadWeather(locationInput)}
          />
          <TouchableOpacity
            style={[styles.locBtn, { backgroundColor: colors.accent }]}
            onPress={() => loadWeather(locationInput)}
            disabled={loadingWeather}
          >
            {loadingWeather ? (
              <ActivityIndicator color={colors.onAccent} size="small" />
            ) : (
              <Text style={[styles.locBtnText, { color: colors.onAccent }]}>Update</Text>
            )}
          </TouchableOpacity>
        </View>
        {weatherError ? <Text style={styles.errText}>{weatherError}</Text> : null}
      </View>

      {/* Attractive Quick Action Grid */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick Actions</Text>
      <View style={styles.grid}>
        <TouchableOpacity
          style={[styles.tile, { backgroundColor: colors.accent, borderColor: colors.accent }]}
          onPress={() => onNavigate('Ask')}
        >
          <Ionicons name="chatbubble-ellipses" size={22} color={colors.onAccent} style={styles.tileIcon} />
          <Text style={[styles.tileTitle, { color: colors.onAccent }]}>Ask AI Stylist</Text>
          <Text style={[styles.tileSub, { color: colors.onAccent, opacity: 0.85 }]}>Weather & occasion outfit ideas</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => onNavigate('Add')}
        >
          <Ionicons name="camera" size={22} color={colors.accent} style={styles.tileIcon} />
          <Text style={[styles.tileTitle, { color: colors.text }]}>Add Garments</Text>
          <Text style={[styles.tileSub, { color: colors.textMuted }]}>Single item or full outfit photo</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => onNavigate('TryOn')}
        >
          <Ionicons name="body" size={22} color={colors.accent} style={styles.tileIcon} />
          <Text style={[styles.tileTitle, { color: colors.text }]}>Virtual Try-On</Text>
          <Text style={[styles.tileSub, { color: colors.textMuted }]}>Single cloth or complete outfit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => onNavigate('Measurements')}
        >
          <Ionicons name="resize" size={22} color={colors.accent} style={styles.tileIcon} />
          <Text style={[styles.tileTitle, { color: colors.text }]}>Measurements</Text>
          <Text style={[styles.tileSub, { color: colors.textMuted }]}>cm · in · ft+in & fit profile</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.wardrobeBanner, { backgroundColor: colors.surface, borderColor: colors.border }]}
        onPress={() => onNavigate('Wardrobe')}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.tileTitle, { color: colors.text }]}>Open My Wardrobe ({garmentCount})</Text>
          <Text style={[styles.tileSub, { color: colors.textMuted }]}>Browse items, edit tags, or mark laundry</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingTop: 20, paddingBottom: 36 },
  heroCard: {
    borderRadius: 22,
    padding: 20,
    marginBottom: 22,
    borderWidth: 1,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { color: '#F4EFE7', fontSize: 12, fontWeight: '600' },
  heroTemp: { color: '#ffffff', fontSize: 34, fontWeight: '800' },
  heroCondition: { color: '#F4EFE7', fontSize: 16, fontWeight: '600', marginTop: 4 },
  heroMeta: { color: '#B9B1A5', fontSize: 12, marginTop: 6, marginBottom: 14 },
  locRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  locInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    color: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  locBtn: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minWidth: 74,
    alignItems: 'center',
  },
  locBtnText: { fontWeight: '700', fontSize: 13 },
  errText: { color: '#fca5a5', fontSize: 12, marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    width: '48%',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
  },
  tileIcon: { marginBottom: 10 },
  tileTitle: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  tileSub: { fontSize: 12 },
  wardrobeBanner: {
    marginTop: 14,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
});
