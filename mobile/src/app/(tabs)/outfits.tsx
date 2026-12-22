// Outfits tab: pick an event, date and city to get suggestions, browse saved outfits,
// plus placeholder tabs for Packing and Calendar.

import { useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { deleteSaved, getOutfits, getSaved, saveOutfit } from '@/api/client';
import type { SavedOutfit, StylistOutfit } from '@/api/types';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { OutfitCard } from '@/components/OutfitCard';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { EVENTS } from '@/lib/categories';
import { useSettings } from '@/state/SettingsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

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
  const router = useRouter();
  const [tab, setTab] = useState<'suggest' | 'saved' | 'packing' | 'calendar'>('suggest');

  const [event, setEvent] = useState('Office');
  const [offset, setOffset] = useState(0);
  const { city, setCity } = useSettings(); // shared with the Ask tab and remembered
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
      setResults(
        await getOutfits({
          eventType: event,
          dateTime: dateTime(offset),
          city: city.trim() || 'Lahore',
        }),
      );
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

  function openTab(next: 'suggest' | 'saved' | 'packing' | 'calendar') {
    setTab(next);
    if (next === 'saved') loadSaved();
  }

  async function remove(id: string) {
    await deleteSaved(id);
    setSaved((prev) => prev.filter((s) => s.id !== id));
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[Typography.title, { color: colors.text }]}>Outfits</Text>

        <View style={styles.row}>
          <Chip label="Suggest" selected={tab === 'suggest'} onPress={() => openTab('suggest')} />
          <Chip label="Saved" selected={tab === 'saved'} onPress={() => openTab('saved')} />
          <Chip label="Packing" selected={tab === 'packing'} onPress={() => openTab('packing')} />
          <Chip label="Calendar" selected={tab === 'calendar'} onPress={() => openTab('calendar')} />
        </View>

        {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}

        {tab === 'suggest' ? (
          <>
            <Text style={[Typography.heading, { color: colors.text }]}>Event</Text>
            <View style={styles.wrap}>
              {EVENTS.map((e) => (
                <Chip key={e} label={e} selected={e === event} onPress={() => setEvent(e)} />
              ))}
            </View>

            <Text style={[Typography.heading, { color: colors.text }]}>When</Text>
            <View style={styles.wrap}>
              {DAYS.map((d) => (
                <Chip
                  key={d.label}
                  label={d.label}
                  selected={d.offset === offset}
                  onPress={() => setOffset(d.offset)}
                />
              ))}
            </View>

            <Text style={[Typography.heading, { color: colors.text }]}>City</Text>
            <TextInput
              value={city}
              onChangeText={setCity}
              placeholder="City for the weather"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                Typography.body,
                { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            />

            <Button title="Suggest outfits" icon="sparkles-outline" onPress={suggest} loading={loading} />

            {results && results.length === 0 ? (
              <Text style={[Typography.body, { color: colors.textMuted }]}>
                No complete outfit yet. Add at least a top, a bottom and shoes (and take items out of
                the laundry).
              </Text>
            ) : null}

            {results?.map((o) => (
              <OutfitCard
                key={o.id}
                items={o.items}
                confidence={o.confidence}
                occasionFit={o.occasionFit}
                weatherFit={o.weatherFit}
                why={o.why}
                actionLabel={savedIds[o.id] ? 'Saved' : 'Save outfit'}
                actionBusy={savingId === o.id}
                onAction={savedIds[o.id] ? undefined : () => save(o)}
              />
            ))}
          </>
        ) : tab === 'saved' ? (
          savedLoading ? (
            <ActivityIndicator color={colors.accent} />
          ) : saved.length === 0 ? (
            <Text style={[Typography.body, { color: colors.textMuted }]}>
              No saved outfits yet. Save one you like and it will show up here.
            </Text>
          ) : (
            saved.map((s) => (
              <OutfitCard
                key={s.id}
                title={s.name}
                items={s.items}
                confidence={s.confidence}
                occasionFit={s.occasion}
                why={s.why}
                actionLabel="Remove"
                actionVariant="secondary"
                onAction={() => remove(s.id)}
              />
            ))
          )
        ) : tab === 'packing' ? (
          <View style={styles.placeholderBox}>
            <Text style={[Typography.body, { color: colors.textMuted }]}>
              Packing list will appear here.
            </Text>
          </View>
        ) : (
          <View style={styles.placeholderBox}>
            <Text style={[Typography.body, { color: colors.textMuted }]}>
              Plan what to wear on each day of the week.
            </Text>
            <Button title="Open outfit planner" icon="calendar-outline" onPress={() => router.push('/planner' as Href)} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxl },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
  },
  placeholderBox: {
    paddingVertical: Spacing.xl,
    alignItems: 'center',
  },
});
