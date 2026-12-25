// Pull-to-refresh indicator: alternating female/male Lottie line-art models.
// Put it inside a relatively positioned parent; it floats at the top centre and ignores touches.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import LottieView from 'lottie-react-native';

import femaleAnim from '../../assets/animations/model-female.json';
import maleAnim from '../../assets/animations/model-male.json';
import { useTheme } from '@/hooks/useTheme';

function parseHexToRgb01(color: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const hex = match[1];
  return [
    parseInt(hex.slice(0, 2), 16) / 255,
    parseInt(hex.slice(2, 4), 16) / 255,
    parseInt(hex.slice(4, 6), 16) / 255,
  ];
}

function recolorLottie(source: unknown, hexColor: string) {
  const rgb = parseHexToRgb01(hexColor);
  if (!rgb) return source;

  const clone = JSON.parse(JSON.stringify(source));
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const obj = node as Record<string, any>;
    if (
      (obj.ty === 'st' || obj.ty === 'fl') &&
      obj.c &&
      Array.isArray(obj.c.k) &&
      typeof obj.c.k[0] === 'number'
    ) {
      obj.c.k = [rgb[0], rgb[1], rgb[2], obj.c.k[3] ?? 1];
    }
    Object.values(obj).forEach(walk);
  };
  walk(clone);
  return clone;
}

const AnimatedLottie = Animated.createAnimatedComponent(LottieView);

const MODEL_MS = 1800; // time for one model
const MIN_VISIBLE_MS = MODEL_MS * 2; // both models are always seen once

export function BrandRefreshLogo({
  refreshing,
  size = 64,
}: {
  refreshing: boolean;
  size?: number;
}) {
  const { colors, isDark } = useTheme();
  const [visible, setVisible] = useState(false);
  const clock = useRef(new Animated.Value(0)).current; // 0-1 female, 1-2 male
  const opacity = useRef(new Animated.Value(0)).current;
  const startedAt = useRef(0);

  const female = useMemo(
    () => (isDark ? recolorLottie(femaleAnim, colors.text) : femaleAnim),
    [isDark, colors.text],
  );
  const male = useMemo(
    () => (isDark ? recolorLottie(maleAnim, colors.text) : maleAnim),
    [isDark, colors.text],
  );

  // show at once, hide only after the minimum time
  useEffect(() => {
    if (refreshing) {
      startedAt.current = Date.now();
      setVisible(true);
      return;
    }
    const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAt.current));
    const timer = setTimeout(() => setVisible(false), wait);
    return () => clearTimeout(timer);
  }, [refreshing]);

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
    if (!visible) return;

    clock.setValue(0);
    const loop = Animated.loop(
      Animated.timing(clock, {
        toValue: 2,
        duration: MODEL_MS * 2,
        easing: Easing.linear,
        useNativeDriver: false,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, clock, opacity]);

  const models = [
    {
      key: 'female',
      source: female,
      progress: clock.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 1] }),
      opacity: clock.interpolate({
        inputRange: [0, 0.1, 0.9, 1, 2],
        outputRange: [0, 1, 1, 0, 0],
      }),
    },
    {
      key: 'male',
      source: male,
      progress: clock.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, 1] }),
      opacity: clock.interpolate({
        inputRange: [0, 1, 1.1, 1.9, 2],
        outputRange: [0, 0, 1, 1, 0],
      }),
    },
  ];

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.overlay, { backgroundColor: colors.background, opacity }]}
    >
      <View style={{ width: size, height: size }}>
        {models.map((m) => (
          <Animated.View key={m.key} style={[StyleSheet.absoluteFill, { opacity: m.opacity }]}>
            <AnimatedLottie
              source={m.source as any}
              progress={m.progress}
              style={{ width: size, height: size }}
            />
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 6,
    left: 0,
    right: 0,
    paddingVertical: 6,
    alignItems: 'center',
    zIndex: 20,
    elevation: 20,
  },
});

export function ModelSilhouette({
  gender = 'all',
  size = 88,
  variant = 'stage',
}: {
  gender?: 'male' | 'female' | 'modest' | 'all';
  size?: number;
  variant?: 'stage' | 'processing';
}) {
  const { isDark } = useTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  const swap = useRef(new Animated.Value(0)).current;

  // High-contrast editorial pairing: deep midnight stage in light mode, warm ivory stage in dark mode.
  const stageBg = isDark ? '#F3F2EC' : '#161A2E';
  const strokeHex = isDark ? '#14151A' : '#F8F7F4';
  const ringBorder = isDark ? 'rgba(139, 149, 255, 0.55)' : 'rgba(59, 73, 223, 0.35)';
  const haloBg = isDark ? 'rgba(139, 149, 255, 0.16)' : 'rgba(59, 73, 223, 0.10)';

  const female = useMemo(() => recolorLottie(femaleAnim, strokeHex), [strokeHex]);
  const male = useMemo(() => recolorLottie(maleAnim, strokeHex), [strokeHex]);

  useEffect(() => {
    if (variant !== 'processing') {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 950, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 950, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [variant, pulse]);

  useEffect(() => {
    if (gender !== 'all') {
      swap.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1800),
        Animated.timing(swap, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.delay(1800),
        Animated.timing(swap, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [gender, swap]);

  const outerSize = size + 16;
  const speed = variant === 'processing' ? 1.15 : 0.85;
  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] });
  const femaleOpacity = swap.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const maleOpacity = swap;

  return (
    <View style={[silhouetteStyles.wrap, { width: outerSize, height: outerSize }]}>
      <Animated.View
        style={[
          silhouetteStyles.halo,
          {
            width: outerSize,
            height: outerSize,
            borderRadius: outerSize / 2,
            backgroundColor: haloBg,
            borderColor: ringBorder,
            transform: [{ scale: ringScale }],
          },
        ]}
      />
      <View
        style={[
          silhouetteStyles.stage,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: stageBg,
          },
        ]}
      >
        {gender === 'male' ? (
          <LottieView source={male as any} autoPlay loop speed={speed} style={{ width: size * 0.82, height: size * 0.82 }} />
        ) : gender === 'female' || gender === 'modest' ? (
          <LottieView source={female as any} autoPlay loop speed={speed} style={{ width: size * 0.82, height: size * 0.82 }} />
        ) : (
          <View style={{ width: size * 0.82, height: size * 0.82 }}>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: femaleOpacity, alignItems: 'center', justifyContent: 'center' }]}>
              <LottieView source={female as any} autoPlay loop speed={speed} style={{ width: size * 0.82, height: size * 0.82 }} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: maleOpacity, alignItems: 'center', justifyContent: 'center' }]}>
              <LottieView source={male as any} autoPlay loop speed={speed} style={{ width: size * 0.82, height: size * 0.82 }} />
            </Animated.View>
          </View>
        )}
      </View>
    </View>
  );
}

const silhouetteStyles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
});
