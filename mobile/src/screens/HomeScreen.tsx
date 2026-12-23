// Home: follows the app theme. Closet data comes from GarmentsContext.
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@/components/Icon';
import { useTheme } from '@/hooks/useTheme';
import { useGarments } from '@/state/GarmentsContext';

export interface HomeScreenProps {
  userName?: string;
  gender?: string;
  weatherLabel?: string;
  items?: unknown[];
  isStylistThinking?: boolean;
  onScanAndAdd?: () => void;
  onOpenSeeAll?: () => void;
  onSelectCombo?: () => void;
}

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });
const TIPS = [
  'Sunday reset: put clean clothes back and plan Monday tonight.',
  'Start the week sharp: a plain shirt with dark trousers.',
  'Try one piece you have not worn yet.',
  'Midweek: keep it simple with neutral colours.',
  'Pair a bold top with a calm bottom.',
  'Friday: a kurta or your smartest casual works well.',
  'Weekend: comfort first, sneakers welcome.',
];
const UNLOCK = 5;

export default function HomeScreen({ userName = 'Zain', weatherLabel = 'Lahore', onOpenSeeAll }: HomeScreenProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const { garments, refresh } = useGarments();
  const [refreshing, setRefreshing] = useState(false);

  const count = garments.length;
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const temp = Number(/(-?\d+)°/.exec(weatherLabel)?.[1] ?? 22);
  const layer = temp <= 18 ? ' It is cool, so add a layer.' : temp >= 30 ? ' It is hot, so pick light fabric.' : '';
  const unworn = garments.filter((g) => !g.last_worn_at);
  const picks = (unworn.length ? unworn : garments).slice(0, 6);

  const card = [s.card, { backgroundColor: colors.surface, borderColor: colors.border }];
  const text = { color: colors.text };
  const muted = { color: colors.textMuted, fontSize: 13 };
  const open = (id: string) => router.push({ pathname: '/garment/[id]', params: { id } } as Href);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={s.page}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} tintColor={colors.accent} />}>
      <View style={s.row}>
        <Text style={[s.hello, text, { flex: 1 }]}>
          {greeting},{'\n'}
          <Text style={{ color: colors.accent }}>{userName} ✨</Text>
        </Text>
        <Pressable accessibilityLabel="Profile" hitSlop={10} onPress={() => router.push('/profile' as Href)}>
          <Ionicons name="person-outline" size={22} color={colors.text} />
        </Pressable>
      </View>
      <View style={[s.chip, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name="sunny-outline" size={16} color={colors.accent} />
        <Text style={[text, { fontSize: 13 }]}>{weatherLabel}</Text>
      </View>

      {count < UNLOCK ? (
        <View style={card}>
          <Text style={[s.title, text]}>Build your closet</Text>
          <Text style={muted}>Snap a photo — AI tags & styles it</Text>
          <Text style={[muted, { fontWeight: '700' }]}>
            {count} / {UNLOCK} items
          </Text>
          <View style={[s.track, { backgroundColor: colors.surfaceMuted }]}>
            <View style={{ height: 8, width: `${(count / UNLOCK) * 100}%`, backgroundColor: colors.accent }} />
          </View>
          <Pressable style={[s.cta, { backgroundColor: colors.accent }]} onPress={() => router.push('/add' as Href)}>
            <Text style={{ color: colors.onAccent, fontWeight: '700' }}>Scan & Add</Text>
          </Pressable>
        </View>
      ) : (
        <View style={card}>
          <Text style={[s.title, text]}>{now.toLocaleDateString('en-US', { weekday: 'long' })} tip</Text>
          <Text style={[text, { lineHeight: 21 }]}>
            {TIPS[now.getDay()]}
            {layer}
          </Text>
        </View>
      )}

      <View style={card}>
        <Text style={[muted, { fontWeight: '700' }]}>Wardrobe health</Text>
        <Pressable style={s.row} onPress={() => router.push('/wardrobe' as Href)}>
          <Ionicons name="flame-outline" size={22} color={colors.warning} />
          <Text style={[text, { flex: 1 }]}>Not worn yet</Text>
          <Text style={[s.title, { color: colors.warning }]}>{unworn.length}</Text>
        </Pressable>
      </View>

      <View style={s.row}>
        <Text style={[s.title, text, { flex: 1 }]}>{"Today's Picks"}</Text>
        <Pressable hitSlop={10} onPress={() => (onOpenSeeAll ? onOpenSeeAll() : router.push('/wardrobe' as Href))}>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>See all →</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {picks.map((g) => (
          <Pressable key={g.id} onPress={() => open(g.id)} style={[...card, { width: 150, padding: 8 }]}>
            <Image source={{ uri: g.imageUrl }} style={s.pick} contentFit="cover" contentPosition="top" transition={200} />
            <Text style={[text, { textTransform: 'capitalize', fontWeight: '600' }]}>{g.category}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 18, paddingTop: 52, gap: 16, paddingBottom: 32 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { fontFamily: serif, fontSize: 30, fontWeight: '700' },
  title: { fontFamily: serif, fontSize: 19, fontWeight: '700' },
  chip: { flexDirection: 'row', alignSelf: 'flex-start', gap: 6, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  cta: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pick: { height: 160, borderRadius: 14 },
});
