// Whering & Acloset inspired digital closet: 2/3-column grid toggle, studio cutout cards,
// category tabs with counts, availability pills, and pill search bar.

import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { GarmentCard } from '@/components/GarmentCard';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { GROUPS, groupOf } from '@/lib/categories';
import { useGarments } from '@/state/GarmentsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type StatusFilter = 'all' | 'ready' | 'laundry' | 'review';

export default function WardrobeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { garments, loading, error, refresh } = useGarments();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [columns, setColumns] = useState<2 | 3>(2);

  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = { all: garments.length };
    for (const g of garments) {
      const k = groupOf(g.category);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    return counts;
  }, [garments]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return garments.filter((g) => {
      if (group !== 'all' && groupOf(g.category) !== group) return false;
      if (status === 'ready' && !g.isAvailable) return false;
      if (status === 'laundry' && g.isAvailable) return false;
      if (status === 'review' && g.userVerified) return false;
      if (!q) return true;
      return (g.category + ' ' + g.colors.join(' ') + ' ' + g.pattern).toLowerCase().includes(q);
    });
  }, [garments, query, group, status]);

  return (
    <Screen padded={false}>
      <View style={styles.container}>
        {/* Editorial Closet Header */}
        <View style={styles.header}>
          <View>
            <Text style={[Typography.kicker, { color: colors.textMuted }]}>DIGITAL CLOSET</Text>
            <View style={styles.titleRow}>
              <Text style={[Typography.title, { color: colors.text }]}>My Wardrobe</Text>
              <View style={[styles.countPill, { backgroundColor: colors.lime }]}>
                <Text style={[styles.countText, { color: colors.onLime }]}>{garments.length}</Text>
              </View>
            </View>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${columns === 2 ? 3 : 2} column grid`}
              onPress={() => setColumns((c) => (c === 2 ? 3 : 2))}
              style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name={columns === 2 ? 'grid-outline' : 'apps-outline'} size={18} color={colors.text} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add clothes"
              onPress={() => router.push('/add')}
              style={[styles.iconBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}>
              <Ionicons name="add" size={20} color={colors.onAccent} />
            </Pressable>
          </View>
        </View>

        {/* Pill Search Bar */}
        <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search item, colour, pattern..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, Typography.body, { color: colors.text }]}
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* Category Filter Tabs */}
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {GROUPS.map((g) => {
              const count = groupCounts[g.key] ?? 0;
              return (
                <Chip
                  key={g.key}
                  label={count > 0 ? `${g.label} · ${count}` : g.label}
                  selected={group === g.key}
                  onPress={() => setGroup(g.key)}
                />
              );
            })}
          </ScrollView>
        </View>

        {/* Status Filter Strip */}
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusRow}>
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'ready', label: 'Ready to wear' },
                { key: 'laundry', label: 'In laundry' },
                { key: 'review', label: 'Needs review' },
              ] as const
            ).map((s) => {
              const active = status === s.key;
              return (
                <Pressable
                  key={s.key}
                  onPress={() => setStatus(s.key)}
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: active ? colors.limeSoft : 'transparent',
                      borderColor: active ? colors.border : 'transparent',
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.caption,
                      { color: active ? colors.text : colors.textMuted, fontWeight: active ? '700' : '500' },
                    ]}>
                    {s.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: colors.surface, borderColor: colors.error }]}>
            <Text style={[Typography.caption, { color: colors.error, flex: 1 }]}>{error}</Text>
            <Button title="Retry" compact variant="secondary" onPress={refresh} />
          </View>
        ) : null}

        {loading && garments.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
            <Text style={[Typography.caption, { color: colors.textMuted }]}>Opening your closet...</Text>
          </View>
        ) : (
          <FlatList
            key={columns}
            data={shown}
            keyExtractor={(g) => g.id}
            numColumns={columns}
            columnWrapperStyle={styles.column}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            refreshing={loading}
            onRefresh={refresh}
            renderItem={({ item }) => (
              <View style={styles.cell}>
                <GarmentCard
                  garment={item}
                  compact={columns === 3}
                  onPress={() => router.push({ pathname: '/garment/[id]', params: { id: item.id } })}
                />
              </View>
            )}
            ListEmptyComponent={
              <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.studioTile }]}>
                  <Ionicons name="shirt-outline" size={26} color={colors.text} />
                </View>
                <Text style={[Typography.heading, { color: colors.text, textAlign: 'center' }]}>
                  {garments.length === 0 ? 'Your digital closet is empty' : 'Nothing matches that filter'}
                </Text>
                <Text style={[Typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
                  {garments.length === 0
                    ? 'Snap a photo of one item or a full outfit and we will cut out & tag every piece.'
                    : 'Try clearing your search or switching category filters.'}
                </Text>
                {garments.length === 0 ? (
                  <Button title="Add your first clothes" icon="camera-outline" onPress={() => router.push('/add')} />
                ) : (
                  <Button
                    title="Reset filters"
                    variant="secondary"
                    compact
                    onPress={() => {
                      setQuery('');
                      setGroup('all');
                      setStatus('all');
                    }}
                  />
                )}
              </View>
            }
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, gap: Spacing.sm + 2 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  countPill: {
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  countText: {
    fontSize: 12,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 6,
  },
  chips: {
    gap: Spacing.xs + 2,
  },
  statusRow: {
    gap: Spacing.xs,
  },
  statusPill: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  list: {
    gap: Spacing.sm + 2,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xxl,
  },
  column: {
    gap: Spacing.sm + 2,
  },
  cell: {
    flex: 1,
  },
  center: {
    marginTop: Spacing.xxl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  emptyCard: {
    marginTop: Spacing.xl,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
