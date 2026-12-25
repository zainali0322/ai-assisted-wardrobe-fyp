import { MaterialCommunityIcons } from '@expo/vector-icons';
// Bottom tab navigation: Home, Closet, Add (+), Styling, Profile (5 total).
// Signed-out users are sent to the login screen.

import { Ionicons } from '@/components/Icon';
import { Redirect, Tabs, useRouter, type Href } from 'expo-router';

type TabRoute = { key: string; name: string };
type CustomTabBarProps = {
  state: { index: number; routes: TabRoute[] };
  navigation?: {
    emit?: (event: { type: 'tabPress'; target: string; canPreventDefault: boolean }) => { defaultPrevented?: boolean };
    navigate?: (name: string) => void;
  };
  onOpenAdd: () => void;
};
import { useState, type ComponentProps } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useTheme } from '@/hooks/useTheme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const BLUE_TAB_THEME = {
  primary: '#3B49DF',
  primarySoft: '#EEF1FF',
  inactive: '#64748B',
  barBg: '#FFFFFF',
  border: '#E6EAF2',
};

const META: Record<
  string,
  { title: string; active: IconName; idle: IconName; isAdd?: boolean }
> = {
  home: { title: 'Home', active: 'home', idle: 'home-outline' },
  wardrobe: { title: 'Closet', active: 'albums', idle: 'albums-outline' },
  add: { title: 'Add', active: 'add', idle: 'add', isAdd: true },
  ask: { title: 'Styling', active: 'sparkles', idle: 'sparkles-outline' },
  profile: { title: 'Profile', active: 'person-circle', idle: 'person-circle-outline' },
};

const MENU: { label: string; icon: IconName; href: string }[] = [
  { label: 'Add item', icon: 'camera-outline', href: '/add' },
  { label: 'Dress me', icon: 'shirt-outline', href: '/dress-me' },
  { label: 'Plan outfit', icon: 'calendar-outline', href: '/planner' },
  { label: 'Virtual Try-On', icon: 'body-outline', href: '/try-on' },
];

function CustomTabBar({
  state,
  navigation,
  onOpenAdd,
}: CustomTabBarProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const theme = { primary: colors.accent, barBg: colors.tabBar, border: colors.border, inactive: colors.textMuted };
  const visibleRoutes = state.routes.filter((r) => r.name !== 'outfits');

  return (
    <View
      style={[
        styles.barWrap,
        {
          backgroundColor: theme.barBg,
          borderTopColor: theme.border,
          paddingBottom: Platform.OS === 'ios' ? 20 : 8,
        },
      ]}>
      {visibleRoutes.map((route) => {
        const realIndex = state.routes.findIndex((r) => r.key === route.key);
        const focused = state.index === realIndex;
        const meta = META[route.name] ?? {
          title: route.name,
          active: 'ellipse',
          idle: 'ellipse-outline',
        };

        if (meta.isAdd) {
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel="Add tab"
              onPress={onOpenAdd}
              style={styles.centerSlot}>
              <View style={[styles.addCircle, { backgroundColor: colors.accent, shadowColor: colors.accent }]}>
                <Ionicons name="add" size={30} color={colors.onAccent} />
              </View>
              <Text style={[styles.label, { color: theme.inactive, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>
                Add
              </Text>
            </Pressable>
          );
        }

        const onPress = () => {
          let defaultPrevented = false;
          try {
            if (typeof navigation?.emit === 'function') {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              defaultPrevented = Boolean(event?.defaultPrevented);
            }
          } catch {
            defaultPrevented = false;
          }

          if (!focused && !defaultPrevented) {
            if (typeof navigation?.navigate === 'function') {
              navigation.navigate(route.name as never);
            } else {
              router.navigate(`/(tabs)/${route.name}` as Href);
            }
          }
        };

        const tint = focused ? theme.primary : theme.inactive;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityLabel={`${meta.title} tab`}
            onPress={onPress}
            style={styles.tabSlot}>
            <View style={styles.iconPill}>
              {route.name === 'wardrobe' ? (
                <MaterialCommunityIcons name={focused ? 'wardrobe' : 'wardrobe-outline'} size={25} color={tint} />
              ) : (
                <Ionicons name={focused ? meta.active : meta.idle} size={24} color={tint} />
              )}
            </View>
            <Text
              style={[
                styles.label,
                {
                  color: tint,
                  fontFamily: focused ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_500Medium',
                },
              ]}>
              {meta.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const { loading, signedIn } = useAuth();
  const router = useRouter();
  const [menu, setMenu] = useState(false);

  if (!loading && !signedIn) return <Redirect href="/login" />;

  const handleNavigateMenu = (href: string) => {
    setMenu(false);
    router.push(href as Href);
  };

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          sceneStyle: { backgroundColor: colors.background },
        }}
        tabBar={(props) => <CustomTabBar {...props} onOpenAdd={() => setMenu(true)} />}>
        <Tabs.Screen name="home" options={{ title: 'Home' }} />
        <Tabs.Screen name="wardrobe" options={{ title: 'Closet' }} />
        <Tabs.Screen name="add" options={{ title: 'Add' }} />
        <Tabs.Screen name="ask" options={{ title: 'Styling' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
        <Tabs.Screen name="outfits" options={{ href: null }} />
      </Tabs>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setMenu(false)}>
          <View style={styles.menu}>
            {MENU.map((m) => (
              <Pressable
                key={m.label}
                accessibilityRole="button"
                style={styles.menuRow}
                onPress={() => handleNavigateMenu(m.href)}>
                <Ionicons name={m.icon} size={22} color="#FFFFFF" />
                <Text style={styles.menuText}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  barWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: 6,
    overflow: 'visible',
  },
  tabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 1,
    gap: 2,
  },
  iconPill: {
    width: 40,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: BLUE_TAB_THEME.primarySoft,
  },
  label: {
    fontSize: 11,
    lineHeight: 13,
  },
  centerSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 1,
    gap: 2,
  },
  addRing: {
    padding: 4,
    borderRadius: 34,
    backgroundColor: BLUE_TAB_THEME.primarySoft,
    marginBottom: 4,
  },
  addCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    marginTop: -22,
    backgroundColor: BLUE_TAB_THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: BLUE_TAB_THEME.primary,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 108,
  },
  menu: {
    width: 240,
    borderRadius: 20,
    paddingVertical: 8,
    backgroundColor: '#1E293B',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
  },
  menuText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 15,
    color: '#FFFFFF',
  },
});
