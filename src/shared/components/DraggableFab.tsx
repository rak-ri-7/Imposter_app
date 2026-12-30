// A small round button that floats over the screen: tap it, or drag it out
// of the way. It settles against the nearest side and remembers its spot
// (per `memory` key) for the rest of the app session.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, StyleSheet, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const EDGE = 6;
const TAP_SLOP = 8;
const spots: Record<string, { side: "left" | "right"; y: number }> = {};

type Props = {
  memory: string;
  onPress: () => void;
  children: ReactNode;
  accessibilityLabel: string;
  side?: "left" | "right";
  yFraction?: number; // where it starts, down the screen
  size?: number;
  color?: string;
};

export default function DraggableFab({ memory, onPress, children, accessibilityLabel, side = "right", yFraction = 0.6, size = 48, color = "rgba(20,20,30,0.78)" }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const minY = insets.top + EDGE;
  const maxY = Math.max(minY, height - insets.bottom - size - EDGE);
  const clampY = (y: number) => Math.min(maxY, Math.max(minY, y));
  const sideX = (s: "left" | "right") => (s === "left" ? EDGE : width - size - EDGE);
  const spot = spots[memory] ?? { side, y: height * yFraction };
  const base = useRef({ x: sideX(spot.side), y: clampY(spot.y) });
  const pos = useRef(new Animated.ValueXY(base.current)).current;
  const [dragging, setDragging] = useState(false);
  const live = useRef({ onPress, width, clampY, sideX });
  live.current = { onPress, width, clampY, sideX };

  const settle = (x: number, y: number) => {
    const { width: w, clampY: cy, sideX: sx } = live.current;
    const s: "left" | "right" = x + size / 2 < w / 2 ? "left" : "right";
    const to = { x: sx(s), y: cy(y) };
    base.current = to;
    spots[memory] = { side: s, y: to.y };
    Animated.spring(pos, { toValue: to, friction: 7, tension: 60, useNativeDriver: false }).start();
  };
  useEffect(() => settle(base.current.x, base.current.y), [width, height]);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        pos.stopAnimation();
        setDragging(true);
      },
      onPanResponderMove: (_, g) => pos.setValue({ x: base.current.x + g.dx, y: base.current.y + g.dy }),
      onPanResponderRelease: (_, g) => {
        setDragging(false);
        if (Math.hypot(g.dx, g.dy) < TAP_SLOP) {
          pos.setValue(base.current);
          live.current.onPress();
          return;
        }
        settle(base.current.x + g.dx, base.current.y + g.dy);
      },
      onPanResponderTerminate: (_, g) => {
        setDragging(false);
        settle(base.current.x + g.dx, base.current.y + g.dy);
      },
    }),
  ).current;

  return (
    <Animated.View
      {...pan.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Drag to move it"
      onAccessibilityTap={onPress}
      style={[
        styles.fab,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
        dragging && styles.dragging,
        { transform: pos.getTranslateTransform() },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    left: 0,
    top: 0,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 998,
    elevation: 998,
  },
  dragging: { borderColor: "rgba(255,255,255,0.6)" },
});
