// Profile tab ("Me"): editorial member card, appearance switcher, studio tools, privacy, sign out & delete.

import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { deleteAccount } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { USE_MOCK_API } from '@/config';
import { useTheme } from '@/hooks/useTheme';
import { useGarments } from '@/state/GarmentsContext';
import type { ThemeMode } from '@/theme/ThemeContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, mode, setMode } = useTheme();
  const { email, signOut } = useAuth();
  const { garments } = useGarments();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const initial = (email || 'U').trim().charAt(0).toUpperCase();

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
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[Typography.kicker, { color: colors.textMuted }]}>ACCOUNT & STUDIO</Text>
          <Text style={[Typography.title, { color: colors.text }]}>Profile</Text>
        </View>

        {/* Editorial Member Card */}
        <View style={[styles.profileCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.avatar, { backgroundColor: colors.lime }]}>
            <Text style={[Typography.title, { color: colors.onLime }]}>{initial}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[Typography.kicker, { color: colors.textMuted }]}>WARDROBE MEMBER</Text>
            <Text style={[Typography.label, { color: colors.text }]} numberOfLines={1}>
              {email || 'Signed in user'}
            </Text>
            {USE_MOCK_API ? (
              <Text style={[Typography.caption, { color: colors.warning }]}>Demo mode (mock data)</Text>
            ) : null}
          </View>
          <View style={[styles.countChip, { backgroundColor: colors.studioTile }]}>
            <Text style={[Typography.label, { color: colors.text }]}>{garments.length}</Text>
            <Text style={[styles.countSub, { color: colors.textMuted }]}>items</Text>
          </View>
        </View>

        {/* Appearance Switcher */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.kicker, { color: colors.textMuted }]}>APPEARANCE</Text>
          <SegmentedControl<ThemeMode>
            value={mode}
            onChange={setMode}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </View>

        {/* Studio Links */}
        <View style={[styles.menuCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable onPress={() => router.push('/measurements' as Href)} style={styles.menuRow}>
            <View style={[styles.menuIcon, { backgroundColor: colors.studioTile }]}>
              <Ionicons name="resize-outline" size={18} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.label, { color: colors.text }]}>Body Measurements & Fit</Text>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>Height, chest, waist, fit & city</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <Pressable onPress={() => router.push('/try-on' as Href)} style={styles.menuRow}>
            <View style={[styles.menuIcon, { backgroundColor: colors.limeSoft }]}>
              <Ionicons name="body-outline" size={18} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.label, { color: colors.text }]}>Virtual Fitting Room</Text>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>Try single pieces or full outfits</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* Privacy Card */}
        <View style={[styles.card, { backgroundColor: colors.studioTile, borderColor: colors.border }]}>
          <View style={styles.privacyHeader}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.text} />
            <Text style={[Typography.kicker, { color: colors.text }]}>YOUR PRIVACY</Text>
          </View>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            Your wardrobe photos are stored privately under your account and analysed by Google Gemini to suggest tags and
            outfits. Only you can view your closet, and you can delete everything at any time below.
          </Text>
        </View>

        <Button title="Sign out" variant="secondary" icon="log-out-outline" onPress={signOut} />

        {error ? <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text> : null}

        {confirming ? (
          <View style={[styles.dangerCard, { backgroundColor: colors.surface, borderColor: colors.error }]}>
            <Text style={[Typography.label, { color: colors.text }]}>Delete account permanently?</Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              This permanently removes your account, garment photos, and saved lookbook outfits.
            </Text>
            <Button title="Yes, delete my account" variant="danger" onPress={removeAccount} loading={busy} />
            <Button title="Cancel" variant="secondary" onPress={() => setConfirming(false)} />
          </View>
        ) : (
          <Button
            title="Delete my account"
            variant="ghost"
            icon="trash-outline"
            onPress={() => setConfirming(true)}
          />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxl },
  header: { gap: 2 },
  profileCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countChip: {
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  countSub: { fontSize: 10, fontWeight: '600' },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  menuCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
  },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: 1, marginLeft: 66 },
  privacyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dangerCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
});
