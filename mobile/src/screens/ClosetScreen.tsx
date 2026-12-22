import React, { useState } from 'react';
import {
  FlatList,
  Image,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { tokens } from '../../theme/tokens';
import { AppIcon } from '../../components/AppIcon';
import { ClosetItem } from '../../utils/outfitCombiner';

const FILTERS = ['All', 'Top', 'Bottom', 'Layer', 'Shoes'] as const;

export function ClosetScreen({ items }: { items: ClosetItem[] }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');

  const visible = items.filter((item) => {
    const matchesCat = filter === 'All' || item.category.toLowerCase() === filter.toLowerCase();
    const matchesQuery = item.title.toLowerCase().includes(query.trim().toLowerCase());
    return matchesCat && matchesQuery;
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Closet</Text>
        <Text style={styles.count}>{items.length} items</Text>
      </View>

      <View style={styles.searchBox}>
        <AppIcon name="search" size={16} color={tokens.colors.inkMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search shirts, denim, jackets..."
          placeholderTextColor={tokens.colors.inkMuted}
          style={styles.searchInput}
        />
      </View>

      <View style={styles.chips}>
        {FILTERS.map((f) => {
          const active = filter === f;
          return (
            <TouchableOpacity
              key={f}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{f}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <FlatList
        data={visible}
        numColumns={2}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={{ gap: 12 }}
        renderItem={({ item }) => {
          const isDeadStock = (item.daysSinceWorn || 0) >= 45;
          return (
            <View style={styles.card}>
              <View style={styles.imgWrap}>
                <Image source={{ uri: item.imageUrl }} style={styles.img} resizeMode="cover" />
                {isDeadStock ? (
                  <View style={styles.deadBadge}>
                    <Text style={styles.deadText}>DEAD STOCK</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.fitPill}>
                <Text style={styles.fitText}>Good Fit</Text>
              </View>
              <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.itemMeta}>{item.color}</Text>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.colors.canvas },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', padding: 16, paddingBottom: 8 },
  title: { fontSize: 24, fontWeight: '700', color: tokens.colors.ink },
  count: { fontSize: 13, color: tokens.colors.inkMuted },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
  },
  searchInput: { flex: 1, fontSize: 14, color: tokens.colors.ink },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
  },
  chipActive: { backgroundColor: tokens.colors.indigo, borderColor: tokens.colors.indigo },
  chipText: { fontSize: 12, fontWeight: '600', color: tokens.colors.ink },
  chipTextActive: { color: '#FFFFFF' },
  grid: { paddingHorizontal: 16, paddingBottom: 116, gap: 12 },
  card: {
    flex: 1,
    backgroundColor: tokens.colors.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    padding: 8,
  },
  imgWrap: { height: 150, borderRadius: tokens.radius.md, overflow: 'hidden', backgroundColor: tokens.colors.surfaceMuted },
  img: { width: '100%', height: '100%' },
  deadBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: tokens.colors.deadStockText,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  deadText: { color: '#FFFFFF', fontSize: 9, fontWeight: '700' },
  fitPill: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.goodFitBg,
  },
  fitText: { fontSize: 10, fontWeight: '700', color: tokens.colors.goodFitText },
  itemTitle: { fontSize: 13, fontWeight: '700', color: tokens.colors.ink, marginTop: 4 },
  itemMeta: { fontSize: 11, color: tokens.colors.inkMuted, textTransform: 'capitalize' },
});
