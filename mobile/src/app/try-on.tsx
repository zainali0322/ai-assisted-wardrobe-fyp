import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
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

  return (
    <Screen padded={false}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={IconSize.md} color={colors.text} />
          <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>Back</Text>
        </Pressable>
      </View>
      <TryOnScreen wardrobeItems={garments} />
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
