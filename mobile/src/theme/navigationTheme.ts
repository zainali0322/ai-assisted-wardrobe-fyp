// Builds the React Navigation theme from our own palette.
// This keeps screen backgrounds, headers, and tab bars in sync with dark mode.

import { DarkTheme, DefaultTheme } from 'expo-router';

import type { AppColors } from './colors';

export function getNavigationTheme(colors: AppColors, isDark: boolean) {
  const baseTheme = isDark ? DarkTheme : DefaultTheme;

  return {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.error,
    },
  };
}
