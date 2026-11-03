// Root layout: wraps every screen in our theme and the navigation theme.
// The stack currently holds the tab navigator; detail and results screens are
// added here in later milestones.

import {
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AppThemeProvider, useTheme } from '@/theme/ThemeContext';
import { getNavigationTheme } from '@/theme/navigationTheme';

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <ThemedApp />
    </AppThemeProvider>
  );
}

// This component is inside AppThemeProvider, so it can read the active palette.
function ThemedApp() {
  const { colors, isDark } = useTheme();
  const navigationTheme = getNavigationTheme(colors, isDark);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </NavigationThemeProvider>
  );
}
