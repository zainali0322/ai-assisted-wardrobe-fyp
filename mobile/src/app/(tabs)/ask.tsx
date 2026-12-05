// Ask tab ("AI Stylist"): editorial chat with your wardrobe. Answers use ONLY your own clothes.

import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { askStylist, saveOutfit } from '@/api/client';
import type { StylistOutfit } from '@/api/types';
import { OutfitCard, outfitToCardProps } from '@/components/OutfitCard';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { useSettings } from '@/state/SettingsContext';
import { TouchTarget } from '@/theme/layout';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type Msg = { id: number; role: 'user' | 'assistant'; text: string; outfits?: StylistOutfit[] };

const SUGGESTIONS = [
  { label: 'Shaadi ke liye kya pehnu?', icon: 'sparkles-outline' as const },
  { label: 'What should I wear to an interview?', icon: 'briefcase-outline' as const },
  { label: 'Casual outfit for university', icon: 'school-outline' as const },
  { label: 'Party tonight', icon: 'wine-outline' as const },
];

export default function AskScreen() {
  const { colors } = useTheme();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const { city, setCity } = useSettings();
  const [editingCity, setEditingCity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState('');
  const listRef = useRef<FlatList<Msg>>(null);
  const lastId = useRef(0);
  const newId = () => ++lastId.current;

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const history = messages.map((m) => ({ role: m.role, text: m.text }));
    const userMsg: Msg = { id: newId(), role: 'user', text: message };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);
    try {
      const res = await askStylist(message, history, city.trim());
      setMessages((prev) => [...prev, { id: newId(), role: 'assistant', text: res.reply, outfits: res.outfits }]);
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

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        {/* Editorial Stylist Header */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.kicker, { color: colors.textMuted }]}>YOUR CLOSET ONLY</Text>
              <Text style={[Typography.title, { color: colors.text }]}>AI Stylist</Text>
            </View>
            <Pressable
              onPress={() => setEditingCity((v) => !v)}
              style={[styles.cityPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="location-outline" size={14} color={colors.text} />
              <Text style={[Typography.caption, { color: colors.text, fontWeight: '600' }]} numberOfLines={1}>
                {city.trim() || 'Set city'}
              </Text>
            </Pressable>
          </View>

          {editingCity ? (
            <View style={[styles.cityInputWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="partly-sunny-outline" size={15} color={colors.textMuted} />
              <TextInput
                value={city}
                onChangeText={setCity}
                placeholder="City used for today's weather"
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={() => setEditingCity(false)}
                returnKeyType="done"
                style={[styles.cityInput, Typography.caption, { color: colors.text }]}
              />
              <Pressable onPress={() => setEditingCity(false)}>
                <Text style={[Typography.caption, { color: colors.text, fontWeight: '700' }]}>Done</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={[styles.introCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={[styles.stylistAvatar, { backgroundColor: colors.lime }]}>
                  <Ionicons name="sparkles" size={22} color={colors.onLime} />
                </View>
                <Text style={[Typography.heading, { color: colors.text }]}>
                  What are you dressing for?
                </Text>
                <Text style={[Typography.body, { color: colors.textMuted }]}>
                  Describe an event, mood, or weather — I will style complete looks using only clothes already in your closet.
                </Text>
              </View>

              <Text style={[Typography.kicker, { color: colors.textMuted, marginTop: Spacing.xs }]}>
                TRY ASKING
              </Text>
              <View style={styles.promptsGrid}>
                {SUGGESTIONS.map((s) => (
                  <Pressable
                    key={s.label}
                    onPress={() => send(s.label)}
                    style={({ pressed }) => [
                      styles.promptCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}>
                    <Ionicons name={s.icon} size={16} color={colors.text} />
                    <Text style={[Typography.label, { color: colors.text, flex: 1 }]}>{s.label}</Text>
                    <Ionicons name="arrow-up-outline" size={15} color={colors.textMuted} style={{ transform: [{ rotate: '45deg' }] }} />
                  </Pressable>
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.msg}>
              <View
                style={[
                  styles.bubble,
                  item.role === 'user'
                    ? { alignSelf: 'flex-end', backgroundColor: colors.accent }
                    : {
                        alignSelf: 'flex-start',
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        borderWidth: 1,
                      },
                ]}>
                {item.role === 'assistant' ? (
                  <View style={styles.botBadgeRow}>
                    <View style={[styles.botDot, { backgroundColor: colors.lime }]} />
                    <Text style={[Typography.kicker, { color: colors.textMuted, fontSize: 10 }]}>AI STYLIST</Text>
                  </View>
                ) : null}
                <Text style={[Typography.body, { color: item.role === 'user' ? colors.onAccent : colors.text }]}>
                  {item.text}
                </Text>
              </View>

              {item.outfits?.map((o) => {
                const key = `${item.id}:${o.id}`;
                return (
                  <OutfitCard
                    key={key}
                    {...outfitToCardProps(o)}
                    actionLabel={saved[key] ? 'Saved to Lookbook' : 'Save to Lookbook'}
                    actionVariant={saved[key] ? 'secondary' : 'primary'}
                    actionBusy={savingKey === key}
                    onAction={saved[key] ? undefined : () => save(item.id, o)}
                  />
                );
              })}
            </View>
          )}
        />

        {busy ? (
          <View style={styles.typingWrap}>
            <View style={[styles.typingPill, { backgroundColor: colors.limeSoft, borderColor: colors.border }]}>
              <Ionicons name="sparkles-outline" size={14} color={colors.text} />
              <Text style={[Typography.caption, { color: colors.text, fontWeight: '600' }]}>
                Styling from your closet...
              </Text>
            </View>
          </View>
        ) : null}

        <View style={[styles.composer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="e.g. Wedding on Saturday, smart casual..."
            placeholderTextColor={colors.textMuted}
            onSubmitEditing={() => send(input)}
            returnKeyType="send"
            maxLength={500}
            style={[
              styles.input,
              Typography.body,
              { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            onPress={() => send(input)}
            disabled={busy || !input.trim()}
            style={[
              styles.send,
              { backgroundColor: colors.accent, opacity: busy || !input.trim() ? 0.35 : 1 },
            ]}>
            <Ionicons name="arrow-up" size={20} color={colors.onAccent} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    gap: Spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
    maxWidth: 150,
  },
  cityInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    minHeight: 40,
  },
  cityInput: {
    flex: 1,
    paddingVertical: 4,
  },
  list: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  empty: {
    gap: Spacing.md,
  },
  introCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  stylistAvatar: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  promptsGrid: {
    gap: Spacing.sm,
  },
  promptCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
  },
  msg: {
    gap: Spacing.sm,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md + 2,
    paddingVertical: Spacing.md,
    gap: 4,
  },
  botBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  botDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.pill,
  },
  typingWrap: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xs,
    alignItems: 'flex-start',
  },
  typingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.lg,
    minHeight: TouchTarget,
  },
  send: {
    width: TouchTarget,
    height: TouchTarget,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
