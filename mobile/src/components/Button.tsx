// Primary, secondary, lime-highlight, ghost, and danger buttons in Whering pill aesthetic.
import { Ionicons } from '@expo/vector-icons';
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
  variant?: 'primary' | 'secondary' | 'danger' | 'lime' | 'ghost';
  shape?: 'pill' | 'rounded';
  disabled?: boolean;
  loading?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
  compact?: boolean;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  shape = 'pill',
  disabled,
  loading,
  icon,
  compact = false,
}: Props) {
  const { colors } = useTheme();
  const bg =
    variant === 'primary'
      ? colors.accent
      : variant === 'lime'
      ? colors.lime
      : variant === 'danger'
      ? colors.error
      : variant === 'ghost'
      ? 'transparent'
      : colors.surface;
  const fg =
    variant === 'primary'
      ? colors.onAccent
      : variant === 'lime'
      ? colors.onLime
      : variant === 'danger'
      ? colors.onError
      : colors.text;
  const borderColor = variant === 'secondary' ? colors.border : variant === 'ghost' ? 'transparent' : bg;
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
        {
          borderRadius: shape === 'pill' ? Radius.pill : Radius.md,
          backgroundColor: bg,
          borderColor,
          opacity: off ? 0.45 : pressed ? 0.84 : 1,
        },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={compact ? 15 : IconSize.sm} color={fg} /> : null}
          <Text style={[compact ? Typography.label : Typography.button, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TouchTarget + 2,
    borderWidth: 1,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  compact: {
    minHeight: 36,
    paddingHorizontal: Spacing.md,
    gap: Spacing.xs,
  },
});
