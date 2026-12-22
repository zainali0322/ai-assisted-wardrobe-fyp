import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import HomeScreen from '../../screens/HomeScreen';
import { useGarments } from '../../state/GarmentsContext';
import { ClosetItem } from '../../utils/outfitCombiner';

export default function HomeRoute() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { garments, refresh: refreshGarments } = useGarments();
  const [thinking, setThinking] = useState(false);
  const [weatherLabel, setWeatherLabel] = useState('Lahore · 15°C');

  useFocusEffect(
    useCallback(() => {
      refreshGarments().catch(() => {});
    }, [refreshGarments])
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const w = await api.weather(31.5204, 74.3587);
        if (active && w && typeof w.temperature_c === 'number') {
          const city = w.city || 'Lahore';
          setWeatherLabel(`${city} · ${Math.round(w.temperature_c)}°C`);
        }
      } catch {
        // Keep default fallback label when offline or backend is sleeping
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const items: ClosetItem[] = useMemo(() => {
    return garments.map((g, idx) => {
      const cat = (g.category || '').toLowerCase();
      const mappedCategory: ClosetItem['category'] =
        cat.includes('jacket') ||
        cat.includes('coat') ||
        cat.includes('hoodie') ||
        cat.includes('overshirt') ||
        cat.includes('layer')
          ? 'layer'
          : cat.includes('pant') ||
              cat.includes('jean') ||
              cat.includes('trouser') ||
              cat.includes('chino') ||
              cat.includes('bottom') ||
              cat.includes('shalwar')
            ? 'bottom'
            : cat.includes('shoe') ||
                cat.includes('sneaker') ||
                cat.includes('boot') ||
                cat.includes('footwear')
              ? 'shoes'
              : 'top';

      const lastWornMs = g.last_worn_at ? Date.parse(g.last_worn_at) : NaN;
      const daysSinceWorn = Number.isFinite(lastWornMs)
        ? Math.max(0, Math.floor((Date.now() - lastWornMs) / (1000 * 60 * 60 * 24)))
        : 45 + (idx % 3) * 10;

      return {
        id: g.id,
        title: g.title || g.category || `Item #${idx + 1}`,
        category: mappedCategory,
        color: g.color || 'neutral',
        imageUrl:
          g.image_url || 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600',
        daysSinceWorn,
      };
    });
  }, [garments]);

  const userName =
    (profile as { full_name?: string; name?: string } | null)?.full_name ||
    (profile as { full_name?: string; name?: string } | null)?.name ||
    user?.email?.split('@')[0] ||
    'Zain';

  const handleScanAndAdd = async () => {
    setThinking(true);
    try {
      await refreshGarments();
      router.push('/(tabs)/add');
    } finally {
      setThinking(false);
    }
  };

  return (
    <HomeScreen
      userName={userName}
      gender="male"
      weatherLabel={weatherLabel}
      items={items}
      isStylistThinking={thinking}
      onScanAndAdd={handleScanAndAdd}
      onOpenSeeAll={() => router.push('/(tabs)/wardrobe')}
      onSelectCombo={() => router.push('/(tabs)/ask')}
    />
  );
}
