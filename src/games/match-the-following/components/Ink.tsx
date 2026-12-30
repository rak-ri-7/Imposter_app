// src/games/match-the-following/components/Ink.tsx
// ✍️ The writing pad (InkPad) and how a written answer is shown (InkView).
// Both draw on a 2 : 1 card with faint notebook lines, in the blue exam pen.
// ⤢ The pad can go big while you write or draw (the card turned sideways to
// fill the phone); answers shown later stay small, with a 🔍 to zoom in.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Modal, PanResponder, Pressable, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";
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

// 🔍 A drawing as big as the phone allows: the 2 : 1 card turned sideways
// (rotated 90° clockwise), so it runs along the phone's long side. Hold the
// phone sideways (its top to the left) and it reads the right way up.
// `w` × `h` is the portrait box on screen (h = 2 × w); children are laid out
// in the turned box, h wide and w tall.
function Turned({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  return (
    <View style={{ width: w, height: h }} pointerEvents="box-none">
      <View
        style={{ position: "absolute", width: h, height: w, left: (w - h) / 2, top: (h - w) / 2, transform: [{ rotate: "90deg" }] }}
        pointerEvents="box-none"
      >
        {children}
      </View>
    </View>
  );
}

const STRIP = 56; // the turned toolbar beside a big card
const GAP = 12;
/** The short side of the biggest sideways card that fits, beside its toolbar. */
const useBigCard = () => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const w = Math.floor(Math.min(width - STRIP - GAP * 3, (height - insets.top - insets.bottom - GAP * 2) / 2));
  return { w, h: w * 2 };
};

// ✍️ Ink styles from the shop: each is one or more passes over every stroke
// (widest first). Only ever shown where everyone already knows whose
// writing it is: never on the anonymous matching board.
type Pass = { w: number; c: string; o?: number; dash?: string };
const INK_PASSES: Record<string, Pass[]> = {
  marker: [{ w: 17, c: "#1E1E24", o: 0.92 }],
  crayon: [{ w: 13, c: "#E4572E", o: 0.9 }, { w: 13, c: "#FFF7E8", o: 0.35, dash: "1 5" }],
  gold: [{ w: 14, c: "#7A4E08" }, { w: 8, c: "#F5C542" }, { w: 3, c: "#FFF0A8", o: 0.8 }],
  neon: [{ w: 28, c: "#00E5FF", o: 0.22 }, { w: 14, c: "#00D4F0", o: 0.75 }, { w: 5, c: "#007A99" }],
  rainbow: [{ w: 11, c: "url(#inkRainbow)" }],
};
// Typed answers at the reveal, in the same ink.
export const inkTextStyle = (style?: string) =>
  style === "gold" ? { color: "#B8860B" }
  : style === "neon" ? { color: "#00A8C0", textShadowColor: "#00E5FF", textShadowRadius: 8 }
  : style === "crayon" ? { color: "#E4572E" }
  : style === "marker" ? { color: "#1E1E24", fontWeight: "900" as const }
  : style === "rainbow" ? { color: "#C2185B" }
  : undefined;

const Strokes = ({ strokes, color = MF.ink, inkStyle, weight = 1 }: { strokes: Stroke[]; color?: string; inkStyle?: string; weight?: number }) => {
  const passes = (inkStyle && INK_PASSES[inkStyle]) || [{ w: PEN, c: color }];
  return (
    <>
      {inkStyle === "rainbow" && (
        <Defs>
          <LinearGradient id="inkRainbow" x1="0" y1="0" x2={INK_W} y2="0" gradientUnits="userSpaceOnUse">
            {["#E53935", "#FB8C00", "#FDD835", "#43A047", "#1E88E5", "#8E24AA"].map((c, i) => (
              <Stop key={c} offset={i / 5} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
      )}
      {passes.map((p, k) =>
        strokes.map((s, i) => (
          <Path key={`${k}-${i}`} d={strokePath(s)} stroke={p.c} strokeOpacity={p.o ?? 1} strokeWidth={p.w * weight} strokeDasharray={p.dash && weight !== 1 ? p.dash.split(" ").map((n) => +n * weight).join(" ") : p.dash} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        )),
      )}
    </>
  );
};

/** A written answer, scaled to the width it's given (height follows, 2 : 1).
 *  `zoomable`: a small 🔍 in the corner opens it phone-sized, to read it. */
export function InkView({ ink, color = MF.ink, lines = false, zoomable = false, inkStyle, weight }: { ink: string; color?: string; lines?: boolean; zoomable?: boolean; inkStyle?: string; /** Thicker strokes (the shop's small sample). */ weight?: number }) {
  const strokes = useMemo(() => decodeInk(ink), [ink]);
  const [zoom, setZoom] = useState(false);
  return (
    <View style={{ width: "100%", aspectRatio: INK_W / INK_H }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${INK_W} ${INK_H}`}>
        {lines && <Rules />}
        <Strokes strokes={strokes} color={color} inkStyle={inkStyle} weight={weight} />
      </Svg>
      {zoomable && (
        <Pressable style={styles.zoomBtn} onPress={() => setZoom(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Zoom in">
          <Text style={styles.zoomText}>🔍</Text>
        </Pressable>
      )}
      {zoom && <ZoomedInk strokes={strokes} color={color} inkStyle={inkStyle} onClose={() => setZoom(false)} />}
    </View>
  );
}

function ZoomedInk({ strokes, color, inkStyle, onClose }: { strokes: Stroke[]; color: string; inkStyle?: string; onClose: () => void }) {
  const { w, h } = useBigCard();
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.zoomBack} onPress={onClose} accessibilityLabel="Close">
        <View style={styles.bigRow} pointerEvents="none">
          <Turned w={STRIP} h={h}>
            <View style={styles.bigBar}>
              <Text style={styles.zoomHint}>Turn your phone sideways · tap anywhere to close</Text>
            </View>
          </Turned>
          <Turned w={w} h={h}>
            <View style={styles.bigCard}>
              <Svg width="100%" height="100%" viewBox={`0 0 ${INK_W} ${INK_H}`}>
                <Rules />
                <Strokes strokes={strokes} color={color} inkStyle={inkStyle} />
              </Svg>
            </View>
          </Turned>
        </View>
      </Pressable>
    </Modal>
  );
}

type PadProps = {
  /** Called with the encoded drawing ('' when empty) after every stroke. */
  onChange: (ink: string) => void;
  /** Tells the page to stop scrolling while a finger is drawing. */
  onDrawing?: (drawing: boolean) => void;
  /** The faint line on the empty pad. */
  hint?: string;
  /** The question or prompt, repeated on the big pad's toolbar. */
  title?: string;
  /** This player's ink style (shop), for their own pad. */
  inkStyle?: string;
};

/** The white card you write on with a finger. Undo, Clear and ⤢ Bigger
 *  underneath; Bigger opens the same card phone-sized, turned sideways. */
export function InkPad({ onChange, onDrawing, hint = "Write here with your finger", title, inkStyle }: PadProps) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [live, setLive] = useState<Stroke | null>(null);
  const [big, setBig] = useState(false);
  const bigCard = useBigCard();
  const size = useRef({ w: 1, h: 1 });     // the small pad on screen
  const bigSize = useRef({ w: 1, h: 1 });  // the big pad's portrait box on screen
  const turned = useRef(false);            // drawing on the big (sideways) pad
  const cur = useRef<Stroke | null>(null);
  const done = useRef<Stroke[]>([]);
  // Where the pad's top-left corner is on the screen, fixed when the finger
  // lands. Moves are worked out from pageX/pageY against it: on Android,
  // locationX/Y mid-stroke is sometimes measured from a different view and
  // drops to ~0, which drew a stray line from the top-left corner (most
  // often on straight vertical strokes).
  const origin = useRef({ x: 0, y: 0 });

  const toCard = (e: GestureResponderEvent): [number, number] => {
    const { pageX, pageY } = e.nativeEvent;
    const dx = pageX - origin.current.x;
    const dy = pageY - origin.current.y;
    let x: number, y: number;
    if (turned.current) {
      // The card is turned 90° clockwise: its x runs down the screen, its y
      // runs from the screen's right edge to the left.
      const { w, h } = bigSize.current;
      x = (dy / h) * INK_W;
      y = ((w - dx) / w) * INK_H;
    } else {
      x = (dx / size.current.w) * INK_W;
      y = (dy / size.current.h) * INK_H;
    }
    return [Math.max(0, Math.min(INK_W, x)), Math.max(0, Math.min(INK_H, y))];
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
          const { pageX, pageY, locationX, locationY } = e.nativeEvent;
          origin.current = { x: pageX - locationX, y: pageY - locationY };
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
  const openBig = (on: boolean) => {
    turned.current = on;
    setBig(on);
  };

  const shown = [...strokes, ...(live ? [live] : [])];
  const undo = () => commit(strokes.slice(0, -1));
  const clear = () => commit([]);
  const empty = !strokes.length;

  return (
    <View style={{ gap: 8 }}>
      <View
        style={styles.pad}
        onLayout={(e) => (size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        {...(big ? {} : pan.panHandlers)}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${INK_W} ${INK_H}`} pointerEvents="none">
          <Rules />
          <Strokes strokes={big ? strokes : shown} inkStyle={inkStyle} />
        </Svg>
        {empty && !live && (
          <Text style={styles.hint} pointerEvents="none">
            {hint}
          </Text>
        )}
      </View>
      <View style={styles.tools}>
        <TouchableOpacity style={[styles.tool, styles.toolGrow]} onPress={() => openBig(true)} accessibilityRole="button">
          <Text style={styles.toolText}>⤢ Bigger pad</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tool, empty && styles.dim]} disabled={empty} onPress={undo}>
          <Text style={styles.toolText}>↶ Undo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tool, empty && styles.dim]} disabled={empty} onPress={clear}>
          <Text style={styles.toolText}>Clear</Text>
        </TouchableOpacity>
      </View>

      {big && (
        // ⤢ The same card, phone-sized and sideways, while you write or draw
        <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => openBig(false)}>
          <View style={styles.bigBack}>
            <View style={styles.bigRow}>
              <Turned w={STRIP} h={bigCard.h}>
                <View style={styles.bigBar}>
                  <Text style={styles.bigTitle} numberOfLines={2}>
                    {title ?? "Turn your phone sideways"}
                  </Text>
                  <TouchableOpacity style={[styles.tool, empty && styles.dim]} disabled={empty} onPress={undo}>
                    <Text style={styles.toolText}>↶ Undo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.tool, empty && styles.dim]} disabled={empty} onPress={clear}>
                    <Text style={styles.toolText}>Clear</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.tool, styles.doneBtn]} onPress={() => openBig(false)} accessibilityRole="button">
                    <Text style={[styles.toolText, { color: "#FFFFFF" }]}>Done ✓</Text>
                  </TouchableOpacity>
                </View>
              </Turned>
              <View
                style={{ width: bigCard.w, height: bigCard.h }}
                onLayout={(e) => (bigSize.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
                {...pan.panHandlers}
              >
                <Turned w={bigCard.w} h={bigCard.h}>
                  <View style={styles.bigCard} pointerEvents="none">
                    <Svg width="100%" height="100%" viewBox={`0 0 ${INK_W} ${INK_H}`}>
                      <Rules />
                      <Strokes strokes={shown} inkStyle={inkStyle} />
                    </Svg>
                    {empty && !live && <Text style={[styles.hint, { fontSize: 18 }]}>{hint}</Text>}
                  </View>
                </Turned>
              </View>
            </View>
          </View>
        </Modal>
      )}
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
  toolGrow: { marginRight: "auto" },
  doneBtn: { backgroundColor: MF.ink, borderColor: MF.ink },
  bigBack: { flex: 1, backgroundColor: MF.paper, alignItems: "center", justifyContent: "center" },
  bigRow: { flexDirection: "row", alignItems: "center", gap: GAP },
  bigBar: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 },
  bigTitle: { flex: 1, color: MF.ink, fontSize: 15, fontWeight: "800" },
  bigCard: { flex: 1, backgroundColor: "#FFFFFF", borderRadius: 14, borderWidth: 2, borderColor: MF.ink, overflow: "hidden" },
  zoomBtn: { position: "absolute", top: 2, right: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(255,255,255,0.9)", borderWidth: 1, borderColor: MF.cardLine, alignItems: "center", justifyContent: "center" },
  zoomText: { fontSize: 14 },
  zoomBack: { flex: 1, backgroundColor: "rgba(20,20,30,0.85)", alignItems: "center", justifyContent: "center" },
  zoomHint: { flex: 1, color: "#FFFFFF", fontSize: 14, fontWeight: "700", textAlign: "center" },
  tool: { backgroundColor: MF.card, borderRadius: 10, borderWidth: 1.5, borderColor: MF.cardLine, paddingHorizontal: 16, minHeight: 40, justifyContent: "center" },
  toolText: { color: MF.ink, fontSize: 14, fontWeight: "800" },
  dim: { opacity: 0.4 },
});
