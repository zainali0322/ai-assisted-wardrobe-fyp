// Wardrobe tab: the user's clothes as a grid, with search, category/laundry filters, quick toggle, and multi-select.

import { Ionicons } from '@/components/Icon';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BrandRefreshLogo } from '@/components/BrandRefreshLogo';
import { Button } from '@/components/Button';
import { GarmentCard } from '@/components/GarmentCard';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { GROUPS, groupOf } from '@/lib/categories';
import { useGarments } from '@/state/GarmentsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function WardrobeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { garments, loading, error, refresh, update: updateGarment, remove: removeGarment } = useGarments();

  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyBatch, setBusyBatch] = useState(false);

  const selectionMode = selectedIds.length > 0;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return garments.filter((g) => {
      if (group === 'laundry' && g.isAvailable !== false) return false;
      if (group !== 'all' && group !== 'laundry' && groupOf(g.category) !== group) return false;
      if (!q) return true;
      return (g.category + ' ' + g.colors.join(' ') + ' ' + g.pattern).toLowerCase().includes(q);
    });
  }, [garments, query, group]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const handleQuickLaundry = useCallback(
    async (item: any) => {
      const nextAvailable = item.isAvailable === false;
      try {
        await updateGarment(item.id, { isAvailable: nextAvailable });
      } catch (e) {
        Alert.alert('Update Failed', e instanceof Error ? e.message : 'Could not update laundry status.');
      }
    },
    [updateGarment],
  );

  const handleBatchLaundry = useCallback(
    async (markLaundry: boolean) => {
      if (selectedIds.length === 0) return;
      setBusyBatch(true);
      try {
        await Promise.all(selectedIds.map((id) => updateGarment(id, { isAvailable: !markLaundry })));
        clearSelection();
      } catch (e) {
        Alert.alert('Batch Update Failed', e instanceof Error ? e.message : 'Could not update selected items.');
      } finally {
        setBusyBatch(false);
      }
    },
    [selectedIds, updateGarment, clearSelection],
  );

  const handleBatchDelete = useCallback(() => {
    if (selectedIds.length === 0) return;
    Alert.alert(
      'Delete Selected',
      `Remove ${selectedIds.length} selected garment(s) from your wardrobe?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusyBatch(true);
            try {
              await Promise.all(selectedIds.map((id) => removeGarment(id)));
              clearSelection();
            } catch (e) {
              Alert.alert('Delete Failed', e instanceof Error ? e.message : 'Could not delete selected items.');
            } finally {
              setBusyBatch(false);
            }
          },
        },
      ],
    );
  }, [selectedIds, removeGarment, clearSelection]);

  return (
    <Screen>
      <BrandRefreshLogo refreshing={loading && garments.length > 0} />
      {selectionMode ? (
        <View style={[styles.batchBar, { backgroundColor: colors.surface, borderColor: colors.accent }]}>
          <View style={styles.batchLeft}>
            <Pressable onPress={clearSelection} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
            <Text style={[Typography.label, { color: colors.text }]}>{selectedIds.length} selected</Text>
          </View>
          <View style={styles.batchActions}>
            <Pressable
              disabled={busyBatch}
              onPress={() => handleBatchLaundry(true)}
              style={[styles.batchBtn, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={[styles.batchBtnText, { color: colors.text }]}>Laundry</Text>
            </Pressable>
            <Pressable
              disabled={busyBatch}
              onPress={() => handleBatchLaundry(false)}
              style={[styles.batchBtn, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={[styles.batchBtnText, { color: colors.text }]}>Available</Text>
            </Pressable>
            <Pressable
              disabled={busyBatch}
              onPress={handleBatchDelete}
              style={[styles.batchBtn, { backgroundColor: colors.error }]}>
              <Text style={[styles.batchBtnText, { color: '#fff' }]}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.titleRow}>
          <Text style={[styles.bigTitle, { color: colors.text }]}>Closet</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>{garments.length} items</Text>
        </View>
      )}

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search e.g. blue shirt"
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          Typography.body,
          { color: colors.text, backgroundColor: colors.surface, borderColor: colors.surface },
        ]}
      />

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[...GROUPS, { key: 'laundry', label: 'Laundry' }].map((g) => (
            <Pressable key={g.key} onPress={() => setGroup(g.key)} style={{ paddingVertical: 8, marginRight: 16, borderBottomWidth: 2, borderBottomColor: group === g.key ? colors.text : 'transparent' }}>
              <Text style={{ fontSize: 15, fontWeight: group === g.key ? '700' : '400', color: group === g.key ? colors.text : colors.textMuted }}>{g.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}

      {loading && garments.length === 0 ? (
        <ActivityIndicator color={colors.accent} style={styles.center} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(g) => g.id}
          numColumns={3}
          columnWrapperStyle={styles.column}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={refresh}
              tintColor="transparent"
              colors={['transparent']}
              progressBackgroundColor="transparent"
            />
          }
          renderItem={({ item }) => {
            const isSelected = selectedSet.has(item.id);
            const inLaundry = item.isAvailable === false;
            return (
              <View style={styles.cell}>
                <Pressable
                  onLongPress={() => toggleSelect(item.id)}
                  onPress={() => {
                    if (selectionMode) {
                      toggleSelect(item.id);
                    } else {
                      router.push({ pathname: '/garment/[id]', params: { id: item.id } });
                    }
                  }}
                  style={[
                    styles.cardWrap,
                    isSelected && { borderColor: colors.accent, borderWidth: 2, borderRadius: Radius.lg },
                  ]}>
                  <GarmentCard
                    garment={item}
                    onPress={() => {
                      if (selectionMode) {
                        toggleSelect(item.id);
                      } else {
                        router.push({ pathname: '/garment/[id]', params: { id: item.id } });
                      }
                    }}
                  />
                </Pressable>

                <Pressable
                  onPress={() => handleQuickLaundry(item)}
                  hitSlop={6}
                  style={[
                    styles.laundryBadge,
                    {
                      backgroundColor: inLaundry ? colors.warning : 'rgba(0,0,0,0.62)',
                    },
                  ]}>
                  <Ionicons name={inLaundry ? 'water' : 'shirt-outline'} size={12} color="#fff" />
                  
                </Pressable>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[Typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
                {garments.length === 0 ? 'Your wardrobe is empty. Add your first clothes!' : 'No items match your search.'}
              </Text>
              {garments.length === 0 ? <Button title="Add clothes" icon="add" onPress={() => router.push('/add')} /> : null}
            </View>
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  bigTitle: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.6 },
  input: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.lg, minHeight: 48 },
  chips: { gap: Spacing.sm },
  list: { gap: Spacing.md, paddingBottom: Spacing.xl },
  column: { gap: '2.6%' },
  cell: { width: '31.6%', position: 'relative' },
  cardWrap: { overflow: 'hidden' },
  laundryBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  laundryBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  batchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  batchLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  batchActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  batchBtn: {
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: Radius.md,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  batchBtnText: { fontSize: 12, fontWeight: '700' },
  center: { marginTop: Spacing.xxl },
  empty: { alignItems: 'center', gap: Spacing.md, marginTop: Spacing.xxl },
});