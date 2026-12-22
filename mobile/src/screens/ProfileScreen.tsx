import React from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { tokens, GenderIdentity } from '../../theme/tokens';
import { AppIcon } from '../../components/AppIcon';

type Props = {
  userName: string;
  gender: GenderIdentity;
  itemCount: number;
  onResetSignIn: () => void;
};

export function ProfileScreen({ userName, gender, itemCount, onResetSignIn }: Props) {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{userName.slice(0, 1).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{userName}</Text>
        <Text style={styles.handle}>Identity: {gender.toUpperCase()}</Text>

        <View style={styles.stats}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{itemCount}</Text>
            <Text style={styles.statLabel}>Items</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>2</Text>
            <Text style={styles.statLabel}>Daily Picks</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{itemCount >= 5 ? 'Active' : 'Locked'}</Text>
            <Text style={styles.statLabel}>Tips</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.row} onPress={onResetSignIn}>
          <AppIcon name="settings" size={18} color={tokens.colors.ink} />
          <Text style={styles.rowText}>Change Name / Identity (Male, Female, Trans)</Text>
          <AppIcon name="chevronRight" size={18} color={tokens.colors.inkMuted} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.colors.canvas },
  content: { padding: 20, alignItems: 'center' },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: tokens.colors.indigo,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  avatarText: { color: '#FFFFFF', fontSize: 28, fontWeight: '700' },
  name: { fontSize: 22, fontWeight: '700', color: tokens.colors.ink, marginTop: 12 },
  handle: { fontSize: 13, color: tokens.colors.inkMuted, marginTop: 2 },
  stats: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 22, marginBottom: 20 },
  statBox: {
    flex: 1,
    backgroundColor: tokens.colors.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    padding: 14,
    alignItems: 'center',
  },
  statNum: { fontSize: 18, fontWeight: '700', color: tokens.colors.ink },
  statLabel: { fontSize: 12, color: tokens.colors.inkMuted, marginTop: 2 },
  row: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: tokens.colors.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    padding: 14,
  },
  rowText: { flex: 1, fontSize: 14, fontWeight: '600', color: tokens.colors.ink },
});
