// Editorial Whering-inspired Sign In / Create Account screen.

import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useTheme } from '@/hooks/useTheme';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function LoginScreen() {
  const { colors } = useTheme();
  const { signedIn, signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (signedIn) return <Redirect href="/wardrobe" />;

  async function submit() {
    setError('');
    setInfo('');
    if (!email.includes('@') || password.length < 6) {
      setError('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    const result = mode === 'in' ? await signIn(email, password) : await signUp(email, password);
    setBusy(false);
    if (result === 'CONFIRM_EMAIL') {
      setInfo('Account created. Check your email, confirm it, then sign in.');
      setMode('in');
    } else if (result) {
      setError(result);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.wrap}>
        <View style={styles.hero}>
          <View style={[styles.brandPill, { backgroundColor: colors.lime }]}>
            <Ionicons name="shirt-outline" size={14} color={colors.onLime} />
            <Text style={[Typography.kicker, { color: colors.onLime }]}>SMART WARDROBE</Text>
          </View>
          <Text style={[Typography.display, { color: colors.text }]}>
            Your closet,{'\n'}curated daily.
          </Text>
          <Text style={[Typography.body, { color: colors.textMuted }]}>
            Digitize your clothes, build outfit collages, and get AI styling tailored to your weather.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <SegmentedControl
            value={mode}
            onChange={(next) => {
              setMode(next);
              setError('');
              setInfo('');
            }}
            options={[
              { value: 'in', label: 'Sign in' },
              { value: 'up', label: 'Create account' },
            ]}
          />

          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email address"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            style={[
              styles.input,
              Typography.body,
              { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
            ]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password (6+ characters)"
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            autoCapitalize="none"
            style={[
              styles.input,
              Typography.body,
              { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
            ]}
          />

          {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}
          {info ? <Text style={[Typography.caption, { color: colors.success }]}>{info}</Text> : null}

          <Button
            title={mode === 'in' ? 'Sign in to closet' : 'Create my closet'}
            onPress={submit}
            loading={busy}
            icon="arrow-forward"
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.xl,
  },
  hero: {
    gap: Spacing.sm,
  },
  brandPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    marginBottom: 4,
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 48,
  },
});
