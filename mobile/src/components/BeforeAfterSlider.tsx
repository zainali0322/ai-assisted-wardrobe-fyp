import React, { useRef, useState } from "react";
import { Image, PanResponder, StyleSheet, Text, View } from "react-native";

type Props = {
  before: string;
  after: string;
  width?: number;
  height?: number;
};

export default function BeforeAfterSlider({ before, after, width = 320, height = 420 }: Props) {
  const [split, setSplit] = useState(width / 2);
  const startSplitRef = useRef(width / 2);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        startSplitRef.current = split;
      },
      onPanResponderMove: (_, g) => {
        const next = Math.max(0, Math.min(width, startSplitRef.current + g.dx));
        setSplit(next);
      },
    })
  ).current;

  return (
    <View style={{ width, height, overflow: "hidden", borderRadius: 14, backgroundColor: "#111" }}>
      <Image source={{ uri: before }} style={{ position: "absolute", width, height }} resizeMode="cover" />
      <View style={{ position: "absolute", width: split, height, overflow: "hidden" }}>
        <Image source={{ uri: after }} style={{ width, height }} resizeMode="cover" />
      </View>

      <View style={[styles.badge, { left: 10 }]}>
        <Text style={styles.badgeText}>After</Text>
      </View>
      <View style={[styles.badge, { right: 10 }]}>
        <Text style={styles.badgeText}>Before</Text>
      </View>

      <View {...pan.panHandlers} style={[styles.handleArea, { left: split - 18 }]}>
        <View style={styles.handleLine} />
        <View style={styles.handleKnob}>
          <Text style={styles.knobText}>↔</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  handleArea: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 36,
    alignItems: "center",
    justifyContent: "center",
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
    backgroundColor: "rgba(0,0,0,0.7)",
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
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
});