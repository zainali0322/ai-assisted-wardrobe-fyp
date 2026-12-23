// Root layout: loads Plus Jakarta Sans font, theme, login state and the shared wardrobe.
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import {
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider } from '@/auth/AuthContext';
import { GarmentsProvider } from '@/state/GarmentsContext';
import { SettingsProvider } from '@/state/SettingsContext';
import { AppThemeProvider, useTheme } from '@/theme/ThemeContext';
import { getNavigationTheme } from '@/theme/navigationTheme';

export default function RootLayout() {
  useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  return (
    <AppThemeProvider>
      <AuthProvider>
        <GarmentsProvider>
          <SettingsProvider>
            <ThemedApp />
          </SettingsProvider>
        </GarmentsProvider>
      </AuthProvider>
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
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="garment/[id]" />
        <Stack.Screen name="measurements" />
        <Stack.Screen name="try-on" />
        <Stack.Screen name="planner" />
      </Stack>
    </NavigationThemeProvider>
  );
}
