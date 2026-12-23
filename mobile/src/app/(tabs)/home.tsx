import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import HomeScreen from '@/screens/HomeScreen';
import { API_BASE_URL } from '@/config';
import { getAccessToken } from '@/lib/supabase';
import { useGarments } from '@/state/GarmentsContext';
import { useSettings } from '@/state/SettingsContext';

const API = API_BASE_URL.replace(/\/+$/, '');
const CITY_DETECTED_KEY = 'city_auto_detected_once';

export async function detectCityFromLocation(): Promise<string | null> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;

  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  const places = await Location.reverseGeocodeAsync({
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
  });
  const first = places[0];
  return first?.city || first?.subregion || first?.region || null;
}

export default function HomeRoute() {
  const { refresh } = useGarments();
  const { city, setCity } = useSettings();
  const [temp, setTemp] = useState<number | null>(null);
  const [rain, setRain] = useState<number>(0);

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => {});
    }, [refresh]),
  );

  // Ask for location once on first launch if the user hasn't picked a city yet.
  useEffect(() => {
    let active = true;
    (async () => {
      const [alreadyDetected, savedCity] = await Promise.all([
        AsyncStorage.getItem(CITY_DETECTED_KEY),
        AsyncStorage.getItem('city'),
      ]);
      if (alreadyDetected || savedCity) return;
      await AsyncStorage.setItem(CITY_DETECTED_KEY, '1');
      const detected = await detectCityFromLocation();
      if (active && detected) setCity(detected);
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, [setCity]);

  // Fetched each time Home is opened or city changes.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const token = await getAccessToken();
        const res = await fetch(`${API}/weather/live?city=${encodeURIComponent(city)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const w = res.ok ? await res.json() : null;
        if (active && w?.temp != null) {
          setTemp(Math.round(w.temp));
          setRain(Number(w.rain ?? 0));
        }
      })().catch(() => {});
      return () => {
        active = false;
      };
    }, [city]),
  );

  const weatherLabel = temp != null ? `${city} · ${temp}°C` : city;

  return <HomeScreen weatherLabel={weatherLabel} weatherRain={rain} />;
}
