// src/games/match-the-following/components/Ink.tsx
// ✍️ The writing pad (InkPad) and how a written answer is shown (InkView).
// Both draw on a 2 : 1 card with faint notebook lines, in the blue exam pen.
import { useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, Text, TouchableOpacity, View, type GestureResponderEvent } from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import { decodeInk, encodeInk, INK_H, INK_W, strokePath, type Stroke } from "../logic/ink";
import { MF } from "../theme";

const PEN = 9; // stroke width on the 900-wide card
const Rules = () => (
  <>
    {[150, 300].map((y) => (
      <Line key={y} x1={0} y1={y} x2={INK_W} y2={y} stroke={MF.rule} strokeWidth={3} />
    ))}
  </>
);

/** A written answer, scaled to the width it's given (height follows, 2 : 1). */
export function InkView({ ink, color = MF.ink, lines = false }: { ink: string; color?: string; lines?: boolean }) {
  const strokes = useMemo(() => decodeInk(ink), [ink]);
  return (
    <View style={{ width: "100%", aspectRatio: INK_W / INK_H }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${INK_W} ${INK_H}`}>
        {lines && <Rules />}
        {strokes.map((s, i) => (
          <Path key={i} d={strokePath(s)} stroke={color} strokeWidth={PEN} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
      </Svg>
    </View>
  );
}

type PadProps = {
  /** Called with the encoded drawing ('' when empty) after every stroke. */
  onChange: (ink: string) => void;
  /** Tells the page to stop scrolling while a finger is drawing. */
  onDrawing?: (drawing: boolean) => void;
};

/** The white card you write on with a finger. Undo and Clear underneath. */
export function InkPad({ onChange, onDrawing }: PadProps) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [live, setLive] = useState<Stroke | null>(null);
  const size = useRef({ w: 1, h: 1 });
  const cur = useRef<Stroke | null>(null);
  const done = useRef<Stroke[]>([]);

  const toCard = (e: GestureResponderEvent): [number, number] => {
    const { locationX, locationY } = e.nativeEvent;
    return [
      Math.max(0, Math.min(INK_W, (locationX / size.current.w) * INK_W)),
      Math.max(0, Math.min(INK_H, (locationY / size.current.h) * INK_H)),
    ];
  };
  const commit = (next: Stroke[]) => {
    done.current = next;
    setStrokes(next);
    onChange(encodeInk(next));
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (e) => {
          onDrawing?.(true);
          cur.current = [toCard(e)];
          setLive([...cur.current]);
        },
        onPanResponderMove: (e) => {
          const s = cur.current;
          if (!s) return;
          const p = toCard(e), [lx, ly] = s[s.length - 1];
          if (Math.hypot(p[0] - lx, p[1] - ly) < 5) return; // skip tiny jitters: keeps answers small
          s.push(p);
          setLive([...s]);
        },
        onPanResponderRelease: () => end(),
        onPanResponderTerminate: () => end(),
      }),
    [],
  );
  const end = () => {
    onDrawing?.(false);
    const s = cur.current;
    cur.current = null;
    setLive(null);
    if (s && s.length) commit([...done.current, s]);
  };

  return (
    <View style={{ gap: 8 }}>
      <View
        style={styles.pad}
        onLayout={(e) => (size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        {...pan.panHandlers}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${INK_W} ${INK_H}`} pointerEvents="none">
          <Rules />
          {[...strokes, ...(live ? [live] : [])].map((s, i) => (
            <Path key={i} d={strokePath(s)} stroke={MF.ink} strokeWidth={PEN} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
        </Svg>
        {strokes.length === 0 && !live && (
          <Text style={styles.hint} pointerEvents="none">
            Write here with your finger
          </Text>
        )}
      </View>
      <View style={styles.tools}>
        <TouchableOpacity style={[styles.tool, !strokes.length && styles.dim]} disabled={!strokes.length} onPress={() => commit(strokes.slice(0, -1))}>
          <Text style={styles.toolText}>↶ Undo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tool, !strokes.length && styles.dim]} disabled={!strokes.length} onPress={() => commit([])}>
          <Text style={styles.toolText}>Clear</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: {
    width: "100%",
    aspectRatio: INK_W / INK_H,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: MF.ink,
    overflow: "hidden",
  },
  hint: { position: "absolute", alignSelf: "center", top: "40%", color: MF.faint, fontSize: 15, fontWeight: "700" },
  tools: { flexDirection: "row", gap: 8, justifyContent: "flex-end" },
  tool: { backgroundColor: MF.card, borderRadius: 10, borderWidth: 1.5, borderColor: MF.cardLine, paddingHorizontal: 16, minHeight: 40, justifyContent: "center" },
  toolText: { color: MF.ink, fontSize: 14, fontWeight: "800" },
  dim: { opacity: 0.4 },
});
