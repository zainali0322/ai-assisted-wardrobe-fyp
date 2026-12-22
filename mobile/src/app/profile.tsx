import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useGarments } from '@/state/GarmentsContext';
import { useTheme } from '@/theme/ThemeProvider';
import { Typography } from '@/theme/typography';

export default function ProfileScreen() {
  const { garments } = useGarments();
  const { colors } = useTheme();
  const count = garments.length;
  const progress = Math.min(Math.round((count / 5) * 100), 100);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 80 }}>
      <View style={{ alignItems: 'center', padding: 24 }}>
        <View style={[styles.avatar, { backgroundColor: '#8B5E3C' }]}>
          <Text style={{ color: '#fff', fontSize: 32, fontWeight: '700' }}>A</Text>
        </View>
        <Text style={[Typography.h2, { color: colors.text, marginTop: 10 }]}>Awyss</Text>
        <Text style={{ color: colors.text + '99' }}>@awyss</Text>
      </View>

      <View style={styles.statsRow}>
        {[
          ['Items', count],
          ['Outfits', 0],
          ['Selfies', 0],
          ['Lookbook', 0],
        ].map(([label, val]) => (
          <View key={String(label)} style={{ alignItems: 'center', flex: 1 }}>
            <Text style={{ fontWeight: '700', color: colors.text, fontSize: 18 }}>{val}</Text>
            <Text style={{ color: colors.text + '99', fontSize: 12 }}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.progressCard, { backgroundColor: colors.card }]}>
        <Text style={{ fontWeight: '600', color: colors.text }}>
          Add 5 items to your Wardrobe
        </Text>
        <Text style={{ color: colors.text + '99', marginTop: 4 }}>
          Set up {progress}% complete
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: { flexDirection: 'row', marginTop: 20, paddingHorizontal: 20 },
  progressCard: { margin: 20, padding: 16, borderRadius: 14 },
});
