// Swipe each row to build an outfit, or shuffle all three.
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/Button';
import { Ionicons } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { groupOf } from '@/lib/categories';
import { useGarments } from '@/state/GarmentsContext';
import { Typography } from '@/theme/typography';

const ROWS = [
  { key: 'tops', label: 'tops' },
  { key: 'bottoms', label: 'bottoms' },
  { key: 'shoes', label: 'footwear' },
];
const ITEM = 150;

export default function DressMe() {
  const { colors } = useTheme();
  const router = useRouter();
  const { garments } = useGarments();
  const { width } = useWindowDimensions();
  const refs = useRef<any[]>([]);
  const [pinned, setPinned] = useState<Record<string, boolean>>({});
  const side = Math.max(0, (Math.min(width, 600) - 32 - ITEM) / 2);
  const rows = ROWS.map((r) => ({
    ...r,
    items: garments.filter((g) => g.isAvailable && groupOf(g.category) === r.key),
  }));
  const shuffle = () =>
    rows.forEach((r, i) =>
      !pinned[r.key] && refs.current[i]?.scrollTo({ x: Math.floor(Math.random() * r.items.length) * ITEM, animated: true }),
    );

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable accessibilityLabel="Back" onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[Typography.title, { color: colors.text }]}>Dress me</Text>
      </View>
      <ScrollView contentContainerStyle={{ gap: 8 }}>
        {rows.map((r, i) =>
          r.items.length === 0 ? (
            <Text key={r.key} style={[Typography.body, { color: colors.textMuted, textAlign: 'center', paddingVertical: 48 }]}>
              Add {r.label} to your closet
            </Text>
          ) : (
            <View key={r.key}>
            <Pressable
              accessibilityLabel={`${pinned[r.key] ? 'Unpin' : 'Pin'} ${r.label}`}
              onPress={() => setPinned((p) => ({ ...p, [r.key]: !p[r.key] }))}
              style={{ alignSelf: 'flex-start', padding: 8, borderRadius: 20, backgroundColor: pinned[r.key] ? colors.lime : colors.surfaceMuted }}>
              <Ionicons name="lock-closed-outline" size={16} color={pinned[r.key] ? colors.onLime : colors.text} />
            </Pressable>
            <ScrollView
              scrollEnabled={!pinned[r.key]}
              ref={(el) => {
                refs.current[i] = el;
              }}
              horizontal
              snapToInterval={ITEM}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: side }}>
              {r.items.map((g) => (
                <Image key={g.id} source={{ uri: g.imageUrl }} contentFit="contain" style={{ width: ITEM, height: 165 }} />
              ))}
            </ScrollView>
            </View>
          ),
        )}
      </ScrollView>
      <Button title="Shuffle outfit" icon="refresh" variant="lime" onPress={shuffle} />
    </Screen>
  );
}
