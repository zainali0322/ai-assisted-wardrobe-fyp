// Bottom tab navigation: Home, Closet, Add (+), Styling, Profile (5 total).
// Icons come from Expo's bundled vector icon set, so no image files are needed.
// Signed-out users are sent to the login screen.

import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ADD_BG = '#141416';
const ADD_FG = '#FFFFFF';
const ACTIVE_DOT = '#141416';

const TABS: {
  name: string;
  title: string;
  active: IconName;
  idle: IconName;
  isAdd?: boolean;
}[] = [
  { name: 'home', title: 'Home', active: 'home', idle: 'home-outline' },
  { name: 'wardrobe', title: 'Closet', active: 'grid', idle: 'grid-outline' },
  { name: 'add', title: 'Add', active: 'add', idle: 'add', isAdd: true },
  { name: 'ask', title: 'Styling', active: 'sparkles', idle: 'sparkles-outline' },
  { name: 'profile', title: 'Profile', active: 'person', idle: 'person-outline' },
];

export default function TabsLayout() {
  const { colors } = useTheme();
  const { loading, signedIn } = useAuth();

  if (!loading && !signedIn) return <Redirect href="/login" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingTop: Spacing.xs,
          height: 68,
        },
        tabBarLabelStyle: Typography.caption,
        sceneStyle: { backgroundColor: colors.background },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarAccessibilityLabel: `${t.title} tab`,
            tabBarLabelStyle: t.isAdd
              ? [Typography.caption, { color: colors.text, fontWeight: '700', marginTop: 12 }]
              : [Typography.caption, { fontWeight: '600' }],
            tabBarIcon: ({ focused }) =>
              t.isAdd ? (
                <View
                  style={[
                    styles.addCircle,
                    {
                      backgroundColor: ADD_BG,
                      borderColor: colors.surface,
                      transform: [{ scale: focused ? 1.06 : 1 }],
                    },
                  ]}>
                  <Ionicons name="add" size={32} color={ADD_FG} />
                </View>
              ) : (
                <View style={styles.tabIconWrap}>
                  <Ionicons
                    name={focused ? t.active : t.idle}
                    size={23}
                    color={focused ? colors.text : colors.textMuted}
                  />
                  {focused ? <View style={[styles.activeDot, { backgroundColor: ACTIVE_DOT }]} /> : null}
                </View>
              ),
          }}
        />
      ))}
      <Tabs.Screen name="outfits" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  activeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  addCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 3,
    marginBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 8,
  },
});