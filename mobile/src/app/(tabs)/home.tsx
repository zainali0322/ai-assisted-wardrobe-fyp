import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import HomeScreen from '@/screens/HomeScreen';
import { API_BASE_URL } from '@/config';
import { getAccessToken } from '@/lib/supabase';
import { useGarments } from '@/state/GarmentsContext';

const API = API_BASE_URL.replace(/\/+$/, '');

export default function HomeRoute() {
  const { refresh } = useGarments();
  const [weather, setWeather] = useState('Lahore');

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => {});
    }, [refresh]),
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const token = await getAccessToken();
      const res = await fetch(`${API}/weather/live?city=Lahore`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const w = res.ok ? await res.json() : null;
      if (active && w?.temp != null) setWeather(`Lahore · ${Math.round(w.temp)}°C`);
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return <HomeScreen weatherLabel={weather} />;
}
