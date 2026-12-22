// Soft shadows shared by cards and bottom sheets.
// They stay subtle on purpose so the garment photos remain the focus.

import type { ViewStyle } from 'react-native';

export const Shadows: { card: ViewStyle; sheet: ViewStyle } = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sheet: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 12,
  },
};
