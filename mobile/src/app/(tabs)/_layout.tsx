// Bottom tab navigation: Home, Closet, Add (+), Styling, Profile (5 total).
// Icons come from Expo's bundled vector icon set, so no image files are needed.
// Signed-out users are sent to the login screen.

import { Ionicons } from '@/components/Icon';
import { Redirect, Tabs, useRouter, type Href } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type IconName = ComponentProps<typeof Ionicons>['name'];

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

const MENU: { label: string; icon: IconName; href: string }[] = [
  { label: 'Add item', icon: 'camera-outline', href: '/add' },
  { label: 'Dress me', icon: 'shirt-outline', href: '/dress-me' },
  { label: 'Plan outfit', icon: 'calendar-outline', href: '/planner' },
  { label: 'Virtual Try-On', icon: 'body-outline', href: '/try-on' },
];

export default function TabsLayout() {
  const { colors } = useTheme();
  const { loading, signedIn } = useAuth();
  const router = useRouter();
  const [menu, setMenu] = useState(false);

  if (!loading && !signedIn) return <Redirect href="/login" />;

  return (
    <>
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
          height: 72,
        },
        tabBarLabelStyle: Typography.caption,
        sceneStyle: { backgroundColor: colors.background },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          listeners={
            t.isAdd
              ? {
                  tabPress: (e) => {
                    e.preventDefault();
                    setMenu(true);
                  },
                }
              : undefined
          }
          options={{
            title: t.title,
            tabBarShowLabel: !t.isAdd,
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
                      backgroundColor: colors.lime,
                      borderColor: colors.tabBar,
                      transform: [{ scale: focused ? 1.06 : 1 }],
                    },
                  ]}>
                  <Ionicons name="add" size={24} color={colors.onLime} />
                </View>
              ) : (
                <View style={styles.tabIconWrap}>
                  <Ionicons
                    name={focused ? t.active : t.idle}
                    size={23}
                    color={focused ? colors.accent : colors.textMuted}
                  />
                  
                </View>
              ),
          }}
        />
      ))}
      <Tabs.Screen name="outfits" options={{ href: null }} />
    </Tabs>
    <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => setMenu(false)}>
        <View style={[styles.menu, { backgroundColor: '#222222' }]}>
          {MENU.map((m) => (
            <Pressable
              key={m.label}
              accessibilityRole="button"
              style={styles.menuRow}
              onPress={() => {
                setMenu(false);
                router.push(m.href as Href);
              }}>
              <Ionicons name={m.icon} size={22} color="#FFFFFF" />
              <Text style={[Typography.body, { color: '#FFFFFF' }]}>{m.label}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 100 },
  menu: { width: 240, borderRadius: 20, paddingVertical: 8 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  tabIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  addCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 8,
  },
});