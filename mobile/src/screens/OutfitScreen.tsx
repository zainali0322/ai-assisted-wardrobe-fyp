import React, { useState } from 'react';
import { SafeAreaView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { tokens } from '../../theme/tokens';
import { AppIcon } from '../../components/AppIcon';
import { ScannerBeamAnimation, TryOnWaveAnimation } from '../../components/TaskAnimations';

export function OutfitScreen() {
  const [tab, setTab] = useState<'Outfit' | 'Packing' | 'Calendar'>('Outfit');
  const [honestMode, setHonestMode] = useState(true);
  const [lang, setLang] = useState<'EN' | 'Roman Urdu'>('EN');
  const [modeAnim, setModeAnim] = useState<'none' | 'scan' | 'tryon'>('none');

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>Outfit Studio</Text>

        <View style={styles.tabs}>
          {(['Outfit', 'Packing', 'Calendar'] as const).map((t) => (
            <TouchableOpacity
              key={t}
              style={[styles.tabBtn, tab === t && styles.tabActive]}
              onPress={() => setTab(t)}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.togglesRow}>
          <View style={styles.toggleCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppIcon name="shield" size={16} color={tokens.colors.indigo} />
              <Text style={styles.toggleLabel}>Honest Mode</Text>
            </View>
            <Switch value={honestMode} onValueChange={setHonestMode} />
          </View>

          <TouchableOpacity
            style={styles.toggleCard}
            onPress={() => setLang((prev) => (prev === 'EN' ? 'Roman Urdu' : 'EN'))}
          >
            <AppIcon name="language" size={16} color={tokens.colors.indigo} />
            <Text style={styles.toggleLabel}>{lang}</Text>
          </TouchableOpacity>
        </View>

        {modeAnim === 'scan' ? (
          <View style={{ marginBottom: 14 }}>
            <ScannerBeamAnimation label="Scanning garment edges & fabric" />
          </View>
        ) : null}

        {modeAnim === 'tryon' ? (
          <View style={{ marginBottom: 14 }}>
            <TryOnWaveAnimation label="Rendering virtual try-on drape" />
          </View>
        ) : null}

        <View style={styles.studioCard}>
          <Text style={styles.cardTitle}>
            {lang === 'EN' ? 'Ready for Virtual Try-On' : 'Try-On ke liye tayyar'}
          </Text>
          <Text style={styles.cardSub}>
            {honestMode
              ? 'Honest critique enabled: checks fit, color clash & repeat wear.'
              : 'Standard styling suggestions active.'}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setModeAnim(modeAnim === 'tryon' ? 'none' : 'tryon')}
            >
              <AppIcon name="wand" size={16} color="#FFFFFF" />
              <Text style={styles.primaryText}>Try-On Look</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() => setModeAnim(modeAnim === 'scan' ? 'none' : 'scan')}
            >
              <AppIcon name="camera" size={16} color={tokens.colors.indigo} />
              <Text style={styles.outlineText}>Scan Item</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.colors.canvas },
  content: { padding: 16 },
  title: { fontSize: 24, fontWeight: '700', color: tokens.colors.ink, marginBottom: 14 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: tokens.colors.ink, borderColor: tokens.colors.ink },
  tabText: { fontSize: 13, fontWeight: '600', color: tokens.colors.ink },
  tabTextActive: { color: '#FFFFFF' },
  togglesRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  toggleCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
  },
  toggleLabel: { fontSize: 13, fontWeight: '600', color: tokens.colors.ink },
  studioCard: {
    backgroundColor: tokens.colors.surface,
    borderRadius: tokens.radius.xl,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    padding: 18,
  },
  cardTitle: { fontSize: 17, fontWeight: '700', color: tokens.colors.ink },
  cardSub: { fontSize: 13, color: tokens.colors.inkMuted, marginTop: 6, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  primaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.indigo,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  outlineBtn: {
    paddingHorizontal: 16,
    height: 46,
    borderRadius: tokens.radius.pill,
    borderWidth: 1.5,
    borderColor: tokens.colors.indigo,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineText: { color: tokens.colors.indigo, fontWeight: '600', fontSize: 14 },
});
