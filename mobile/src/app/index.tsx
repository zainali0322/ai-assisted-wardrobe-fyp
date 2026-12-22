import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import BrandRefreshLogo from '@/components/BrandRefreshLogo';
import { useGarments } from '@/state/GarmentsContext';
import { useTheme } from '@/theme/ThemeProvider';
import { Typography } from '@/theme/typography';

export default function HomeScreen() {
  const { garments, refresh } = useGarments();
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();
  const { colors } = useTheme();

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setTimeout(() => setRefreshing(false), 600);
    }
  }, [refresh]);

  const count = garments.length;
  const progress = Math.min(count, 5);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: 100 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="transparent"
          colors={['transparent']}
        />
      }>
      <BrandRefreshLogo refreshing={refreshing} size={64} />

      <View style={styles.header}>
        <Text style={[Typography.h1, { color: colors.text }]}>Hello, Guest</Text>
      </View>

      <View style={styles.section}>
        <Text style={[Typography.h2, { color: colors.text }]}>Build your closet</Text>
        <Text style={{ color: colors.text + '99', marginTop: 4 }}>
          Snap a photo - Beautify and tag it, all by AI
        </Text>
      </View>

      <View style={[styles.progressCard, { backgroundColor: colors.card }]}>
        <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>
          Add {Math.max(0, 5 - count)} items to unlock personalized styling
        </Text>
        <Text style={{ alignSelf: 'flex-end', color: colors.text + '99', marginTop: 4 }}>
          {progress} / 5
        </Text>
        <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.progressFill,
              { width: `${(progress / 5) * 100}%`, backgroundColor: '#3B82F6' },
            ]}
          />
        </View>
        <Pressable
          style={[styles.addBtn, { backgroundColor: colors.text }]}
          onPress={() => router.push('/add')}>
          <Text style={{ color: colors.background, fontWeight: '700', fontSize: 16 }}>
            + Add item
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { padding: 20, paddingTop: 12 },
  section: { paddingHorizontal: 20, marginTop: 12 },
  progressCard: {
    margin: 20,
    padding: 20,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  progressBar: { height: 6, borderRadius: 3, overflow: 'hidden', marginVertical: 12 },
  progressFill: { height: '100%', borderRadius: 3 },
  addBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
});
