// Whering & Acloset inspired editorial palette:
// Crisp gallery canvas, neutral studio garment tiles, obsidian ink actions, and fresh chartreuse-lime highlights.

export type AppColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  studioTile: string;
  text: string;
  textMuted: string;
  border: string;
  accent: string;
  accentPressed: string;
  onAccent: string;
  lime: string;
  onLime: string;
  limeSoft: string;
  success: string;
  warning: string;
  error: string;
  onError: string;
  skeleton: string;
  overlay: string;
  tabBar: string;
};

export const lightColors: AppColors = {
  background: '#FAFAF8',
  surface: '#FFFFFF',
  surfaceMuted: '#F2F1ED',
  studioTile: '#F3F2EE',
  text: '#111111',
  textMuted: '#686761',
  border: '#E6E4DD',
  accent: '#141414',
  accentPressed: '#2E2E2B',
  onAccent: '#FFFFFF',
  lime: '#D6F556',
  onLime: '#111111',
  limeSoft: '#F1FAD0',
  success: '#1E6B47',
  warning: '#9A5B00',
  error: '#C62828',
  onError: '#FFFFFF',
  skeleton: '#ECEAE4',
  overlay: 'rgba(17, 17, 17, 0.45)',
  tabBar: '#FFFFFF',
};

export const darkColors: AppColors = {
  background: '#0E0E0D',
  surface: '#181816',
  surfaceMuted: '#222220',
  studioTile: '#242421',
  text: '#F5F5F0',
  textMuted: '#9D9C94',
  border: '#2C2C29',
  accent: '#F5F5F0',
  accentPressed: '#DCDCD5',
  onAccent: '#0E0E0D',
  lime: '#CBEF4B',
  onLime: '#111111',
  limeSoft: '#212912',
  success: '#6AD19C',
  warning: '#F2B857',
  error: '#F28B82',
  onError: '#0E0E0D',
  skeleton: '#242421',
  overlay: 'rgba(0, 0, 0, 0.65)',
  tabBar: '#141413',
};
