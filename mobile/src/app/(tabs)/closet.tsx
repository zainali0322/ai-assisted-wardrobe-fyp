import React, { useCallback, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import BrandRefreshLogo from '@/components/BrandRefreshLogo';
import { useGarments } from '@/state/GarmentsContext';
import { useTheme } from '@/theme/ThemeProvider';
import { Typography } from '@/theme/typography';

const FILTERS = ['all', 'top', 'bottom', 'shoes', 'accessory'] as const;
type FilterType = (typeof FILTERS)[number];

export default function ClosetScreen() {
  const { garments, refresh } = useGarments();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();
  const { colors } = useTheme();

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setTimeout(() => setRefreshing(false), 600);
    }
  }, [refresh]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return garments.filter((g: any) => {
      const cat = String(g.category || '').toLowerCase();
      const label = String(g.name || g.category || '').toLowerCase();
      const okCat = filter === 'all' || cat.includes(filter);
      const okQ = !q || label.includes(q);
      return okCat && okQ;
    });
  }, [garments, filter, query]);

  const goalProgress = Math.min(garments.length, 2);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 100 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="transparent"
          colors={['transparent']}
        />
      }>
      <BrandRefreshLogo refreshing={refreshing} size={64} />

      <View style={styles.headerRow}>
        <Text style={[Typography.h1, { color: colors.text }]}>Items</Text>
        <Text style={{ color: colors.text + '99' }}>{goalProgress}/2</Text>
      </View>

      <Text style={{ paddingHorizontal: 20, color: colors.text + '99' }}>
        Add 2 items to your closet to complete starter goal.
      </Text>

      <View style={styles.chipsRow}>
        {['Import items', 'Style stats', 'Wishlist', 'Beautify'].map((label) => (
          <View key={label} style={[styles.chip, { backgroundColor: colors.card }]}>
            <Text style={{ color: colors.text, fontSize: 12 }}>{label}</Text>
          </View>
        ))}
      </View>

      <TextInput
        placeholder="Search items..."
        placeholderTextColor={colors.text + '66'}
        value={query}
        onChangeText={setQuery}
        style={[styles.search, { color: colors.text, borderColor: colors.border }]}
      />

      <View style={styles.filterRow}>
        {FILTERS.map((f) => (
          <Pressable
            key={f}
            onPress={() => setFilter(f)}
            style={[
              styles.filterBtn,
              { borderColor: colors.border },
              filter === f && { backgroundColor: colors.text, borderColor: colors.text },
            ]}>
            <Text style={{ color: filter === f ? colors.background : colors.text, fontSize: 13 }}>
              {f.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 ? (
        <Text style={{ textAlign: 'center', marginTop: 40, color: colors.text + '99' }}>
          No items yet. Tap + to add.
        </Text>
      ) : (
        <View style={styles.grid}>
          {filtered.map((item: any) => (
            <Pressable
              key={String(item.id)}
              style={[styles.card, { backgroundColor: colors.card }]}
              onPress={() => router.push(`/closet/${item.id}`)}>
              <Image
                source={{ uri: item.image_url || item.imageUrl }}
                style={styles.cardImage}
                resizeMode="cover"
              />
              <Text style={{ fontWeight: '600', color: colors.text }} numberOfLines={1}>
                {item.name || item.category}
              </Text>
              <Text style={{ fontSize: 12, color: colors.text + '99' }}>
                {item.brand || 'No brand'}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
  },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, gap: 10, marginTop: 12 },
  chip: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12 },
  search: { margin: 20, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    gap: 8,
    marginBottom: 12,
  },
  filterBtn: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    justifyContent: 'space-between',
  },
  card: { width: '48.2%', borderRadius: 14, padding: 10, marginBottom: 12 },
  cardImage: {
    width: '100%',
    height: 140,
    borderRadius: 10,
    marginBottom: 8,
    backgroundColor: '#eee',
  },
});
