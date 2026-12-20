import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import MeasurementsScreen from '@/screens/MeasurementsScreen';
import { IconSize } from '@/theme/layout';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function MeasurementsRoute() {
  const router = useRouter();
  const { colors } = useTheme();
  const { userId } = useAuth();

  return (
    <Screen padded={false}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={IconSize.md} color={colors.text} />
          <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>Back</Text>
        </Pressable>
      </View>
      <MeasurementsScreen userId={userId} />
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
