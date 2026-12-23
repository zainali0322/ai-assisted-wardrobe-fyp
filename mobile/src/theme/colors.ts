// Editorial fashion colour palette: Warm Ivory & Royal Indigo (light) / Deep Obsidian & Periwinkle (dark).
// Screens read the active palette from useTheme().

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

export const lightColors: AppColors = {
  background: '#F8F7F4',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF0FF',
  text: '#14151A',
  textMuted: '#666B7A',
  border: '#E5E7F0',
  accent: '#3B49DF',
  accentPressed: '#2E39B8',
  onAccent: '#FFFFFF',
  success: '#1F6F50',
  warning: '#B45309',
  error: '#C62828',
  onError: '#FFFFFF',
  skeleton: '#EAE8E3',
  overlay: 'rgba(15, 17, 23, 0.48)',
  tabBar: '#FFFFFF',
  studioTile: '#F4F2EE',
  lime: '#3B49DF',
  onLime: '#FFFFFF',
  limeSoft: '#EEF0FF',
};

export const darkColors: AppColors = {
  background: '#0E1016',
  surface: '#171A23',
  surfaceMuted: '#22263A',
  text: '#F4F5F8',
  textMuted: '#9CA3AF',
  border: '#282D3E',
  accent: '#8B95FF',
  accentPressed: '#727DF0',
  onAccent: '#0E1016',
  success: '#6EE7B7',
  warning: '#FBBF24',
  error: '#F87171',
  onError: '#0E1016',
  skeleton: '#232736',
  overlay: 'rgba(0, 0, 0, 0.65)',
  tabBar: '#141720',
  studioTile: '#1E2230',
  lime: '#8B95FF',
  onLime: '#0E1016',
  limeSoft: '#22263A',
};
