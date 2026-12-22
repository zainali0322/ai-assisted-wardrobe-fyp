// Outfit planner: pick a day of the week, choose clothes from your closet, save the plan.
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { listPlanner, savePlannerDay } from '@/api/client';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { useGarments } from '@/state/GarmentsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

const LIME = '#C8FF00';

function iso(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export default function PlannerScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { garments } = useGarments();
  const [plans, setPlans] = useState<Record<string, string[]>>({});
  const [selectedIdx, setSelectedIdx] = useState(() => (new Date().getDay() + 6) % 7);
  const [editing, setEditing] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const days = useMemo(() => {
    const now = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return {
        key: iso(d),
        short: d.toLocaleDateString('en-US', { weekday: 'short' }),
        long: d.toLocaleDateString('en-US', { weekday: 'long' }),
        label: d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
        num: d.getDate(),
      };
    });
  }, []);

  const loadPlans = useCallback(() => {
    listPlanner()
      .then((entries) => {
        const map: Record<string, string[]> = {};
        for (const e of entries) map[e.date_str] = e.garment_ids;
        setPlans(map);
      })
      .catch(() => setError('Could not load your plans.'));
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const day = days[selectedIdx];
  const byId = useMemo(() => new Map(garments.map((g) => [g.id, g])), [garments]);
  const planned = (plans[day.key] ?? []).map((id) => byId.get(id)).filter((g) => g !== undefined);

  function toggle(id: string) {
    setEditing((cur) => {
      const list = cur ?? [];
      if (list.includes(id)) return list.filter((x) => x !== id);
      return list.length >= 8 ? list : [...list, id];
    });
  }

  async function save() {
    if (!editing) return;
    setBusy(true);
    setError('');
    try {
      await savePlannerDay(day.key, editing);
      setPlans((p) => ({ ...p, [day.key]: editing }));
      setEditing(null);
    } catch {
      setError('Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.top}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
          <View>
            <Text style={[Typography.title, { color: colors.text }]}>{day.long}</Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>{day.label}</Text>
          </View>
        </View>

        <View style={styles.week}>
          {days.map((d, i) => {
            const active = i === selectedIdx;
            const has = (plans[d.key] ?? []).length > 0;
            return (
              <Pressable
                key={d.key}
                onPress={() => {
                  setSelectedIdx(i);
                  setEditing(null);
                }}
                style={[styles.dayCol, active && { backgroundColor: LIME }]}>
                <Text style={[Typography.caption, { color: active ? '#141416' : colors.textMuted }]}>{d.short}</Text>
                <Text style={[Typography.button, { color: active ? '#141416' : colors.text }]}>{d.num}</Text>
                <View style={[styles.dot, { backgroundColor: has ? colors.accent : 'transparent' }]} />
              </Pressable>
            );
          })}
        </View>

        {garments.length === 0 ? (
          <View style={styles.empty}>
            <Text style={[Typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
              No items in your closet yet. Add some clothes to start planning.
            </Text>
            <Button title="Add item" icon="add" onPress={() => router.push('/add')} />
          </View>
        ) : editing ? (
          <View style={styles.block}>
            <Text style={[Typography.heading, { color: colors.text }]}>Pick up to 8 items ({editing.length})</Text>
            <View style={styles.grid}>
              {garments.map((g) => {
                const on = editing.includes(g.id);
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => toggle(g.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.tile, { borderColor: on ? colors.accent : colors.border, borderWidth: on ? 2 : 1 }]}>
                    <Image source={{ uri: g.imageUrl }} style={styles.tileImg} contentFit="cover" />
                    {on ? (
                      <View style={[styles.check, { backgroundColor: colors.accent }]}>
                        <Ionicons name="checkmark" size={14} color={colors.onAccent} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            <Button title="Save plan" onPress={save} loading={busy} />
            <Button title="Cancel" variant="secondary" onPress={() => setEditing(null)} />
          </View>
        ) : (
          <View style={styles.block}>
            {planned.length === 0 ? (
              <Text style={[Typography.body, { color: colors.textMuted, textAlign: 'center', marginVertical: Spacing.xl }]}>
                Nothing planned for {day.long}.
              </Text>
            ) : (
              <View style={styles.grid}>
                {planned.map((g) => (
                  <View key={g.id} style={[styles.tile, { borderColor: colors.border, borderWidth: 1 }]}>
                    <Image source={{ uri: g.imageUrl }} style={styles.tileImg} contentFit="cover" />
                  </View>
                ))}
              </View>
            )}
            <Button
              title={planned.length ? 'Change outfit' : 'Plan outfit'}
              icon="calendar-outline"
              onPress={() => setEditing(plans[day.key] ?? [])}
            />
          </View>
        )}
        {error ? <Text style={[Typography.caption, { color: colors.error, paddingHorizontal: Spacing.lg }]}>{error}</Text> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: Spacing.xxl, gap: Spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.lg },
  week: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.md },
  dayCol: { alignItems: 'center', paddingVertical: Spacing.sm, minWidth: 44, borderRadius: Radius.md, gap: 2 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  empty: { alignItems: 'center', gap: Spacing.md, padding: Spacing.xl },
  block: { paddingHorizontal: Spacing.lg, gap: Spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  tile: { width: '31%', aspectRatio: 1, borderRadius: Radius.md, overflow: 'hidden' },
  tileImg: { width: '100%', height: '100%' },
  check: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
