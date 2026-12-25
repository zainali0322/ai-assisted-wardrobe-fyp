// Animations: swinging hanger (Closet refresh), Home orbital refresh, and AI Stylist thinking card.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@/components/Icon';
import { useTheme } from '@/hooks/useTheme';

function useLoop(ms: number, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = (toValue: number) =>
      Animated.timing(v, { toValue, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([Animated.delay(delay), step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [v, ms, delay]);
  return v;
}

function useSpin(ms: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [v, ms]);
  return v;
}

// Kept for Closet (wardrobe.tsx)
export function HangerRefresh({ refreshing }: { refreshing: boolean }) {
  const { colors } = useTheme();
  const v = useLoop(550);
  if (!refreshing) return null;
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['-18deg', '18deg'] });
  return (
    <View style={styles.center}>
      <Animated.View style={{ transform: [{ rotate }] }}>
        <MaterialCommunityIcons name="hanger" size={40} color={colors.accent} />
      </Animated.View>
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>Checking your closet…</Text>
    </View>
  );
}

// New pull-to-refresh animation used only on HomeScreen
export function HomeRefresh({ refreshing }: { refreshing: boolean }) {
  const { colors } = useTheme();
  const bar1 = useLoop(520, 0);
  const bar2 = useLoop(520, 140);
  const bar3 = useLoop(520, 280);
  if (!refreshing) return null;

  const scaleY = (v: Animated.Value) => v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1.15] });
  const opacity = (v: Animated.Value) => v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });

  return (
    <View style={[styles.homeBanner, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.waveRow}>
        {[bar1, bar2, bar3].map((v, i) => (
          <Animated.View
            key={i}
            style={[
              styles.waveBar,
              {
                backgroundColor: colors.accent,
                opacity: opacity(v),
                transform: [{ scaleY: scaleY(v) }],
              },
            ]}
          />
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
          Refreshing your daily look…
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 11.5 }}>
          Syncing weather & outfit picks
        </Text>
      </View>
      <Ionicons name="sparkles" size={18} color={colors.accent} />
    </View>
  );
}

// Camera body-measurement scanning animation
export function CameraMeasureAnimation() {
  const { colors } = useTheme();
  const beam = useLoop(900);
  const pulse = useLoop(700);

  const translateY = beam.interpolate({ inputRange: [0, 1], outputRange: [2, 34] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] });

  return (
    <View style={[styles.homeBanner, { backgroundColor: colors.background, borderColor: colors.accent }]}>
      <Animated.View
        style={[
          styles.scanFrame,
          { borderColor: colors.accent, backgroundColor: colors.surface, transform: [{ scale }] },
        ]}>
        <MaterialCommunityIcons name="human-male" size={24} color={colors.accent} />
        <Animated.View
          style={[
            styles.scanLaser,
            { backgroundColor: colors.accent, transform: [{ translateY }] },
          ]}
        />
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
          Scanning body proportions…
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 11.5 }}>
          Estimating height, shoulder & chest
        </Text>
      </View>
    </View>
  );
}

function Float({
  name,
  delay,
  x,
  y,
  size = 22,
}: {
  name: ComponentProps<typeof MaterialCommunityIcons>['name'];
  delay: number;
  x: number;
  y: number;
  size?: number;
}) {
  const { colors } = useTheme();
  const v = useLoop(650, delay);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -9] });
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '12deg'] });
  const opacity = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.65, 1, 0.75] });
  return (
    <Animated.View
      style={{ position: 'absolute', left: x, top: y, opacity, transform: [{ translateY }, { rotate }] }}>
      <MaterialCommunityIcons name={name} size={size} color={colors.accent} />
    </Animated.View>
  );
}

function TypingDot({ delay, color }: { delay: number; color: string }) {
  const v = useLoop(420, delay);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });
  return (
    <Animated.View
      style={[styles.dot, { backgroundColor: color, opacity, transform: [{ translateY }] }]}
    />
  );
}

const STYLIST_MESSAGES = [
  'Curating your outfit…',
  'Matching colours & weather…',
  'Checking wardrobe fit…',
];

export function DesignerThinking() {
  const { colors } = useTheme();
  const spin = useSpin(2200);
  const pulse = useLoop(700);
  const [msgIdx, setMsgIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setMsgIdx((i) => (i + 1) % STYLIST_MESSAGES.length), 1600);
    return () => clearInterval(id);
  }, []);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.07] });

  return (
    <View style={[styles.center, styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.stage}>
        <Animated.View
          style={[
            styles.stylistOrbit,
            { borderColor: colors.border, borderTopColor: colors.accent, transform: [{ rotate }] },
          ]}>
          <View style={[styles.orbitBead, { backgroundColor: colors.accent }]} />
        </Animated.View>

        <Animated.View
          style={[
            styles.stylistCenter,
            { backgroundColor: colors.surfaceMuted, transform: [{ scale }] },
          ]}>
          <MaterialCommunityIcons name="tshirt-crew-outline" size={34} color={colors.text} />
        </Animated.View>

        <Float name="auto-fix" delay={0} x={14} y={10} size={20} />
        <Float name="hanger" delay={180} x={156} y={12} size={20} />
        <Float name="shoe-sneaker" delay={360} x={12} y={70} size={20} />
        <Float name="sunglasses" delay={540} x={156} y={70} size={20} />
      </View>

      <View style={styles.captionRow}>
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
          {STYLIST_MESSAGES[msgIdx]}
        </Text>
        <View style={styles.dotsRow}>
          <TypingDot delay={0} color={colors.accent} />
          <TypingDot delay={140} color={colors.accent} />
          <TypingDot delay={280} color={colors.accent} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  card: { borderWidth: 1, borderRadius: 20, padding: 14, marginBottom: 8 },
  stage: { width: 192, height: 102, alignItems: 'center', justifyContent: 'center' },
  stylistOrbit: {
    position: 'absolute',
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 2,
    alignItems: 'center',
  },
  orbitBead: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: -5,
  },
  stylistCenter: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  homeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    width: 36,
    height: 28,
  },
  waveBar: {
    width: 5,
    height: 20,
    borderRadius: 3,
  },
  scanFrame: {
    width: 42,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  scanLaser: {
    position: 'absolute',
    top: 2,
    left: 4,
    right: 4,
    height: 2.5,
    borderRadius: 2,
  },
});
