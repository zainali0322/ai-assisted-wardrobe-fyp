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
  lime: string;
  onLime: string;
};

// Clean monochrome, so the clothes provide the colour.
// Contrast ratios are documented in docs/ui-research.md (all pass WCAG AA).
export const lightColors: AppColors = {
  background: '#FFFFFF',
  surface: '#F4F4F4',
  surfaceMuted: '#EBEBEB',
  text: '#111111',
  textMuted: '#767676',
  border: '#EAEAEA',
  accent: '#111111',
  accentPressed: '#333333',
  onAccent: '#FFFFFF',
  success: '#2F6B4F',
  warning: '#8A5A00',
  error: '#B3261E',
  onError: '#FFFFFF',
  skeleton: '#EBEBEB',
  overlay: 'rgba(20, 20, 22, 0.45)',
  tabBar: '#FFFFFF',
  studioTile: '#F6F6F6',
  lime: '#C8FF00',
  onLime: '#111111',
  limeSoft: '#EFEFEF',
};

// Warm charcoal instead of pure black so the app stays soft in dark mode.
export const darkColors: AppColors = {
  background: '#0E0E0E',
  surface: '#1A1A1A',
  surfaceMuted: '#262626',
  text: '#F5F5F5',
  textMuted: '#A3A3A3',
  border: '#2A2A2A',
  accent: '#F5F5F5',
  accentPressed: '#D4D4D4',
  onAccent: '#111111',
  success: '#7FC8A2',
  warning: '#E3B25C',
  error: '#F28B82',
  onError: '#171614',
  skeleton: '#262626',
  overlay: 'rgba(0, 0, 0, 0.6)',
  tabBar: '#0E0E0E',
  studioTile: '#1F1F1F',
  lime: '#C8FF00',
  onLime: '#111111',
  limeSoft: '#2A2A2A',
};
