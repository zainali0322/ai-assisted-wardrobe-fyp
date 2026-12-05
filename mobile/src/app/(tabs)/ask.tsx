// Ask tab ("Ask Your Wardrobe"): chat with the stylist. Answers use ONLY the user's own clothes.

import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { askStylist, saveOutfit } from '@/api/client';
import type { StylistOutfit } from '@/api/types';
import { Chip } from '@/components/Chip';
import { OutfitCard, outfitToCardProps } from '@/components/OutfitCard';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/hooks/useTheme';
import { useSettings } from '@/state/SettingsContext';
import { IconSize, TouchTarget } from '@/theme/layout';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

type Msg = { id: number; role: 'user' | 'assistant'; text: string; outfits?: StylistOutfit[] };

const SUGGESTIONS = ['Shaadi ke liye kya pehnu?', 'What should I wear to an interview?', 'Casual outfit for university', 'Party tonight'];

export default function AskScreen() {
  const { colors } = useTheme();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const { city, setCity } = useSettings();           // shared with the Outfits tab and remembered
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
      const text = e instanceof Error && e.message.startsWith('Too many') ? e.message : 'Could not reach the stylist. The server may be waking up, please try again.';
      setMessages((prev) => [...prev, { id: newId(), role: 'assistant', text }]);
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
        <View style={styles.header}>
          <Text style={[Typography.title, { color: colors.text }]}>Ask Your Wardrobe</Text>
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder="City (used for today's weather)"
            placeholderTextColor={colors.textMuted}
            style={[styles.city, Typography.caption, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[Typography.body, { color: colors.textMuted }]}>
                Tell me the event or mood and I will build outfits from the clothes you own.
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggestions}>
                {SUGGESTIONS.map((s) => (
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
              {item.outfits?.map((o) => {
                const key = `${item.id}:${o.id}`;
                return (
                  <OutfitCard
                    key={key}
                    {...outfitToCardProps(o)}
                    actionLabel={saved[key] ? 'Saved' : 'Save outfit'}
                    actionBusy={savingKey === key}
                    onAction={saved[key] ? undefined : () => save(item.id, o)}
                  />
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
            placeholder="e.g. Wedding on Saturday"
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
  list: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg, gap: Spacing.lg },
  empty: { gap: Spacing.md },
  suggestions: { gap: Spacing.sm },
  msg: { gap: Spacing.sm },
  bubble: { maxWidth: '88%', borderRadius: Radius.lg, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  typing: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xs },
  composer: { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.md, borderTopWidth: 1 },
  input: { flex: 1, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.lg, minHeight: TouchTarget },
  send: { width: TouchTarget, height: TouchTarget, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
