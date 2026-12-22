// Pull-to-refresh indicator: the brand shirt badge spins in 3D around the X axis while data reloads.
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

export function BrandRefreshLogo({ refreshing, size = 52 }: { refreshing: boolean; size?: number }) {
  const { colors } = useTheme();
  const angle = useSharedValue(0);
  const appear = useSharedValue(0);

  useEffect(() => {
    if (refreshing) {
      angle.value = 0;
      angle.value = withRepeat(withTiming(360, { duration: 1000, easing: Easing.linear }), -1, false);
      appear.value = withTiming(1, { duration: 180 });
    } else {
      appear.value = withTiming(0, { duration: 180 });
      cancelAnimation(angle);
    }
  }, [refreshing, angle, appear]);

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ translateY: (1 - appear.value) * -24 }],
  }));

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 600 }, { rotateX: `${angle.value}deg` }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.overlay, wrapStyle]}>
      <Animated.View
        style={[
          styles.badge,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accent },
          spinStyle,
        ]}>
        <Ionicons name="shirt-outline" size={size * 0.55} color={colors.onAccent} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center', zIndex: 20, elevation: 20 },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
});
