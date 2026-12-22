import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { Typography } from '@/theme/typography';

export default function PlannerScreen() {
  const { colors } = useTheme();
  const [selectedIdx, setSelectedIdx] = useState(0);

  const weekDays = useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 = Sun
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return {
        date: d,
        short: d.toLocaleDateString('en-US', { weekday: 'short' }),
        fullDay: d.toLocaleDateString('en-US', { weekday: 'long' }),
        label: d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
        dayNum: d.getDate(),
      };
    });
  }, []);

  const current = weekDays[selectedIdx] || weekDays[0];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 100 }}>
      <View style={{ padding: 20 }}>
        <Text style={[Typography.h2, { color: colors.text }]}>{current.fullDay}</Text>
        <Text style={{ color: colors.text + '99' }}>{current.label}</Text>
      </View>

      <View style={styles.daysRow}>
        {weekDays.map((item, i) => {
          const active = i === selectedIdx;
          return (
            <Pressable
              key={item.label}
              onPress={() => setSelectedIdx(i)}
              style={[styles.dayCol, active && { backgroundColor: '#A3E635', borderRadius: 10 }]}>
              <Text style={{ fontSize: 12, color: colors.text }}>{item.short}</Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>
                {item.dayNum}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ alignItems: 'center', marginTop: 80 }}>
        <Text style={{ fontSize: 40 }}>＋</Text>
        <Text style={{ color: colors.text + '99', marginTop: 12 }}>No items in wardrobe.</Text>
        <Text style={{ color: colors.text + '99' }}>Add items to start planning.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16 },
  dayCol: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 8, minWidth: 42 },
});
