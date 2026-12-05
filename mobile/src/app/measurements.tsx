import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import MeasurementsScreen from '@/screens/MeasurementsScreen';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function MeasurementsRoute() {
  const router = useRouter();
  const { colors } = useTheme();
  const { userId } = useAuth();

  return (
    <Screen padded={false}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <View style={styles.center}>
          <Text style={[Typography.kicker, { color: colors.textMuted }]}>FIT PROFILE</Text>
          <Text style={[Typography.heading, { color: colors.text }]}>Measurements</Text>
        </View>
        <View style={styles.spacer} />
      </View>
      <MeasurementsScreen userId={userId} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: 1,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { alignItems: 'center' },
  spacer: { width: 38 },
});
