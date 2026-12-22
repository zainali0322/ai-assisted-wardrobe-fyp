import { Ionicons } from '@/components/Icon';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/hooks/useTheme';
import { IconSize, TouchTarget } from '@/theme/layout';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'lime';
  compact?: boolean;
  disabled?: boolean;
  loading?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
};

export function Button({ title, onPress, variant = 'primary', compact = false, disabled, loading, icon }: Props) {
  const { colors } = useTheme();
  const isPrimary = variant === 'primary' || variant === 'lime';
  const bg = variant === 'lime' ? colors.lime : isPrimary ? colors.accent : variant === 'danger' ? colors.error : colors.surface;
  const fg = variant === 'lime' ? colors.onLime : isPrimary ? colors.onAccent : variant === 'danger' ? colors.onError : colors.text;
  const off = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        { backgroundColor: bg, borderColor: variant === 'secondary' ? colors.border : bg, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={IconSize.sm} color={fg} /> : null}
          <Text style={[Typography.button, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TouchTarget,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  compact: {
    minHeight: 40,
    paddingHorizontal: Spacing.md,
  },
});
