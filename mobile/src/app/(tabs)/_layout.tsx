// Bottom tab navigation: Wardrobe, Add, Ask, Outfits, Profile.
// Icons come from Expo's bundled vector icon set, so no image files are needed.
// Signed-out users are sent to the login screen.

import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';

import { useAuth } from '@/auth/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { IconSize } from '@/theme/layout';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: { name: string; title: string; active: IconName; idle: IconName }[] = [
  { name: 'home', title: 'Home', active: 'home', idle: 'home-outline' },
  { name: 'wardrobe', title: 'Wardrobe', active: 'shirt', idle: 'shirt-outline' },
  { name: 'add', title: 'Add', active: 'add-circle', idle: 'add-circle-outline' },
  { name: 'ask', title: 'Ask', active: 'chatbubble-ellipses', idle: 'chatbubble-ellipses-outline' },
  { name: 'outfits', title: 'Outfits', active: 'sparkles', idle: 'sparkles-outline' },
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
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          paddingTop: Spacing.xs,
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
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? t.active : t.idle}
                size={IconSize.md}
                color={focused ? colors.accent : colors.textMuted}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
