// Wardrobe tab: the user's clothes as a grid, with search and category filters.

import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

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

export default function WardrobeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { garments, loading, error, refresh } = useGarments();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string>('all');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return garments.filter((g) => {
      if (group !== 'all' && groupOf(g.category) !== group) return false;
      if (!q) return true;
      return (g.category + ' ' + g.colors.join(' ') + ' ' + g.pattern).toLowerCase().includes(q);
    });
  }, [garments, query, group]);

  return (
    <Screen>
      <Text style={[Typography.title, { color: colors.text }]}>My Wardrobe</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search e.g. blue shirt"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, Typography.body, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
      />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {GROUPS.map((g) => (
            <Chip key={g.key} label={g.label} selected={group === g.key} onPress={() => setGroup(g.key)} />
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
          numColumns={2}
          columnWrapperStyle={styles.column}
          contentContainerStyle={styles.list}
          refreshing={loading}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <View style={styles.cell}>
              <GarmentCard garment={item} onPress={() => router.push({ pathname: '/garment/[id]', params: { id: item.id } })} />
            </View>
          )}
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
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 44 },
  chips: { gap: Spacing.sm },
  list: { gap: Spacing.md, paddingBottom: Spacing.xl },
  column: { gap: Spacing.md },
  cell: { flex: 1 },
  center: { marginTop: Spacing.xxl },
  empty: { alignItems: 'center', gap: Spacing.md, marginTop: Spacing.xxl },
});
