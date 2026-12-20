import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import TryOnScreen from '@/screens/TryOnScreen';
import { useGarments } from '@/state/GarmentsContext';
import { IconSize } from '@/theme/layout';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function TryOnRoute() {
  const router = useRouter();
  const { colors } = useTheme();
  const { garments } = useGarments();
  const { garmentIds } = useLocalSearchParams<{ garmentIds?: string }>();

  // The stylist chat sends the recommended outfit as a JSON list of garment ids.
  let initialSelectedIds: string[] = [];
  try {
    const parsed = garmentIds ? JSON.parse(garmentIds) : [];
    if (Array.isArray(parsed)) initialSelectedIds = parsed.map(String).filter(Boolean).slice(0, 3);
  } catch {
    initialSelectedIds = [];
  }

  return (
    <Screen padded={false}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={IconSize.md} color={colors.text} />
          <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>Back</Text>
        </Pressable>
      </View>
      <TryOnScreen wardrobeItems={garments} initialSelectedIds={initialSelectedIds} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
});
