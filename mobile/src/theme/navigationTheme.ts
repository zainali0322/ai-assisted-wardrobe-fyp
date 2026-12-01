// Builds the React Navigation theme from our own palette.
// This keeps screen backgrounds, headers, and tab bars in sync with dark mode.
// It is written out by hand (instead of spreading DefaultTheme/DarkTheme from expo-router)
// so it keeps working whichever expo-router version is installed.

import type { AppColors } from './colors';

const fonts = {
  regular: { fontFamily: 'System', fontWeight: '400' as const },
  medium: { fontFamily: 'System', fontWeight: '500' as const },
  bold: { fontFamily: 'System', fontWeight: '600' as const },
  heavy: { fontFamily: 'System', fontWeight: '700' as const },
};

export function getNavigationTheme(colors: AppColors, isDark: boolean) {
  return {
    dark: isDark,
    colors: {
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.error,
    },
    fonts,
  };
}
