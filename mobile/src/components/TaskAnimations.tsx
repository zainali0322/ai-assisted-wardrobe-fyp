import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Sparkles, ScanLine, Shirt, Wand2 } from 'lucide-react-native';
import { tokens } from '../../theme/tokens';

/**
 * Replaces "Stylist is thinking..." text with an orbital sparkle + pulse animation.
 */
export function StylistThinkingAnimation({ label = 'Crafting combos' }: { label?: string }) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1800,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 650, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.92, duration: 650, useNativeDriver: true }),
      ])
    );
    spinLoop.start();
    pulseLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
    };
  }, [spin, pulse]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={styles.animCard}>
      <View style={styles.orbitWrap}>
        <Animated.View style={[styles.orbitRing, { transform: [{ rotate }] }]}>
          <View style={styles.orbitDot} />
        </Animated.View>
        <Animated.View style={[styles.centerBadge, { transform: [{ scale: pulse }] }]}>
          <Sparkles size={20} color={tokens.colors.indigo} strokeWidth={2} />
        </Animated.View>
      </View>
      <Text style={styles.animLabel}>{label}</Text>
    </View>
  );
}

/**
 * Camera / upload / background-removal scanning beam animation.
 */
export function ScannerBeamAnimation({ label = 'Scanning garment' }: { label?: string }) {
  const beamY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beamY, { toValue: 44, duration: 950, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(beamY, { toValue: 0, duration: 950, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [beamY]);

  return (
    <View style={styles.animCard}>
      <View style={styles.scanBox}>
        <ScanLine size={22} color={tokens.colors.indigo} />
        <Animated.View style={[styles.scanBeam, { transform: [{ translateY: beamY }] }]} />
      </View>
      <Text style={styles.animLabel}>{label}</Text>
    </View>
  );
}

/**
 * Virtual try-on garment drape wave animation.
 */
export function TryOnWaveAnimation({ label = 'Fitting look' }: { label?: string }) {
  const wave = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wave, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(wave, { toValue: 0, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [wave]);

  const translateY = wave.interpolate({ inputRange: [0, 1], outputRange: [2, -5] });

  return (
    <View style={styles.animCard}>
      <Animated.View style={[styles.tryOnBadge, { transform: [{ translateY }] }]}>
        <Shirt size={22} color="#FFFFFF" />
      </Animated.View>
      <Text style={styles.animLabel}>{label}</Text>
    </View>
  );
}

/**
 * Compact dual-card shimmer/pulse for auto-combining 2 outfit picks.
 */
export function ComboPulseLoader() {
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 600, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 600, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={styles.comboRow}>
      {[0, 1].map((idx) => (
        <Animated.View key={idx} style={[styles.comboSkeleton, { opacity }]}>
          <Wand2 size={18} color={tokens.colors.indigo} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  animCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.colors.periwinkle,
    borderWidth: 1,
    borderColor: '#D6DCF7',
  },
  orbitWrap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitRing: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: tokens.colors.indigo,
  },
  orbitDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: tokens.colors.indigo,
    position: 'absolute',
    top: -3,
    left: 18,
  },
  centerBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  animLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: tokens.colors.ink,
  },
  scanBox: {
    width: 44,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  scanBeam: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: tokens.colors.indigo,
  },
  tryOnBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: tokens.colors.indigo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comboRow: {
    flexDirection: 'row',
    gap: 12,
  },
  comboSkeleton: {
    flex: 1,
    height: 168,
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.colors.periwinkle,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
