// Profile tab: account, privacy note, sign out, delete account.

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { deleteAccount } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { USE_MOCK_API } from '@/config';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const { email, signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function removeAccount() {
    setBusy(true);
    setError('');
    try {
      await deleteAccount();
      await signOut();
    } catch {
      setError('Could not delete your account right now. Please try again.');
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={[Typography.title, { color: colors.text }]}>Profile</Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.caption, { color: colors.textMuted }]}>Signed in as</Text>
        <Text style={[Typography.body, { color: colors.text }]}>{email}</Text>
        {USE_MOCK_API ? (
          <Text style={[Typography.caption, { color: colors.warning }]}>Demo mode: data is fake and not saved.</Text>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
        <Text style={[Typography.heading, { color: colors.text }]}>Your privacy</Text>
        <Text style={[Typography.caption, { color: colors.textMuted }]}>
          Your clothes photos are stored on our server under your account and analysed by Google Gemini to suggest tags and
          outfits. Only you can see your wardrobe. You can delete everything at any time below.
        </Text>
      </View>

      <Button title="Sign out" variant="secondary" icon="log-out-outline" onPress={signOut} />

      {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}
      {confirming ? (
        <View style={styles.gap}>
          <Text style={[Typography.body, { color: colors.text }]}>
            This permanently deletes your account, photos and saved outfits.
          </Text>
          <Button title="Yes, delete my account" variant="danger" onPress={removeAccount} loading={busy} />
          <Button title="Cancel" variant="secondary" onPress={() => setConfirming(false)} />
        </View>
      ) : (
        <Button title="Delete my account" variant="secondary" icon="trash-outline" onPress={() => setConfirming(true)} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.lg, gap: Spacing.xs },
  gap: { gap: Spacing.sm },
});
