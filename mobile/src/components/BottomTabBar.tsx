import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { tokens } from '../../theme/tokens';
import { AppIcon, AppIconName } from '../../components/AppIcon';

export type TabKey = 'home' | 'closet' | 'add' | 'outfit' | 'profile';

type Props = {
  active: TabKey;
  onSelect: (tab: TabKey) => void;
};

const TABS: { key: TabKey; label: string; icon: AppIconName }[] = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'closet', label: 'Closet', icon: 'closet' },
  { key: 'add', label: 'Add', icon: 'plus' },
  { key: 'outfit', label: 'Outfit', icon: 'outfit' },
  { key: 'profile', label: 'Profile', icon: 'profile' },
];

export function BottomTabBar({ active, onSelect }: Props) {
  return (
    <View style={styles.bar}>
      {TABS.map((t) => {
        if (t.key === 'add') {
          return (
            <TouchableOpacity
              key={t.key}
              style={styles.fab}
              activeOpacity={0.88}
              onPress={() => onSelect('add')}
            >
              <AppIcon name="plus" size={24} color="#FFFFFF" strokeWidth={2.3} />
            </TouchableOpacity>
          );
        }

        const isActive = active === t.key;
        return (
          <TouchableOpacity
            key={t.key}
            style={styles.tab}
            activeOpacity={0.8}
            onPress={() => onSelect(t.key)}
          >
            <AppIcon
              name={t.icon}
              size={21}
              color={isActive ? tokens.colors.indigo : tokens.colors.inkMuted}
            />
            <Text style={[styles.label, isActive && styles.labelActive]}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 14,
    height: 66,
    borderRadius: tokens.radius.xl,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
  },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 3, minWidth: 52 },
  label: { fontSize: 11, fontWeight: '500', color: tokens.colors.inkMuted },
  labelActive: { color: tokens.colors.indigo, fontWeight: '700' },
  fab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: tokens.colors.indigo,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    borderWidth: 4,
    borderColor: tokens.colors.canvas,
  },
});
