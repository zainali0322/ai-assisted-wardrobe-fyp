// Pull-to-refresh indicator: a white badge with a lime ring and a shirt that spins in 3D (around the X axis).
// Put it inside a relatively positioned parent; it floats at the top centre and ignores touches.
import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/hooks/useTheme';

const LIME = '#C8FF00';

export function BrandRefreshLogo({ refreshing, size = 58 }: { refreshing: boolean; size?: number }) {
  const { colors, isDark } = useTheme();
  const angle = useSharedValue(0);
  const appear = useSharedValue(0);

  useEffect(() => {
    if (refreshing) {
      angle.value = 0;
      angle.value = withRepeat(withTiming(360, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, false);
      appear.value = withTiming(1, { duration: 200 });
    } else {
      appear.value = withTiming(0, { duration: 200 });
      cancelAnimation(angle);
    }
  }, [refreshing, angle, appear]);

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ translateY: (1 - appear.value) * -30 }, { scale: 0.8 + 0.2 * appear.value }],
  }));

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 500 }, { rotateX: `${angle.value}deg` }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.overlay, wrapStyle]}>
      <Animated.View
        style={[
          styles.badge,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: isDark ? colors.surface : '#FFFFFF',
            borderColor: LIME,
          },
          spinStyle,
        ]}>
        <Ionicons name="shirt" size={size * 0.5} color={isDark ? LIME : '#141416'} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 6, left: 0, right: 0, alignItems: 'center', zIndex: 20, elevation: 20 },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
});
