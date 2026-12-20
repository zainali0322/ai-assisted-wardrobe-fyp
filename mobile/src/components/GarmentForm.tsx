// Edit the tags of one garment: category, size, colours, pattern, formality, seasons.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { CATEGORIES, FORMALITY_LABELS, PATTERNS, SEASONS, groupOf, sizeOptionsFor } from '@/lib/categories';
import { useTheme } from '@/hooks/useTheme';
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
  const [size, setSize] = useState<string>(
    initial.size || (groupOf(initial.category) === 'accessories' ? 'Free Size' : '')
  );
  const [colorsText, setColorsText] = useState(initial.colors.join(', '));
  const [pattern, setPattern] = useState(initial.pattern);
  const [formality, setFormality] = useState(initial.formality);
  const [seasons, setSeasons] = useState<string[]>(initial.seasons);

  const unknownCategory = !CATEGORIES.includes(category);
  const sizeOptions = sizeOptionsFor(category);
  const toggleSeason = (s: string) =>
    setSeasons((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const selectCategory = (nextCat: string) => {
    setCategory(nextCat);
    if (groupOf(nextCat) === 'accessories') {
      setSize('Free Size');
    } else if (size === 'Free Size') {
      setSize('');
    }
  };

  const submit = () =>
    onSubmit({
      category,
      size: size || (groupOf(category) === 'accessories' ? 'Free Size' : null),
      colors: colorsText.split(',').map((c) => c.trim().toLowerCase()).filter(Boolean),
      pattern,
      formality,
      seasons,
    });

  return (
    <View style={styles.form}>
      <Text style={[Typography.heading, { color: colors.text }]}>Category</Text>
      {unknownCategory ? (
        <Text style={[Typography.caption, { color: colors.warning }]}>
          Could not detect the category ({category}). Please choose one.
        </Text>
      ) : null}
      <View style={styles.wrap}>
        {CATEGORIES.map((c) => (
          <Chip key={c} label={c} selected={c === category} onPress={() => selectCategory(c)} />
        ))}
      </View>

      <Text style={[Typography.heading, { color: colors.text }]}>Size (for Auto-Fit Try-On)</Text>
      <View style={styles.wrap}>
        {sizeOptions.map((sz) => (
          <Chip
            key={sz}
            label={sz}
            selected={size === sz}
            onPress={() => setSize(size === sz && sz !== 'Free Size' ? '' : sz)}
          />
        ))}
      </View>

      <Text style={[Typography.heading, { color: colors.text }]}>Colours</Text>
      <TextInput
        value={colorsText}
        onChangeText={setColorsText}
        placeholder="e.g. navy, white (main colour first)"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, Typography.body, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
      />

      <Text style={[Typography.heading, { color: colors.text }]}>Pattern</Text>
      <View style={styles.wrap}>
        {PATTERNS.map((p) => (
          <Chip key={p} label={p} selected={p === pattern} onPress={() => setPattern(p)} />
        ))}
      </View>

      <Text style={[Typography.heading, { color: colors.text }]}>Formality</Text>
      <View style={styles.wrap}>
        {FORMALITY_LABELS.map((label, i) => (
          <Chip key={label} label={`${i + 1} ${label}`} selected={formality === i + 1} onPress={() => setFormality(i + 1)} />
        ))}
      </View>

      <Text style={[Typography.heading, { color: colors.text }]}>Seasons</Text>
      <View style={styles.wrap}>
        {SEASONS.map((s) => (
          <Chip key={s} label={s} selected={seasons.includes(s)} onPress={() => toggleSeason(s)} />
        ))}
      </View>

      <Button title={submitLabel} onPress={submit} loading={saving} disabled={unknownCategory} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, minHeight: 44 },
});
