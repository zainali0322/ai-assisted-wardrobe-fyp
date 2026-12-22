import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getGarments } from '../api/client';
import type { Garment } from '../api/types';

export interface HomeScreenProps {
  userName?: string;
  gender?: string;
  weatherLabel?: string;
  onPressAdd?: () => void;
  onPressScan?: () => void;
}

const UNLOCK_THRESHOLD = 5;

const THEME = {
  bg: '#F5F7FB',
  card: '#FFFFFF',
  primary: '#3B49DF',
  primarySoft: '#EEF1FF',
  text: '#111827',
  muted: '#6B7280',
  border: '#E6EAF2',
  warningBg: '#FFF7ED',
  warningText: '#C2410C',
  successBg: '#ECFDF5',
  successText: '#047857',
};

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function buildDailyOutfitTip(items: Garment[]): string {
  if (items.length === 0) {
    return 'Add at least 5 items to unlock smart daily styling from your own closet.';
  }
  const neverWorn = items.filter((g: any) => (g.wear_count ?? g.wearCount ?? 0) === 0);
  if (neverWorn.length > 0) {
    const pick: any = neverWorn[0];
    const label = pick.name || pick.title || pick.category || 'an unworn piece';
    return `Rotate in "${label}" today — 0 wears so far lowers your cost-per-wear.`;
  }
  const categories = new Set(
    items.map((g: any) => String(g.category || '').toLowerCase()).filter(Boolean)
  );
  if (categories.size >= 2) {
    return 'Pair a neutral base from your closet with one contrast layer for a clean Lahore daytime look.';
  }
  return 'Keep proportions balanced and let your core pieces carry the outfit.';
}

export function HomeScreen({
  userName = 'Zain',
  weatherLabel = 'Lahore · 22°C',
  onPressAdd,
  onPressScan,
}: HomeScreenProps) {
  const router = useRouter();
  const [items, setItems] = useState<Garment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadWardrobe = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);

    try {
      const garments = await getGarments();
      setItems(Array.isArray(garments) ? garments : []);
    } catch (err: any) {
      setErrorMsg(err?.message ?? 'Could not load garments from backend.');
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWardrobe(false);
  }, [loadWardrobe]);

  const itemCount = items.length;
  const hasFiveOrMore = itemCount >= UNLOCK_THRESHOLD;
  const progressPct = Math.min(100, Math.round((itemCount / UNLOCK_THRESHOLD) * 100));

  const deadStockCount = useMemo(
    () => items.filter((g: any) => (g.wear_count ?? g.wearCount ?? 0) === 0).length,
    [items]
  );

  const avgCpw = useMemo(() => {
    const priced = items.filter((g: any) => typeof g.price === 'number' && g.price > 0);
    if (priced.length === 0) return null;
    const total = priced.reduce((sum: number, g: any) => {
      const wears = Math.max(1, g.wear_count ?? g.wearCount ?? 1);
      return sum + g.price / wears;
    }, 0);
    return Math.round(total / priced.length);
  }, [items]);

  const todaysPicks = useMemo(() => {
    if (items.length === 0) return [];
    return [...items]
      .sort((a: any, b: any) => {
        const aw = a.wear_count ?? a.wearCount ?? 0;
        const bw = b.wear_count ?? b.wearCount ?? 0;
        if (aw !== bw) return aw - bw;
        const at = a.last_worn_at ? new Date(a.last_worn_at).getTime() : 0;
        const bt = b.last_worn_at ? new Date(b.last_worn_at).getTime() : 0;
        return at - bt;
      })
      .slice(0, 4);
  }, [items]);

  const dailyTip = useMemo(() => buildDailyOutfitTip(items), [items]);

  const goScan = () => {
    if (onPressScan) return onPressScan();
    router.push('/try-on' as any);
  };

  const goAdd = () => {
    if (onPressAdd) return onPressAdd();
    router.push('/(tabs)/closet' as any);
  };

  const goCloset = () => router.push('/(tabs)/closet' as any);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadWardrobe(true)}
          tintColor={THEME.primary}
        />
      }
    >
      {/* Header Card (Greeting + Name on left, Weather pill on same top row + Daily Outfit Tip inside when >= 5) */}
      <View style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <View style={styles.greetingBlock}>
            <Text style={styles.greeting}>{getGreeting()},</Text>
            <View style={styles.nameRow}>
              <Text style={styles.greetingAccent}>{userName}</Text>
              <Ionicons name="sparkles" size={18} color={THEME.primary} />
            </View>
          </View>

          <View style={styles.weatherPill}>
            <Ionicons name="sunny-outline" size={13} color={THEME.primary} />
            <Text style={styles.weatherText} numberOfLines={1}>
              {weatherLabel}
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.countText}>{itemCount} items in closet</Text>
        </View>

        {hasFiveOrMore && (
          <View style={styles.inlineTipBox}>
            <View style={styles.tipHeader}>
              <Ionicons name="sparkles-outline" size={15} color={THEME.primary} />
              <Text style={styles.tipTitle}>Daily Outfit Tip</Text>
            </View>
            <Text style={styles.tipBody}>{dailyTip}</Text>
          </View>
        )}
      </View>

      {/* Only shown when < 5 items */}
      {!hasFiveOrMore && (
        <View style={styles.onboardingCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Build your closet</Text>
            <Text style={styles.progressLabel}>{progressPct}%</Text>
          </View>
          <Text style={styles.cardSubtitle}>
            Add {Math.max(0, UNLOCK_THRESHOLD - itemCount)} more to unlock daily styling
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>
          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.scanBtn} onPress={goScan} activeOpacity={0.85}>
              <Ionicons name="scan-outline" size={18} color={THEME.primary} />
              <Text style={styles.scanBtnText}>Scan</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.addBtn} onPress={goAdd} activeOpacity={0.85}>
              <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Wardrobe Health & Dead Stock */}
      <View style={styles.healthSection}>
        <Text style={styles.healthHeading}>Wardrobe Health & Dead Stock</Text>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={styles.statTop}>
              <Ionicons name="flame-outline" size={15} color={THEME.warningText} />
              <Text style={styles.statLabel} numberOfLines={1} ellipsizeMode="tail">
                Dead stock
              </Text>
            </View>
            <Text style={[styles.statValue, { color: THEME.warningText }]}>{deadStockCount}</Text>
            <Text style={styles.statHint} numberOfLines={1}>
              Unworn items
            </Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statTop}>
              <Ionicons name="pricetag-outline" size={15} color={THEME.primary} />
              <Text style={styles.statLabel} numberOfLines={1} ellipsizeMode="tail">
                Cost-per-wear
              </Text>
            </View>
            <Text style={styles.statValue}>{avgCpw !== null ? `Rs ${avgCpw}` : '—'}</Text>
            <Text style={styles.statHint} numberOfLines={1}>
              CPW tracking
            </Text>
          </View>
        </View>
      </View>

      {/* Today's Picks */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Today&apos;s Picks</Text>
        <TouchableOpacity onPress={goCloset}>
          <Text style={styles.seeAll}>See all →</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={THEME.primary} />
        </View>
      ) : errorMsg ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Couldn&apos;t load picks</Text>
          <Text style={styles.emptyText}>{errorMsg}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadWardrobe(false)}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : todaysPicks.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No clothes in your wardrobe yet</Text>
          <Text style={styles.emptyText}>
            Add items using the + button and Today&apos;s Picks will pull from your own closet.
          </Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {todaysPicks.map((raw: any) => {
            const uri = raw.image_url || raw.imageUrl || raw.photo_url || raw.uri;
            const wears = raw.wear_count ?? raw.wearCount ?? 0;
            return (
              <TouchableOpacity
                key={String(raw.id)}
                style={styles.pickCard}
                activeOpacity={0.88}
                onPress={() => router.push(`/garment/${raw.id}` as any)}
              >
                {uri ? (
                  <Image source={{ uri }} style={styles.pickImg} resizeMode="cover" />
                ) : (
                  <View style={[styles.pickImg, styles.pickPlaceholder]}>
                    <Ionicons name="shirt-outline" size={28} color={THEME.primary} />
                  </View>
                )}
                <Text style={styles.pickTitle} numberOfLines={1}>
                  {raw.name || raw.title || raw.category || 'Closet Piece'}
                </Text>
                <View style={styles.badgeRow}>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText} numberOfLines={1}>
                      {raw.category || 'Casual'}
                    </Text>
                  </View>
                  <View style={wears === 0 ? styles.badgeWarn : styles.badgeOk}>
                    <Text
                      style={wears === 0 ? styles.badgeWarnText : styles.badgeOkText}
                      numberOfLines={1}
                    >
                      {wears === 0 ? 'Unworn' : 'Good fit'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

export default HomeScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.bg },
  content: { paddingHorizontal: 16, paddingTop: 34, paddingBottom: 112, gap: 14 },

  headerCard: {
    backgroundColor: THEME.card,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 16,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  greetingBlock: { flex: 1, minWidth: 0 },
  greeting: { fontSize: 27, fontWeight: '700', color: THEME.text, letterSpacing: -0.4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  greetingAccent: { fontSize: 27, fontWeight: '800', color: THEME.primary, letterSpacing: -0.4 },
  weatherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 4,
    flexShrink: 0,
  },
  weatherText: { fontSize: 12, fontWeight: '600', color: THEME.primary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  countText: { fontSize: 13, color: THEME.muted, fontWeight: '600' },

  inlineTipBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    gap: 4,
  },
  tipHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tipTitle: { fontSize: 13, fontWeight: '700', color: THEME.primary },
  tipBody: { fontSize: 13.5, lineHeight: 20, color: THEME.text },

  onboardingCard: {
    backgroundColor: THEME.card,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: THEME.text },
  progressLabel: { fontSize: 13, fontWeight: '700', color: THEME.primary },
  cardSubtitle: { fontSize: 13, color: THEME.muted },
  progressTrack: {
    height: 8,
    backgroundColor: THEME.primarySoft,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: THEME.primary, borderRadius: 999 },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  scanBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: THEME.primarySoft,
    paddingVertical: 12,
    borderRadius: 14,
  },
  scanBtnText: { color: THEME.primary, fontWeight: '700', fontSize: 14 },
  addBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: THEME.primary,
    paddingVertical: 12,
    borderRadius: 14,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },

  healthSection: {
    backgroundColor: THEME.card,
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 10,
  },
  healthHeading: { fontSize: 13, fontWeight: '700', color: THEME.muted },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: THEME.bg,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statLabel: { flexShrink: 1, fontSize: 12, fontWeight: '700', color: THEME.text },
  statValue: { fontSize: 22, fontWeight: '800', color: THEME.text, marginTop: 6 },
  statHint: { fontSize: 11, color: THEME.muted, marginTop: 2 },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    marginTop: 2,
  },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: THEME.text },
  seeAll: { fontSize: 13, fontWeight: '700', color: THEME.primary },

  centerBox: { paddingVertical: 36, alignItems: 'center' },
  emptyCard: {
    backgroundColor: THEME.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: THEME.text },
  emptyText: { fontSize: 13, color: THEME.muted, textAlign: 'center' },
  retryBtn: {
    marginTop: 4,
    backgroundColor: THEME.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  pickCard: {
    width: '48.5%',
    backgroundColor: THEME.card,
    borderRadius: 18,
    padding: 10,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  pickImg: { width: '100%', height: 148, borderRadius: 14, marginBottom: 9 },
  pickPlaceholder: {
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickTitle: { fontSize: 13, fontWeight: '700', color: THEME.text, textTransform: 'capitalize' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  badge: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: { fontSize: 11, fontWeight: '600', color: THEME.primary, textTransform: 'capitalize' },
  badgeWarn: {
    backgroundColor: THEME.warningBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeWarnText: { fontSize: 11, fontWeight: '600', color: THEME.warningText },
  badgeOk: {
    backgroundColor: THEME.successBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeOkText: { fontSize: 11, fontWeight: '600', color: THEME.successText },
});
