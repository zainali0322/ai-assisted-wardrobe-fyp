// Ask tab ("Ask Your Wardrobe"): chat with the stylist + weather-based shopping advisor.

import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { askStylist, saveOutfit } from '@/api/client';
import type { ShoppingLink, StylistOutfit } from '@/api/types';
import { Chip } from '@/components/Chip';
import { OutfitCard, outfitToCardProps } from '@/components/OutfitCard';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { useGarments } from '@/state/GarmentsContext';
import { useSettings } from '@/state/SettingsContext';
import { IconSize, TouchTarget } from '@/theme/layout';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import type { Garment } from '@/types';

type Msg = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  outfits?: StylistOutfit[];
  items?: Garment[];
  shoppingLinks?: ShoppingLink[];
};

const SUGGESTIONS_MIXED = [
  'Shaadi ke liye kya pehnu?',
  'Shopping karni hai: is mausam mein wedding ke liye kya khareedun?',
  'Party ke liye shopping websites suggest karo',
  'Casual outfit for university',
];

const SUGGESTIONS_EN = [
  'What should I wear to a wedding?',
  'Suggest outfits for today’s weather in Lahore',
  'Shopping sites for a formal party',
  'Casual outfit for university',
];

function ChatGarmentStrip({
  items,
  onTryOn,
}: {
  items: Garment[];
  onTryOn: (selected: Garment[]) => void;
}) {
  const { colors } = useTheme();
  if (!items || items.length === 0) return null;
  return (
    <View style={styles.stripBlock}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {items.map((g) => (
          <View key={g.id} style={[styles.stripItem, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Image
              source={{ uri: g.imageUrl }}
              style={[styles.stripPhoto, { backgroundColor: colors.skeleton }]}
              contentFit="cover"
            />
            <Text numberOfLines={1} style={[Typography.caption, { color: colors.text, textAlign: 'center' }]}>
              {(g.colors?.[0] ? `${g.colors[0]} ` : '') + (g.category || 'item')}
            </Text>
            {typeof g.daysSinceWorn === 'number' ? (
              <Text style={[styles.stripMeta, { color: colors.textMuted }]}>
                {g.daysSinceWorn >= 9999 ? 'never worn' : `${g.daysSinceWorn}d ago`}
              </Text>
            ) : null}
          </View>
        ))}
      </ScrollView>
      <Pressable
        onPress={() => onTryOn(items.slice(0, 3))}
        style={[styles.tryOnBtn, { backgroundColor: colors.surface, borderColor: colors.accent }]}>
        <Ionicons name="sparkles-outline" size={14} color={colors.accent} />
        <Text style={[Typography.caption, { color: colors.accent, fontWeight: '700' }]}>Try this on me</Text>
      </Pressable>
    </View>
  );
}

function ShoppingCards({ links }: { links: ShoppingLink[] }) {
  const { colors } = useTheme();
  if (!links || links.length === 0) return null;
  return (
    <View style={styles.shopList}>
      {links.map((s, i) => (
        <Pressable
          key={`${s.store}-${s.item}-${i}`}
          onPress={() => Linking.openURL(s.url)}
          style={[styles.shopCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.shopTop}>
            <Text style={[Typography.heading, { color: colors.text, flex: 1 }]}>{s.item}</Text>
            <View style={[styles.storeBadge, { backgroundColor: colors.accent }]}>
              <Text style={[Typography.caption, { color: colors.onAccent }]}>{s.store}</Text>
            </View>
          </View>
          {s.reason ? <Text style={[Typography.caption, { color: colors.textMuted }]}>{s.reason}</Text> : null}
          <Text style={[Typography.caption, { color: colors.accent, marginTop: 2 }]}>
            Open on {s.store} →
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function AskScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { garments } = useGarments();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [honest, setHonest] = useState(false);
  const [langMode, setLangMode] = useState<'mixed' | 'en'>('mixed');
  const { city, setCity } = useSettings();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState('');
  const listRef = useRef<FlatList<Msg>>(null);
  const lastId = useRef(0);
  const newId = () => ++lastId.current;

  function openTryOn(selected: Garment[]) {
    const ids = selected.map((g) => g.id).filter(Boolean).slice(0, 3);
    const urls = selected.map((g) => g.imageUrl).filter(Boolean).slice(0, 3);
    router.push({
      pathname: '/try-on',
      params: {
        garmentId: ids[0] || '',
        garmentIds: JSON.stringify(ids),
        garmentUrls: JSON.stringify(urls),
      },
    } as Href);
  }

  function resolveOutfitGarments(o: StylistOutfit, fallbackItems?: Garment[]): Garment[] {
    const pool = fallbackItems && fallbackItems.length ? fallbackItems : garments;
    const byId = new Map(pool.map((g) => [g.id, g]));
    const matched: Garment[] = [];
    const itemIds = (o as any).itemIds || (o as any).item_ids || [];
    if (Array.isArray(itemIds)) {
      for (const id of itemIds) {
        const found = byId.get(id);
        if (found) matched.push(found);
      }
    }
    return matched.slice(0, 3);
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const history = messages.map((m) => ({ role: m.role, text: m.text }));
    const userMsg: Msg = { id: newId(), role: 'user', text: message };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);
    try {
      const res = await askStylist(message, history, city.trim(), honest, langMode);
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: 'assistant',
          text: res.reply,
          outfits: res.outfits,
          items: res.items,
          shoppingLinks: res.shoppingLinks,
        },
      ]);
    } catch (e) {
      const errText =
        e instanceof Error && e.message.startsWith('Too many')
          ? e.message
          : 'Could not reach the stylist. The server may be waking up, please try again.';
      setMessages((prev) => [...prev, { id: newId(), role: 'assistant', text: errText }]);
    } finally {
      setBusy(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }

  async function save(msgId: number, o: StylistOutfit) {
    const key = `${msgId}:${o.id}`;
    setSavingKey(key);
    try {
      await saveOutfit(o, o.title || o.label || 'Saved outfit');
      setSaved((prev) => ({ ...prev, [key]: true }));
    } finally {
      setSavingKey('');
    }
  }

  const suggestions = langMode === 'en' ? SUGGESTIONS_EN : SUGGESTIONS_MIXED;

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.header}>
          <Text style={[Typography.title, { color: colors.text }]}>Ask Your Wardrobe</Text>
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder="City (used for today's weather)"
            placeholderTextColor={colors.textMuted}
            style={[styles.city, Typography.caption, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
          <View style={styles.modeRow}>
            <Chip
              label={honest ? 'Honest Mode: ON' : 'Honest Mode: OFF'}
              selected={honest}
              onPress={() => setHonest((v) => !v)}
            />
            <Chip
              label={langMode === 'en' ? 'Lang: EN' : 'Lang: Roman Urdu'}
              selected={langMode === 'en'}
              onPress={() => setLangMode((m) => (m === 'mixed' ? 'en' : 'mixed'))}
            />
          </View>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[Typography.body, { color: colors.textMuted }]}>
                {langMode === 'en'
                  ? 'Build outfits from your wardrobe or ask for weather-aware shopping suggestions.'
                  : 'Apni wardrobe se outfit banwayein ya shopping ke liye weather & website recommendations poochein.'}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggestions}>
                {suggestions.map((s) => (
                  <Chip key={s} label={s} onPress={() => send(s)} />
                ))}
              </ScrollView>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.msg}>
              <View
                style={[
                  styles.bubble,
                  item.role === 'user'
                    ? { alignSelf: 'flex-end', backgroundColor: colors.accent }
                    : { alignSelf: 'flex-start', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
                ]}>
                <Text style={[Typography.body, { color: item.role === 'user' ? colors.onAccent : colors.text }]}>{item.text}</Text>
              </View>
              {item.role === 'assistant' && item.items?.length ? (
                <ChatGarmentStrip items={item.items} onTryOn={openTryOn} />
              ) : null}
              {item.role === 'assistant' && item.shoppingLinks?.length ? (
                <ShoppingCards links={item.shoppingLinks} />
              ) : null}
              {item.outfits?.map((o) => {
                const key = `${item.id}:${o.id}`;
                const matched = resolveOutfitGarments(o, item.items);
                return (
                  <View key={key} style={styles.outfitBlock}>
                    <OutfitCard
                      {...outfitToCardProps(o)}
                      actionLabel={saved[key] ? 'Saved' : 'Save outfit'}
                      actionBusy={savingKey === key}
                      onAction={saved[key] ? undefined : () => save(item.id, o)}
                    />
                    {matched.length ? (
                      <View style={styles.outfitActions}>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.miniThumbs}>
                          {matched.map((g) => (
                            <Image
                              key={g.id}
                              source={{ uri: g.imageUrl }}
                              style={[styles.miniThumb, { borderColor: colors.border, backgroundColor: colors.skeleton }]}
                              contentFit="cover"
                            />
                          ))}
                        </ScrollView>
                        <Pressable
                          onPress={() => openTryOn(matched)}
                          style={[styles.tryOnBtn, { backgroundColor: colors.surface, borderColor: colors.accent }]}>
                          <Ionicons name="sparkles-outline" size={14} color={colors.accent} />
                          <Text style={[Typography.caption, { color: colors.accent, fontWeight: '700' }]}>Try this on me</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        />

        {busy ? <Text style={[Typography.caption, styles.typing, { color: colors.textMuted }]}>Stylist is thinking...</Text> : null}

        <View style={[styles.composer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={
              langMode === 'en'
                ? 'e.g. Shopping for a wedding in this weather...'
                : 'e.g. Shopping for wedding in this weather...'
            }
            placeholderTextColor={colors.textMuted}
            onSubmitEditing={() => send(input)}
            returnKeyType="send"
            maxLength={500}
            style={[styles.input, Typography.body, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            onPress={() => send(input)}
            disabled={busy || !input.trim()}
            style={[styles.send, { backgroundColor: colors.accent, opacity: busy || !input.trim() ? 0.5 : 1 }]}>
            <Ionicons name="arrow-up" size={IconSize.md} color={colors.onAccent} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { padding: Spacing.lg, gap: Spacing.sm },
  city: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 40 },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexWrap: 'wrap' },
  list: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg, gap: Spacing.lg },
  empty: { gap: Spacing.md },
  suggestions: { gap: Spacing.sm },
  msg: { gap: Spacing.sm },
  bubble: { maxWidth: '88%', borderRadius: Radius.lg, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  stripBlock: { gap: Spacing.xs },
  strip: { gap: Spacing.sm, paddingVertical: 2 },
  stripItem: { width: 88, borderRadius: Radius.md, borderWidth: 1, padding: 6, alignItems: 'center', gap: 2 },
  stripPhoto: { width: 76, height: 92, borderRadius: Radius.sm },
  stripMeta: { fontSize: 10 },
  outfitBlock: { gap: Spacing.xs },
  outfitActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  miniThumbs: { gap: 6 },
  miniThumb: { width: 38, height: 46, borderRadius: Radius.sm, borderWidth: 1 },
  tryOnBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  shopList: { gap: Spacing.sm },
  shopCard: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.md, gap: 4 },
  shopTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  storeBadge: { borderRadius: Radius.pill, paddingHorizontal: Spacing.sm, paddingVertical: 2 },
  typing: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xs },
  composer: { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.md, borderTopWidth: 1 },
  input: { flex: 1, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.lg, minHeight: TouchTarget },
  send: { width: TouchTarget, height: TouchTarget, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});