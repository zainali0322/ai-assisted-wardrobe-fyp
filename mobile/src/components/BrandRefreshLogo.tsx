import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

type Props = {
  refreshing: boolean;
  size?: number;
};

export default function BrandRefreshLogo({ refreshing, size = 64 }: Props) {
  const rotateX = useSharedValue(0);

  useEffect(() => {
    if (refreshing) {
      rotateX.value = 0;
      rotateX.value = withRepeat(
        withTiming(360, { duration: 1100, easing: Easing.linear }),
        -1,
        false,
      );
    } else {
      cancelAnimation(rotateX);
      rotateX.value = withTiming(0, { duration: 200 });
    }
  }, [refreshing, rotateX]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 700 }, { rotateX: `${rotateX.value}deg` }],
  }));

  if (!refreshing) return null;

  return (
    <View style={styles.overlay} pointerEvents="none">
      <Animated.View
        style={[
          styles.logoCircle,
          { width: size, height: size, borderRadius: size / 2 },
          animatedStyle,
        ]}>
        <Ionicons name="shirt-outline" size={size * 0.55} color="#fff" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    zIndex: 999,
    elevation: 10,
  },
  logoCircle: {
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
