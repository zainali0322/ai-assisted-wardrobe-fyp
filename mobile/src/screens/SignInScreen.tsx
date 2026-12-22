import React, { useState } from 'react';
import {
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { tokens, GenderIdentity } from '../../theme/tokens';
import { AppIcon } from '../../components/AppIcon';

const GENDER_OPTIONS: { id: GenderIdentity; label: string; hint: string }[] = [
  { id: 'male', label: 'Male', hint: 'Menswear & tailored cuts' },
  { id: 'female', label: 'Female', hint: 'Womenswear & draped fits' },
  { id: 'trans', label: 'Trans', hint: 'Affirming & fluid styling' },
];

type Props = {
  onComplete: (payload: { name: string; gender: GenderIdentity }) => void;
};

export function SignInScreen({ onComplete }: Props) {
  const [name, setName] = useState('Zain');
  const [gender, setGender] = useState<GenderIdentity>('male');

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.badge}>
          <AppIcon name="outfit" size={18} color={tokens.colors.indigo} />
          <Text style={styles.badgeText}>Smart Wardrobe</Text>
        </View>

        <Text style={styles.heading}>Sign in & set your fit</Text>
        <Text style={styles.sub}>
          Choose your identity so outfit combos and try-ons match your proportions from day one.
        </Text>

        <Text style={styles.label}>Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          placeholderTextColor={tokens.colors.inkMuted}
          style={styles.input}
        />

        <Text style={styles.label}>Identity</Text>
        <View style={styles.genderGrid}>
          {GENDER_OPTIONS.map((opt) => {
            const active = gender === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                style={[styles.genderCard, active && styles.genderCardActive]}
                activeOpacity={0.8}
                onPress={() => setGender(opt.id)}
              >
                <View style={styles.genderTop}>
                  <Text style={[styles.genderLabel, active && styles.genderLabelActive]}>
                    {opt.label}
                  </Text>
                  {active ? (
                    <AppIcon name="check" size={16} color={tokens.colors.indigo} />
                  ) : null}
                </View>
                <Text style={styles.genderHint}>{opt.hint}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.cta}
          activeOpacity={0.88}
          onPress={() => onComplete({ name: name.trim() || 'Guest', gender })}
        >
          <Text style={styles.ctaText}>Continue to Wardrobe</Text>
          <AppIcon name="chevronRight" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.colors.canvas },
  container: { flex: 1, padding: 20, justifyContent: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.periwinkle,
    marginBottom: 14,
  },
  badgeText: { fontSize: 12, fontWeight: '600', color: tokens.colors.indigo },
  heading: { fontSize: 28, fontWeight: '700', color: tokens.colors.ink, letterSpacing: -0.4 },
  sub: { fontSize: 14, color: tokens.colors.inkMuted, marginTop: 6, marginBottom: 22, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '600', color: tokens.colors.ink, marginBottom: 8 },
  input: {
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: tokens.colors.ink,
    marginBottom: 18,
  },
  genderGrid: { gap: 10, marginBottom: 26 },
  genderCard: {
    backgroundColor: tokens.colors.surface,
    borderWidth: 1.5,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius.lg,
    padding: 14,
  },
  genderCardActive: {
    borderColor: tokens.colors.indigo,
    backgroundColor: tokens.colors.periwinkle,
  },
  genderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  genderLabel: { fontSize: 16, fontWeight: '700', color: tokens.colors.ink },
  genderLabelActive: { color: tokens.colors.indigo },
  genderHint: { fontSize: 12, color: tokens.colors.inkMuted, marginTop: 4 },
  cta: {
    height: 52,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.indigo,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
