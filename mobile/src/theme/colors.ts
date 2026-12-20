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
  background: '#FAF7F2',
  surface: '#FFFFFF',
  surfaceMuted: '#F1ECE3',
  text: '#1C1B19',
  textMuted: '#6B6459',
  border: '#E4DDD1',
  accent: '#A64B2A',
  accentPressed: '#8A3D22',
  onAccent: '#FFFFFF',
  success: '#2F6B4F',
  warning: '#8A5A00',
  error: '#B3261E',
  onError: '#FFFFFF',
  skeleton: '#E9E2D7',
  overlay: 'rgba(28, 27, 25, 0.45)',
  tabBar: '#FFFFFF',
  studioTile: '#F1ECE3',
  limeSoft: '#EAE6D8',
};

// Warm charcoal instead of pure black so the app stays soft in dark mode.
export const darkColors: AppColors = {
  background: '#171614',
  surface: '#211F1C',
  surfaceMuted: '#2A2723',
  text: '#F4EFE7',
  textMuted: '#B9B1A5',
  border: '#3A3630',
  accent: '#E08A63',
  accentPressed: '#F0A184',
  onAccent: '#171614',
  success: '#7FC8A2',
  warning: '#E3B25C',
  error: '#F28B82',
  onError: '#171614',
  skeleton: '#2A2723',
  overlay: 'rgba(0, 0, 0, 0.6)',
  tabBar: '#211F1C',
  studioTile: '#2A2723',
  limeSoft: '#323026',
};
