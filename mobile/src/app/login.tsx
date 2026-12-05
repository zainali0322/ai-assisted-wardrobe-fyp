// Sign in / create account (Supabase Auth). Not shown in mock mode.

import { Redirect } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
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

  const input = [styles.input, Typography.body, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }];

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.form}>
        <Text style={[Typography.title, { color: colors.text }]}>Smart Wardrobe</Text>
        <Text style={[Typography.body, { color: colors.textMuted }]}>
          {mode === 'in' ? 'Sign in to see your wardrobe.' : 'Create an account to start your wardrobe.'}
        </Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          style={input}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Password (6+ characters)"
          placeholderTextColor={colors.textMuted}
          secureTextEntry
          autoCapitalize="none"
          style={input}
        />
        {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}
        {info ? <Text style={[Typography.caption, { color: colors.success }]}>{info}</Text> : null}
        <Button title={mode === 'in' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} />
        <Button
          title={mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
          variant="secondary"
          onPress={() => {
            setMode(mode === 'in' ? 'up' : 'in');
            setError('');
            setInfo('');
          }}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { flex: 1, justifyContent: 'center', gap: Spacing.md },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 48 },
});
