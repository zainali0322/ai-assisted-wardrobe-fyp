// The five text styles used across the app.
// We do not set fontFamily, so each phone uses its own system font
// (San Francisco on iOS, Roboto on Android) and text scales with the OS setting.

import { Platform, type TextStyle } from 'react-native';

const display = Platform.select({ ios: 'Georgia', default: 'serif' });

export const Typography: {
  title: TextStyle;
  heading: TextStyle;
  body: TextStyle;
  caption: TextStyle;
  label: TextStyle;
  button: TextStyle;
} = {
  title: {
    fontFamily: display,
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  heading: {
    fontFamily: display,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '600',
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
  },
  label: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  button: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '600',
  },
};
