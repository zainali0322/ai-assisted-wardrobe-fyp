// Studio tag editor for one garment: category, colours, pattern, formality, seasons.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { useTheme } from '@/hooks/useTheme';
import { CATEGORIES, FORMALITY_LABELS, PATTERNS, SEASONS } from '@/lib/categories';
import { colorToHex } from '@/lib/colorSwatch';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

type Props = {
  initial: Garment;
  submitLabel: string;
  saving?: boolean;
  onSubmit: (patch: Partial<Garment>) => void;
};

export function GarmentForm({ initial, submitLabel, saving, onSubmit }: Props) {
  const { colors } = useTheme();
  const [category, setCategory] = useState(initial.category);
  const [colorsText, setColorsText] = useState(initial.colors.join(', '));
  const [pattern, setPattern] = useState(initial.pattern);
  const [formality, setFormality] = useState(initial.formality);
  const [seasons, setSeasons] = useState<string[]>(initial.seasons);

  const unknownCategory = !CATEGORIES.includes(category);
  const parsedColors = colorsText
    .split(',')
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  const primaryHex = colorToHex(parsedColors[0]);

  const toggleSeason = (s: string) =>
    setSeasons((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const submit = () =>
    onSubmit({
      category,
      colors: parsedColors,
      pattern,
      formality,
      seasons,
    });

  return (
    <View style={styles.form}>
      <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.kicker, { color: colors.textMuted }]}>Category</Text>
        {unknownCategory ? (
          <Text style={[Typography.caption, { color: colors.warning }]}>
            Could not detect the category ({category}). Please choose one.
          </Text>
        ) : null}
        <View style={styles.wrap}>
          {CATEGORIES.map((c) => (
            <Chip key={c} label={c} selected={c === category} onPress={() => setCategory(c)} />
          ))}
        </View>
      </View>

      <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.kicker, { color: colors.textMuted }]}>Colours</Text>
        <View style={[styles.inputRow, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <View
            style={[
              styles.colorPreview,
              { backgroundColor: primaryHex ?? colors.surfaceMuted, borderColor: colors.border },
            ]}
          />
          <TextInput
            value={colorsText}
            onChangeText={setColorsText}
            placeholder="e.g. navy, white (main colour first)"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, Typography.body, { color: colors.text }]}
          />
        </View>
      </View>

      <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.kicker, { color: colors.textMuted }]}>Pattern</Text>
        <View style={styles.wrap}>
          {PATTERNS.map((p) => (
            <Chip key={p} label={p} selected={p === pattern} onPress={() => setPattern(p)} />
          ))}
        </View>
      </View>

      <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.kicker, { color: colors.textMuted }]}>Formality</Text>
        <View style={styles.wrap}>
          {FORMALITY_LABELS.map((label, i) => (
            <Chip
              key={label}
              label={`${i + 1} · ${label}`}
              selected={formality === i + 1}
              onPress={() => setFormality(i + 1)}
            />
          ))}
        </View>
      </View>

      <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.kicker, { color: colors.textMuted }]}>Seasons</Text>
        <View style={styles.wrap}>
          {SEASONS.map((s) => (
            <Chip key={s} label={s} selected={seasons.includes(s)} onPress={() => toggleSeason(s)} />
          ))}
        </View>
      </View>

      <Button title={submitLabel} onPress={submit} loading={saving} disabled={unknownCategory} icon="checkmark" />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.md },
  sectionCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs + 2 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
    minHeight: 46,
  },
  colorPreview: {
    width: 16,
    height: 16,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  input: { flex: 1, paddingVertical: Spacing.sm },
});
