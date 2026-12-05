// Whering & Acloset inspired bottom tab bar with prominent Add pill and clean editorial labels.
// Signed-out users are redirected to the login screen.

import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: { name: string; title: string; active: IconName; idle: IconName; isAction?: boolean }[] = [
  { name: 'home', title: 'Today', active: 'sunny', idle: 'sunny-outline' },
  { name: 'wardrobe', title: 'Closet', active: 'shirt', idle: 'shirt-outline' },
  { name: 'add', title: 'Add', active: 'add', idle: 'add', isAction: true },
  { name: 'outfits', title: 'Lookbook', active: 'sparkles', idle: 'sparkles-outline' },
  { name: 'ask', title: 'Stylist', active: 'chatbubble-ellipses', idle: 'chatbubble-ellipses-outline' },
  { name: 'profile', title: 'Me', active: 'person', idle: 'person-outline' },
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
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          paddingTop: Spacing.xs + 2,
          paddingBottom: Spacing.xs + 2,
          height: 64,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
          marginTop: 2,
        },
        sceneStyle: { backgroundColor: colors.background },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarAccessibilityLabel: `${t.title} tab`,
            tabBarLabel: t.isAction ? '' : t.title,
            tabBarIcon: ({ focused }) =>
              t.isAction ? (
                <View
                  style={[
                    styles.addPill,
                    {
                      backgroundColor: focused ? colors.lime : colors.accent,
                    },
                  ]}>
                  <Ionicons name="add" size={22} color={focused ? colors.onLime : colors.onAccent} />
                </View>
              ) : (
                <Ionicons
                  name={focused ? t.active : t.idle}
                  size={21}
                  color={focused ? colors.text : colors.textMuted}
                />
              ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  addPill: {
    width: 44,
    height: 34,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
});
