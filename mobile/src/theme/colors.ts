// The app's colour palette in one place.
// Screens never hard-code colours; they read the active palette from useTheme().

export type AppColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  accent: string;
  accentPressed: string;
  onAccent: string;
  success: string;
  warning: string;
  error: string;
  onError: string;
  skeleton: string;
  overlay: string;
  tabBar: string;
  studioTile: string;
  limeSoft: string;
};

// Soft porcelain, plum ink, and one mulberry accent.
// Contrast ratios are documented in docs/ui-research.md (all pass WCAG AA).
export const lightColors: AppColors = {
  background: '#FCFAFB',
  surface: '#F5EFF2',
  surfaceMuted: '#EDE3E8',
  text: '#241A22',
  textMuted: '#6F626C',
  border: '#EADFE5',
  accent: '#762F57',
  accentPressed: '#5E2445',
  onAccent: '#FFFFFF',
  success: '#2F6B4F',
  warning: '#8A5A00',
  error: '#B3261E',
  onError: '#FFFFFF',
  skeleton: '#EDE3E8',
  overlay: 'rgba(20, 20, 22, 0.45)',
  tabBar: '#FFFFFF',
  studioTile: '#FFFFFF',
  limeSoft: '#F7DDE8',
};

// Warm charcoal instead of pure black so the app stays soft in dark mode.
export const darkColors: AppColors = {
  background: '#161116',
  surface: '#221B21',
  surfaceMuted: '#2E252D',
  text: '#F7F0F4',
  textMuted: '#B0A2AC',
  border: '#382D36',
  accent: '#EBA9C8',
  accentPressed: '#D98FB1',
  onAccent: '#2B0F1F',
  success: '#7FC8A2',
  warning: '#E3B25C',
  error: '#F28B82',
  onError: '#171614',
  skeleton: '#2E252D',
  overlay: 'rgba(0, 0, 0, 0.6)',
  tabBar: '#161116',
  studioTile: '#2E252D',
  limeSoft: '#3D2232',
};
