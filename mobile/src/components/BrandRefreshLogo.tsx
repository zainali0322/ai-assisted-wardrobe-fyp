// Pull-to-refresh indicator: alternating female/male Lottie line-art models.
// Put it inside a relatively positioned parent; it floats at the top centre and ignores touches.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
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

export function BrandRefreshLogo({
  refreshing,
  size = 64,
}: {
  refreshing: boolean;
  size?: number;
}) {
  const { colors, isDark } = useTheme();
  const [showFemale, setShowFemale] = useState(true);
  const animRef = useRef<LottieView>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const source = useMemo(() => {
    const base = showFemale ? femaleAnim : maleAnim;
    return isDark ? recolorLottie(base, colors.text) : base;
  }, [showFemale, isDark, colors.text]);

  useEffect(() => {
    if (refreshing) {
      setShowFemale(true);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
      animRef.current?.reset();
      animRef.current?.play();
    } else {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && mountedRef.current) {
          animRef.current?.reset();
        }
      });
    }
  }, [refreshing, opacity]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.overlay,
        { backgroundColor: colors.background, opacity },
      ]}
    >
      <LottieView
        ref={animRef}
        source={source}
        loop={false}
        autoPlay={false}
        style={{ width: size, height: size }}
        onAnimationFinish={(isCancelled) => {
          if (!isCancelled && refreshing && mountedRef.current) {
            setShowFemale((prev) => !prev);
            requestAnimationFrame(() => {
              if (mountedRef.current && refreshing) {
                animRef.current?.play();
              }
            });
          }
        }}
      />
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
