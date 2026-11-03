// Outfits tab: will let the user request and review outfit suggestions.
// For now it is a themed placeholder so navigation can be tested.

import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/useTheme';
import { IconSize, MaxContentWidth, ScreenPadding } from '@/theme/layout';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function OutfitsScreen() {
  const { colors } = useTheme();

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <Ionicons name="sparkles-outline" size={IconSize.xl} color={colors.accent} />
        <Text style={[Typography.title, styles.title, { color: colors.text }]}>
          Outfits
        </Text>
        <Text style={[Typography.body, styles.message, { color: colors.textMuted }]}>
          The event picker and three outfit suggestions will live here.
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
