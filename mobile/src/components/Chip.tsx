// Filter and tag pill chip in Whering / Acloset minimal monochrome style.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/useTheme';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type Props = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  dotColor?: string | null;
  tone?: 'obsidian' | 'lime';
};

export function Chip({ label, selected, onPress, dotColor, tone = 'obsidian' }: Props) {
  const { colors } = useTheme();
  const activeBg = tone === 'lime' ? colors.lime : colors.accent;
  const activeFg = tone === 'lime' ? colors.onLime : colors.onAccent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? activeBg : colors.surface,
          borderColor: selected ? activeBg : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      {dotColor ? (
        <View style={[styles.dot, { backgroundColor: dotColor, borderColor: colors.border }]} />
      ) : null}
      <Text
        style={[
          Typography.label,
          { color: selected ? activeFg : colors.text, fontWeight: selected ? '700' : '500' },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
});
