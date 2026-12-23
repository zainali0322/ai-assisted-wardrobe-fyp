// Small original animations: swinging hanger (refresh) and a busy designer (stylist thinking).
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, type ComponentProps } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/useTheme';

function useLoop(ms: number, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = (toValue: number) => Animated.timing(v, { toValue, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([Animated.delay(delay), step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [v, ms, delay]);
  return v;
}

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

function Float({ name, delay, x, y }: { name: ComponentProps<typeof MaterialCommunityIcons>['name']; delay: number; x: number; y: number }) {
  const { colors } = useTheme();
  const v = useLoop(500, delay);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['-15deg', '15deg'] });
  return (
    <Animated.View style={{ position: 'absolute', left: x, top: y, transform: [{ translateY }, { rotate }] }}>
      <MaterialCommunityIcons name={name} size={24} color={colors.accent} />
    </Animated.View>
  );
}

export function DesignerThinking() {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.stage}>
        <MaterialCommunityIcons name="tshirt-crew-outline" size={76} color={colors.text} style={{ marginTop: 18 }} />
        <Float name="content-cut" delay={0} x={8} y={52} />
        <Float name="tape-measure" delay={200} x={140} y={60} />
        <Float name="auto-fix" delay={400} x={130} y={6} />
        <Float name="hanger" delay={600} x={22} y={6} />
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>Your stylist is putting a look together…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  card: { borderWidth: 1, borderRadius: 20, padding: 12, marginBottom: 8 },
  stage: { width: 172, height: 104, alignItems: 'center' },
});
