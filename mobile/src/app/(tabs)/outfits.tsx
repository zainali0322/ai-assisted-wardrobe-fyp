// Whering-inspired Dress Me & Lookbook tab:
// Segmented Dress Me | Lookbook switcher, icon occasion tiles, weather/date pills, and lookbook collages.

import { Ionicons } from '@expo/vector-icons';
import { type ComponentProps, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { deleteSaved, getOutfits, getSaved, saveOutfit } from '@/api/client';
import type { SavedOutfit, StylistOutfit } from '@/api/types';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { OutfitCard } from '@/components/OutfitCard';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useTheme } from '@/hooks/useTheme';
import { EVENTS } from '@/lib/categories';
import { useSettings } from '@/state/SettingsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type IconName = ComponentProps<typeof Ionicons>['name'];

const EVENT_ICONS: Record<string, IconName> = {
  Wedding: 'sparkles-outline',
  Interview: 'briefcase-outline',
  Office: 'business-outline',
  University: 'school-outline',
  Party: 'wine-outline',
  Eid: 'moon-outline',
  Casual: 'cafe-outline',
};

const DAYS = [
  { label: 'Today', offset: 0 },
  { label: 'Tomorrow', offset: 1 },
  { label: 'In 2 days', offset: 2 },
];

// Local date at 9am, e.g. "2026-12-10T09:00:00" (the server reads the first 10 characters).
function dateTime(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00:00`;
}

export default function OutfitsScreen() {
  const { colors } = useTheme();
  const [tab, setTab] = useState<'suggest' | 'saved'>('suggest');

  const [event, setEvent] = useState('Office');
  const [offset, setOffset] = useState(0);
  const { city, setCity } = useSettings();
  const [results, setResults] = useState<StylistOutfit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState('');

  const [saved, setSaved] = useState<SavedOutfit[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);

  async function suggest() {
    setLoading(true);
    setError('');
    setSavedIds({});
    try {
      setResults(await getOutfits({ eventType: event, dateTime: dateTime(offset), city: city.trim() || 'Lahore' }));
    } catch {
      setError('Could not get suggestions. The server may be waking up, please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function save(o: StylistOutfit) {
    setSavingId(o.id);
    try {
      await saveOutfit(o, `${event} outfit`);
      setSavedIds((prev) => ({ ...prev, [o.id]: true }));
    } catch {
      setError('Could not save the outfit.');
    } finally {
      setSavingId('');
    }
  }

  const loadSaved = useCallback(async () => {
    setSavedLoading(true);
    try {
      setSaved(await getSaved());
    } catch {
      setError('Could not load saved outfits.');
    } finally {
      setSavedLoading(false);
    }
  }, []);

  function openTab(next: 'suggest' | 'saved') {
    setTab(next);
    if (next === 'saved') loadSaved();
  }

  async function remove(id: string) {
    await deleteSaved(id);
    setSaved((prev) => prev.filter((s) => s.id !== id));
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[Typography.kicker, { color: colors.textMuted }]}>OUTFIT STUDIO</Text>
          <Text style={[Typography.title, { color: colors.text }]}>Lookbook</Text>
        </View>

        <SegmentedControl
          value={tab}
          onChange={openTab}
          options={[
            { value: 'suggest', label: 'Dress Me' },
            { value: 'saved', label: 'Saved Looks' },
          ]}
        />

        {error ? (
          <View style={[styles.errorBanner, { backgroundColor: colors.surface, borderColor: colors.error }]}>
            <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text>
          </View>
        ) : null}

        {tab === 'suggest' ? (
          <>
            {/* Occasion Picker Card */}
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[Typography.kicker, { color: colors.textMuted }]}>OCCASION</Text>
              <View style={styles.eventGrid}>
                {EVENTS.map((e) => {
                  const active = e === event;
                  return (
                    <Pressable
                      key={e}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setEvent(e)}
                      style={[
                        styles.eventTile,
                        {
                          backgroundColor: active ? colors.accent : colors.studioTile,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}>
                      <Ionicons
                        name={EVENT_ICONS[e] ?? 'sparkles-outline'}
                        size={16}
                        color={active ? colors.onAccent : colors.text}
                      />
                      <Text
                        style={[
                          Typography.label,
                          { color: active ? colors.onAccent : colors.text, fontWeight: active ? '700' : '500' },
                        ]}>
                        {e}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[Typography.kicker, { color: colors.textMuted, marginTop: Spacing.xs }]}>WHEN & WEATHER</Text>
              <View style={styles.row}>
                {DAYS.map((d) => (
                  <Chip key={d.label} label={d.label} selected={d.offset === offset} onPress={() => setOffset(d.offset)} />
                ))}
              </View>

              <View style={[styles.cityRow, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                <TextInput
                  value={city}
                  onChangeText={setCity}
                  placeholder="City for the weather (e.g. Lahore)"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, Typography.body, { color: colors.text }]}
                />
              </View>

              <Button
                title="Dress Me"
                icon="sparkles"
                variant="lime"
                onPress={suggest}
                loading={loading}
              />
            </View>

            {results && results.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Ionicons name="shirt-outline" size={26} color={colors.textMuted} />
                <Text style={[Typography.heading, { color: colors.text, textAlign: 'center' }]}>
                  Not enough items for a full look
                </Text>
                <Text style={[Typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
                  Add at least a top, a bottom, and shoes — and make sure they are not marked in laundry.
                </Text>
              </View>
            ) : null}

            {results && results.length > 0 ? (
              <View style={styles.resultsHeader}>
                <Text style={[Typography.heading, { color: colors.text }]}>
                  Styled for {event}
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted }]}>
                  {results.length} {results.length === 1 ? 'look' : 'looks'}
                </Text>
              </View>
            ) : null}

            {results?.map((o) => (
              <OutfitCard
                key={o.id}
                title={o.title ?? `${event} Look`}
                label={o.label}
                items={o.items}
                confidence={o.confidence}
                occasionFit={o.occasionFit}
                weatherFit={o.weatherFit}
                why={o.why}
                tip={o.tip}
                actionLabel={savedIds[o.id] ? 'Saved to Lookbook' : 'Save to Lookbook'}
                actionVariant={savedIds[o.id] ? 'secondary' : 'primary'}
                actionBusy={savingId === o.id}
                onAction={savedIds[o.id] ? undefined : () => save(o)}
              />
            ))}
          </>
        ) : savedLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
            <Text style={[Typography.caption, { color: colors.textMuted }]}>Loading your lookbook...</Text>
          </View>
        ) : saved.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.studioTile }]}>
              <Ionicons name="bookmark-outline" size={24} color={colors.text} />
            </View>
            <Text style={[Typography.heading, { color: colors.text, textAlign: 'center' }]}>No saved looks yet</Text>
            <Text style={[Typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
              Generate an outfit in Dress Me or AI Stylist and save your favourite combinations here.
            </Text>
            <Button title="Try Dress Me" icon="sparkles-outline" variant="lime" onPress={() => openTab('suggest')} />
          </View>
        ) : (
          saved.map((s) => (
            <OutfitCard
              key={s.id}
              title={s.name}
              items={s.items}
              confidence={s.confidence}
              occasionFit={s.occasion}
              why={s.why}
              actionLabel="Remove from Lookbook"
              actionVariant="secondary"
              onAction={() => remove(s.id)}
            />
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxl },
  header: { gap: 2 },
  errorBanner: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sm + 2,
  },
  panel: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md + 2,
    gap: Spacing.sm + 2,
  },
  eventGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  eventTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
  },
  input: {
    flex: 1,
    paddingVertical: 6,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  center: {
    marginTop: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  emptyCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm + 2,
    marginTop: Spacing.sm,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
