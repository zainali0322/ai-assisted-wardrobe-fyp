import React, { useMemo, useState } from 'react';
import {
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { tokens, GenderIdentity } from '../../theme/tokens';
import { AppIcon } from '../../components/AppIcon';
import { StylistThinkingAnimation, ComboPulseLoader } from '../../components/TaskAnimations';
import { ClosetItem, buildTopTwoCombos, getPostFiveItemTip } from '../../utils/outfitCombiner';

type Props = {
  userName: string;
  gender: GenderIdentity;
  weatherLabel?: string;
  items: ClosetItem[];
  isStylistThinking?: boolean;
  onScanAndAdd: () => void;
  onOpenSeeAll: () => void;
  onSelectCombo: (comboId: string) => void;
};

export function HomeScreen({
  userName,
  gender,
  weatherLabel = 'Lahore · 15°C',
  items,
  isStylistThinking = false,
  onScanAndAdd,
  onOpenSeeAll,
  onSelectCombo,
}: Props) {
  const [refreshTick, setRefreshTick] = useState(0);

  const count = items.length;
  const progress = Math.min(count / 5, 1);
  const tip = useMemo(() => getPostFiveItemTip(items, gender), [items, gender]);
  const topCombos = useMemo(() => {
    void refreshTick;
    return buildTopTwoCombos(items, gender, 15);
  }, [items, gender, refreshTick]);

  const deadStockCount = items.filter((i) => (i.daysSinceWorn || 0) >= 45).length;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Greeting + top icons */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Good morning,</Text>
            <Text style={styles.name}>{userName} ✨</Text>
          </View>
          <View style={styles.headerIcons}>
            <TouchableOpacity style={styles.headerBtn} activeOpacity={0.75}>
              <AppIcon name="bell" size={18} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerBtn} activeOpacity={0.75}>
              <AppIcon name="settings" size={18} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Weather pill */}
        <View style={styles.weatherPill}>
          <AppIcon name="sun" size={15} color={tokens.colors.indigo} />
          <Text style={styles.weatherText}>{weatherLabel}</Text>
        </View>

        {/* Build your closet (0/5 -> 5/5) */}
        <View style={styles.buildCard}>
          <View style={styles.buildTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Build your closet</Text>
              <Text style={styles.cardSub}>Snap a photo · AI tags & styles it</Text>
            </View>
            <View style={styles.hangerBadge}>
              <AppIcon name="camera" size={18} color={tokens.colors.indigo} />
            </View>
          </View>

          <View style={styles.progressMeta}>
            <Text style={styles.progressText}>{Math.min(count, 5)}/5 items</Text>
            <Text style={styles.progressText}>{Math.round(progress * 100)}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>

          <TouchableOpacity style={styles.scanBtn} activeOpacity={0.88} onPress={onScanAndAdd}>
            <AppIcon name="wand" size={16} color="#FFFFFF" />
            <Text style={styles.scanBtnText}>Scan & Add</Text>
          </TouchableOpacity>
        </View>

        {/* Post-5-item styling suggestion/tip */}
        {tip ? (
          <View style={styles.tipBanner}>
            <AppIcon name="layers" size={18} color={tokens.colors.indigo} />
            <View style={{ flex: 1 }}>
              <Text style={styles.tipTitle}>Stylist Tip (Unlocked at 5+ items)</Text>
              <Text style={styles.tipBody}>{tip}</Text>
            </View>
          </View>
        ) : null}

        {/* Wardrobe Health & Dead Stock */}
        <Text style={styles.sectionTitle}>Wardrobe Health & Dead Stock</Text>
        <View style={styles.healthRow}>
          <View style={styles.healthCard}>
            <View style={[styles.healthIcon, { backgroundColor: tokens.colors.blush }]}>
              <AppIcon name="flame" size={16} color={tokens.colors.deadStockText} />
            </View>
            <Text style={styles.healthValue}>{deadStockCount} Dead Stock alerts</Text>
            <Text style={styles.healthSub}>Needs rotation</Text>
          </View>
          <View style={styles.healthCard}>
            <View style={[styles.healthIcon, { backgroundColor: tokens.colors.periwinkle }]}>
              <AppIcon name="trend" size={16} color={tokens.colors.indigo} />
            </View>
            <Text style={styles.healthValue}>Cost-Per-Wear</Text>
            <Text style={styles.healthSub}>CPW Tracking</Text>
          </View>
        </View>

        {/* Stylist Thinking Animation (replaces loading message) */}
        {isStylistThinking ? (
          <View style={{ marginBottom: 16 }}>
            <StylistThinkingAnimation label="Stylist is pairing your 2 best combos" />
          </View>
        ) : null}

        {/* Today's Picks: always shows 2 auto-combined outfit cards */}
        <View style={styles.picksHeader}>
          <Text style={styles.sectionTitle}>Today's Picks</Text>
          <TouchableOpacity onPress={() => setRefreshTick((t) => t + 1)}>
            <Text style={styles.seeAll}>Refresh · See all →</Text>
          </TouchableOpacity>
        </View>

        {topCombos.length < 2 ? (
          <ComboPulseLoader />
        ) : (
          <View style={styles.picksGrid}>
            {topCombos.map((combo) => (
              <TouchableOpacity
                key={combo.id}
                style={styles.pickCard}
                activeOpacity={0.85}
                onPress={() => onSelectCombo(combo.id)}
              >
                <View style={styles.collage}>
                  {combo.items.slice(0, 2).map((piece) => (
                    <Image
                      key={piece.id}
                      source={{ uri: piece.imageUrl }}
                      style={styles.collageImg}
                      resizeMode="cover"
                    />
                  ))}
                </View>
                <View style={styles.pickMeta}>
                  <Text style={styles.pickTag}>{combo.tag}</Text>
                  <Text style={styles.pickFit}>· {combo.fitLabel}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <TouchableOpacity style={styles.secondaryLink} onPress={onOpenSeeAll}>
          <Text style={styles.secondaryLinkText}>Explore full closet & outfits</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.colors.canvas },
  content: { padding: 16, paddingBottom: 116 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  greeting: { fontSize: 26, fontWeight: '600', color: tokens.colors.ink, letterSpacing: -0.4 },
  name: { fontSize: 26, fontWeight: '700', color: tokens.colors.ink, letterSpacing: -0.4 },
  headerIcons: { flexDirection: 'row', gap: 8 },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    marginBottom: 16,
  },
  weatherText: { fontSize: 12, fontWeight: '600', color: tokens.colors.ink },
  buildCard: {
    backgroundColor: tokens.colors.surface,
    borderRadius: tokens.radius.xl,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    padding: 16,
    marginBottom: 14,
  },
  buildTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: tokens.colors.ink },
  cardSub: { fontSize: 12, color: tokens.colors.inkMuted, marginTop: 2 },
  hangerBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: tokens.colors.periwinkle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, marginBottom: 6 },
  progressText: { fontSize: 12, fontWeight: '600', color: tokens.colors.inkMuted },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: tokens.colors.surfaceMuted, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: tokens.colors.indigo, borderRadius: 4 },
  scanBtn: {
    marginTop: 14,
    height: 44,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.colors.indigo,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  scanBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  tipBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.colors.periwinkle,
    borderWidth: 1,
    borderColor: '#D6DCF7',
    marginBottom: 16,
  },
  tipTitle: { fontSize: 12, fontWeight: '700', color: tokens.colors.indigo },
  tipBody: { fontSize: 12, color: tokens.colors.ink, marginTop: 2, lineHeight: 17 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: tokens.colors.ink, marginBottom: 10 },
  healthRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  healthCard: {
    flex: 1,
    backgroundColor: tokens.colors.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    padding: 12,
  },
  healthIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  healthValue: { fontSize: 13, fontWeight: '700', color: tokens.colors.ink },
  healthSub: { fontSize: 11, color: tokens.colors.inkMuted, marginTop: 2 },
  picksHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  seeAll: { fontSize: 12, fontWeight: '600', color: tokens.colors.indigo },
  picksGrid: { flexDirection: 'row', gap: 12 },
  pickCard: {
    flex: 1,
    backgroundColor: tokens.colors.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    padding: 8,
  },
  collage: { flexDirection: 'row', gap: 6, height: 138, borderRadius: tokens.radius.md, overflow: 'hidden' },
  collageImg: { flex: 1, height: '100%', backgroundColor: tokens.colors.surfaceMuted },
  pickMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 8, paddingHorizontal: 2 },
  pickTag: { fontSize: 12, fontWeight: '700', color: tokens.colors.ink },
  pickFit: { fontSize: 11, fontWeight: '600', color: tokens.colors.goodFitText, marginLeft: 4 },
  secondaryLink: { alignItems: 'center', marginTop: 18 },
  secondaryLinkText: { fontSize: 13, fontWeight: '600', color: tokens.colors.inkMuted },
});
