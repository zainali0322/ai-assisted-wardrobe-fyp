import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface BottomTabBarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onPressAdd: () => void;
}

const BLUE_PRIMARY = '#2563EB';
const BLUE_ACTIVE = '#1D4ED8';
const INACTIVE = '#64748B';

export default function BottomTabBar({
  activeTab,
  onSelectTab,
  onPressAdd,
}: BottomTabBarProps) {
  const leftTabs = [
    { key: 'home', label: 'Home', icon: 'home-outline' as const },
    { key: 'closet', label: 'Closet', icon: 'shirt-outline' as const },
  ];

  const rightTabs = [
    { key: 'outfits', label: 'Outfits', icon: 'sparkles-outline' as const },
    { key: 'profile', label: 'Profile', icon: 'person-outline' as const },
  ];

  return (
    <View style={styles.wrapper}>
      <View style={styles.bar}>
        {leftTabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={styles.tab}
              onPress={() => onSelectTab(t.key)}
              activeOpacity={0.75}
            >
              <Ionicons
                name={t.icon}
                size={22}
                color={active ? BLUE_ACTIVE : INACTIVE}
              />
              <Text style={[styles.label, active && styles.labelActive]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={styles.fab}
          onPress={onPressAdd}
          activeOpacity={0.85}
          accessibilityLabel="Add clothing item"
        >
          <Ionicons name="add" size={28} color="#FFFFFF" />
        </TouchableOpacity>

        {rightTabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={styles.tab}
              onPress={() => onSelectTab(t.key)}
              activeOpacity={0.75}
            >
              <Ionicons
                name={t.icon}
                size={22}
                color={active ? BLUE_ACTIVE : INACTIVE}
              />
              <Text style={[styles.label, active && styles.labelActive]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: 'transparent',
    paddingHorizontal: 12,
    paddingBottom: Platform.OS === 'ios' ? 20 : 10,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    elevation: 6,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  label: {
    fontSize: 11,
    color: INACTIVE,
    marginTop: 2,
    fontWeight: '500',
  },
  labelActive: {
    color: BLUE_ACTIVE,
    fontWeight: '700',
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: BLUE_PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 6,
    marginTop: -22,
    elevation: 8,
  },
});
