// Profile tab: account, privacy note, sign out, delete account.

import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { deleteAccount, getStyleStats, type StyleStats } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import type { ThemeMode } from '@/theme/ThemeContext';
import { USE_MOCK_API } from '@/config';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, mode, setMode } = useTheme();
  const { email, signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<StyleStats | null>(null);

  useEffect(() => {
    getStyleStats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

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
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
          <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={[Typography.title, { color: colors.text }]}>{(email || '?').charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={[Typography.heading, { color: colors.text }]}>Profile</Text>
        </View>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>Signed in as</Text>
          <Text style={[Typography.body, { color: colors.text }]}>{email}</Text>
          {USE_MOCK_API ? (
            <Text style={[Typography.caption, { color: colors.warning }]}>Demo mode: data is fake and not saved.</Text>
          ) : null}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.heading, { color: colors.text }]}>Appearance</Text>
          <View style={styles.themeRow}>
            {(['system', 'light', 'dark'] as ThemeMode[]).map((m) => (
              <Chip
                key={m}
                label={m === 'system' ? 'System' : m === 'light' ? 'Light' : 'Dark'}
                selected={mode === m}
                onPress={() => setMode(m)}
              />
            ))}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
          <Text style={[Typography.heading, { color: colors.text }]}>Your privacy</Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            Your clothes photos are stored on our server under your account and analysed by Google Gemini to suggest tags and
            outfits. Only you can see your wardrobe. You can delete everything at any time below.
          </Text>
        </View>

        {stats && stats.total > 0 ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[Typography.heading, { color: colors.text }]}>Style stats</Text>
            <Text style={[Typography.body, { color: colors.text }]}>
              {stats.total} items · {stats.worn} worn · {stats.never_worn} never worn
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted, textTransform: 'capitalize' }]}>
              {Object.entries(stats.by_category)
                .map(([c, n]) => `${c}: ${n}`)
                .join('  ·  ')}
            </Text>
          </View>
        ) : null}

        <Button title="Outfit Planner" variant="secondary" icon="calendar-outline" onPress={() => router.push('/planner' as Href)} />
        <Button title="Body Measurements & Fit" variant="secondary" icon="resize-outline" onPress={() => router.push('/measurements' as Href)} />
        <Button title="Virtual Try-On" variant="secondary" icon="body-outline" onPress={() => router.push('/try-on' as Href)} />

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
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxl },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.lg, gap: Spacing.xs },
  themeRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  gap: { gap: Spacing.sm },
});
