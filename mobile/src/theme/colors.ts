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

// Warm off-white, near-black ink, and one clay accent.
// Contrast ratios are documented in docs/ui-research.md (all pass WCAG AA).
export const lightColors: AppColors = {
  background: '#FFFFFF',
  surface: '#F5F5F7',
  surfaceMuted: '#ECECF0',
  text: '#141416',
  textMuted: '#6B6B73',
  border: '#E8E8EC',
  accent: '#141416',
  accentPressed: '#2E2E33',
  onAccent: '#FFFFFF',
  success: '#2F6B4F',
  warning: '#8A5A00',
  error: '#B3261E',
  onError: '#FFFFFF',
  skeleton: '#ECECF0',
  overlay: 'rgba(20, 20, 22, 0.45)',
  tabBar: '#FFFFFF',
  studioTile: '#FFFFFF',
  limeSoft: '#EEFFB3',
};

// Warm charcoal instead of pure black so the app stays soft in dark mode.
export const darkColors: AppColors = {
  background: '#0F0F10',
  surface: '#1A1A1C',
  surfaceMuted: '#262629',
  text: '#F5F5F7',
  textMuted: '#A0A0A8',
  border: '#2C2C30',
  accent: '#C8FF00',
  accentPressed: '#B2E600',
  onAccent: '#141416',
  success: '#7FC8A2',
  warning: '#E3B25C',
  error: '#F28B82',
  onError: '#171614',
  skeleton: '#262629',
  overlay: 'rgba(0, 0, 0, 0.6)',
  tabBar: '#0F0F10',
  studioTile: '#262629',
  limeSoft: '#2B3312',
};
