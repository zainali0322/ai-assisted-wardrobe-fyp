// Layout constants that are not colours or text styles.
// TouchTarget is 44 points because that is Apple's minimum comfortable tap size.

import { Spacing } from './spacing';

export const TouchTarget = 44;

export const IconSize = {
  sm: 18,
  md: 24,
  lg: 32,
  xl: 40,
} as const;

export const ScreenPadding = Spacing.lg;

// Keeps the content readable on wide web browser windows.
export const MaxContentWidth = 640;
