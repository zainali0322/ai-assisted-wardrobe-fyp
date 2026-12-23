// Typography tokens using Plus Jakarta Sans across the app.
import { type TextStyle } from 'react-native';

export const Typography: {
  title: TextStyle;
  heading: TextStyle;
  body: TextStyle;
  caption: TextStyle;
  label: TextStyle;
  button: TextStyle;
} = {
  title: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  heading: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 15.5,
    lineHeight: 23,
    fontWeight: '400',
  },
  caption: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
  },
  label: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '600',
  },
  button: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15.5,
    lineHeight: 20,
    fontWeight: '700',
  },
};
