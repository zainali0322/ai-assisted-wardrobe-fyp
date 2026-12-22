// The app opens here and sends the user to Login or to the Wardrobe tab.

import type { Href } from 'expo-router';
import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useTheme } from '@/hooks/useTheme';

export default function IndexScreen() {
  const { loading, signedIn } = useAuth();
  const { colors } = useTheme();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return <Redirect href={(signedIn ? '/home' : '/login') as Href} />;
}
