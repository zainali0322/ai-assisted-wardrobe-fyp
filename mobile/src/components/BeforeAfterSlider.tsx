import React, { useRef, useState } from "react";
import { Image, LayoutChangeEvent, PanResponder, StyleSheet, Text, View } from "react-native";

type Props = {
  before: string;
  after: string;
  width?: number;
  height?: number;
};

export default function BeforeAfterSlider({
  before,
  after,
  width = 316,
  height = 390,
}: Props) {
  const [containerWidth, setContainerWidth] = useState(width);
  const [ratio, setRatio] = useState(0.5); // 0..1, how much of the "Before" image is shown
  const split = containerWidth * ratio;

  // Refs are only read inside event handlers (never during render).
  const widthRef = useRef(width);
  const ratioRef = useRef(0.5);
  const startRatioRef = useRef(0.5);

  const handleLayout = (e: LayoutChangeEvent) => {
    const measured = Math.round(e.nativeEvent.layout.width);
    if (measured > 0 && measured !== widthRef.current) {
      widthRef.current = measured;
      setContainerWidth(measured);
    }
  };

  // The lint rule cannot tell that these refs are only read later, inside the gesture handlers.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        startRatioRef.current = ratioRef.current;
      },
      onPanResponderMove: (_, g) => {
        const next = Math.max(0, Math.min(1, startRatioRef.current + g.dx / widthRef.current));
        ratioRef.current = next;
        setRatio(next);
      },
    })
  );

  const knobLeft = Math.max(0, Math.min(containerWidth - 36, split - 18));

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.stage,
        {
          width: "100%",
          maxWidth: width,
          height,
        },
      ]}
    >
      {/* Base: After (try-on result) */}
      <Image
        source={{ uri: after }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />

      {/* Clipped left overlay: Before (original portrait) */}
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: split,
          overflow: "hidden",
        }}
      >
        <Image
          source={{ uri: before }}
          style={{ width: containerWidth, height: "100%" }}
          resizeMode="cover"
        />
      </View>

      {/* Labels: Before left, After right */}
      <View style={[styles.badge, styles.badgeLeft]} pointerEvents="none">
        <Text style={styles.badgeText}>Before</Text>
      </View>
      <View style={[styles.badge, styles.badgeRight]} pointerEvents="none">
        <Text style={styles.badgeText}>After</Text>
      </View>

      {/* Drag handle */}
      <View {...pan.panHandlers} style={[styles.handleArea, { left: knobLeft }]}>
        <View style={styles.handleLine} />
        <View style={styles.handleKnob}>
          <Text style={styles.knobText}>↔</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    overflow: "hidden",
    borderRadius: 14,
    backgroundColor: "#141414",
    position: "relative",
  },
  handleArea: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 36,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 4,
  },
  handleLine: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: "#fff",
  },
  handleKnob: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(0,0,0,0.75)",
    borderWidth: 2,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  knobText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  badge: {
    position: "absolute",
    top: 10,
    backgroundColor: "rgba(0,0,0,0.62)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    zIndex: 3,
  },
  badgeLeft: {
    left: 10,
  },
  badgeRight: {
    right: 10,
  },
  badgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
});