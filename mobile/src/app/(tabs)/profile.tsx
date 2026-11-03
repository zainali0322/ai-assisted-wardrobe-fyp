// Profile tab: will hold the style summary, theme setting, and privacy controls.
// For now it is a themed placeholder so navigation can be tested.

import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/useTheme';
import { IconSize, MaxContentWidth, ScreenPadding } from '@/theme/layout';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function ProfileScreen() {
  const { colors } = useTheme();

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <Ionicons name="person-outline" size={IconSize.xl} color={colors.accent} />
        <Text style={[Typography.title, styles.title, { color: colors.text }]}>
          Profile
        </Text>
        <Text style={[Typography.body, styles.message, { color: colors.textMuted }]}>
          Your style quiz, theme setting, and privacy controls will live here.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    padding: ScreenPadding,
    gap: Spacing.md,
  },
  title: {
    textAlign: 'center',
  },
  message: {
    textAlign: 'center',
  },
});
