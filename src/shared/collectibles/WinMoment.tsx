// 🏆 The winner's moment: when a game ends and the player in 1st place owns
// a win celebration and/or a podium pose, it plays on every phone for a few
// seconds, over whatever the game is showing. Tap to skip it.
//
// Mounted once in App.tsx (like the pause layer). Each phone plays it once
// per result, and not for a result saved more than a moment ago.
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { SvgXml } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase/config";
import { getServerNow } from "../firebase/time";
import { playSound } from "../sounds/soundManager";
import { haptics } from "../haptics";
import { display, displaySemi } from "../theme/fonts";
import PixelAvatar from "../avatars/PixelAvatar";
import type { Group } from "../types";
import { winMoment, type CelebrationId, type PoseId, type WinMoment } from "./moments";
import { ARM, BEAMS, BURST, COIN_ART, CROWN, DISCO_BALL, FLEX_ARM, LANTERN, SPOTLIGHT, TROPHY, TRUMPET } from "./momentArt";

export const MOMENT_MS = 5200;

const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const clampI = (t: Animated.Value, input: number[], output: number[] | string[]) =>
  t.interpolate({ inputRange: input, outputRange: output as number[], extrapolate: "clamp" });

// ── The pose: your avatar, doing its thing ──────────────────────────────
export const PoseAvatar = memo(function PoseAvatar({ avatar, playerId, pose, size, t }: { avatar?: string; playerId?: string; pose?: PoseId; size: number; t?: Animated.Value }) {
  // `t` drives the animation (0 → 1); without it, the pose's final frame.
  const still = useRef(new Animated.Value(1)).current;
  const v = t ?? still;
  const s = size;
  let move: object = {};
  let behind: React.ReactNode = null;
  let front: React.ReactNode = null;
  if (pose === "jump") {
    move = { transform: [{ translateY: clampI(v, [0, 0.12, 0.22, 0.3, 0.38, 0.46], [0, -s * 0.45, 0, -s * 0.22, 0, 0]) }] };
  } else if (pose === "spin") {
    move = { transform: [{ rotate: clampI(v, [0.05, 0.35, 0.42], ["0deg", "360deg", "350deg"]) }] };
    behind = (
      <Animated.View style={{ position: "absolute", top: -s * 0.9, left: -s * 0.3, opacity: clampI(v, [0, 0.08], [0, 1]) }}>
        <SvgXml xml={SPOTLIGHT} width={s * 1.6} height={s * 2.1} />
      </Animated.View>
    );
  } else if (pose === "crown") {
    front = (
      <Animated.View style={{ position: "absolute", top: -s * 0.36, left: s * 0.2, transform: [{ translateY: clampI(v, [0.05, 0.25, 0.3, 0.34], [-s * 3, 0, -s * 0.08, 0]) }] }}>
        <SvgXml xml={CROWN} width={s * 0.6} height={s * 0.3} />
      </Animated.View>
    );
  } else if (pose === "trophy") {
    front = (
      <>
        <Animated.View style={{ position: "absolute", top: -s * 0.55, left: s * 0.27, opacity: clampI(v, [0, 0.1], [0, 1]), transform: [{ translateY: clampI(v, [0, 0.22, 0.3], [s * 0.4, -s * 0.06, 0]) }] }}>
          <SvgXml xml={TROPHY} width={s * 0.46} height={s * 0.5} />
        </Animated.View>
        <View style={{ position: "absolute", left: -s * 0.14, top: -s * 0.16 }}>
          <SvgXml xml={ARM} width={s * 0.24} height={s * 0.4} />
        </View>
        <View style={{ position: "absolute", right: -s * 0.14, top: -s * 0.16, transform: [{ scaleX: -1 }] }}>
          <SvgXml xml={ARM} width={s * 0.24} height={s * 0.4} />
        </View>
      </>
    );
  } else if (pose === "flex") {
    const wig = clampI(v, [0.1, 0.18, 0.26, 0.34, 0.42], [0, -14, 6, -14, 0]);
    front = (
      <>
        <Animated.View style={{ position: "absolute", left: -s * 0.36, top: s * 0.28, transform: [{ rotate: wig.interpolate({ inputRange: [-14, 6], outputRange: ["-49deg", "-29deg"] }) }] }}>
          <SvgXml xml={FLEX_ARM} width={s * 0.44} height={s * 0.36} />
        </Animated.View>
        <Animated.View style={{ position: "absolute", right: -s * 0.36, top: s * 0.28, transform: [{ scaleX: -1 }, { rotate: wig.interpolate({ inputRange: [-14, 6], outputRange: ["-49deg", "-29deg"] }) }] }}>
          <SvgXml xml={FLEX_ARM} width={s * 0.44} height={s * 0.36} />
        </Animated.View>
      </>
    );
  }
  return (
    <View style={{ width: s, height: s }}>
      {behind}
      <Animated.View style={move}>
        <PixelAvatar avatar={avatar} playerId={playerId} size={s} />
      </Animated.View>
      {front}
    </View>
  );
});

// ── The celebrations ────────────────────────────────────────────────────
const Confetti = memo(function Confetti({ t, w, h, gold }: { t: Animated.Value; w: number; h: number; gold?: boolean }) {
  const bits = useMemo(() => {
    const r = rand(gold ? 3 : 7);
    const cols = gold ? ["#F5C542", "#FFE08A", "#FFD23F"] : ["#FF5CC8", "#5CE1FF", "#FFE45C", "#7EE2A8", "#FF8A3D", "#B98AFF"];
    return Array.from({ length: gold ? 34 : 70 }, (_, i) => ({
      x: r() * w,
      start: r() * 0.4,
      dur: 0.35 + r() * 0.25,
      drift: (r() - 0.5) * 80,
      spin: 360 + r() * 540,
      c: cols[i % cols.length],
      size: 6 + Math.floor(r() * 3) * 2,
      round: i % 3 === 0,
    }));
  }, [w, h, gold]);
  return (
    <>
      {bits.map((b, i) => (
        <Animated.View
          key={i}
          style={{
            position: "absolute",
            left: b.x,
            top: 0,
            width: gold ? 18 : b.size,
            height: gold ? 18 : b.round ? b.size : b.size * 0.45,
            borderRadius: b.round || gold ? 99 : 2,
            backgroundColor: gold ? "transparent" : b.c,
            transform: [
              { translateY: clampI(t, [b.start, b.start + b.dur], [-30, h + 30]) },
              { translateX: clampI(t, [b.start, b.start + b.dur], [0, b.drift]) },
              { rotate: clampI(t, [b.start, b.start + b.dur], ["0deg", `${b.spin}deg`]) },
            ],
          }}
        >
          {gold && <SvgXml xml={COIN_ART} width={18} height={18} />}
        </Animated.View>
      ))}
    </>
  );
});

const Fireworks = memo(function Fireworks({ t, w, h }: { t: Animated.Value; w: number; h: number }) {
  const bursts = useMemo(
    () => [
      { x: 0.28, y: 0.26, s: 0.06, c: "#FF5CC8", r: 0.62 },
      { x: 0.72, y: 0.22, s: 0.16, c: "#5CE1FF", r: 0.55 },
      { x: 0.5, y: 0.36, s: 0.26, c: "#FFE45C", r: 0.5 },
      { x: 0.22, y: 0.5, s: 0.38, c: "#7EE2A8", r: 0.45 },
      { x: 0.78, y: 0.48, s: 0.46, c: "#FF8A3D", r: 0.5 },
      { x: 0.5, y: 0.2, s: 0.56, c: "#B98AFF", r: 0.6 },
    ],
    [],
  );
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#060818", opacity: clampI(t, [0, 0.06], [0, 0.82]) }]} />
      {bursts.map((b, i) => {
        const size = w * b.r;
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              left: w * b.x - size / 2,
              top: h * b.y - size / 2,
              opacity: clampI(t, [b.s, b.s + 0.03, b.s + 0.25], [0, 1, 0]),
              transform: [{ scale: clampI(t, [b.s, b.s + 0.2], [0.2, 1.1]) }],
            }}
          >
            <SvgXml xml={BURST(b.c)} width={size} height={size} />
          </Animated.View>
        );
      })}
    </>
  );
});

const Disco = memo(function Disco({ t, w, h }: { t: Animated.Value; w: number; h: number }) {
  const tiles = useMemo(() => {
    const r = rand(9);
    const cols = ["#FF5CC8", "#5CE1FF", "#FFE45C", "#9B7BFF"];
    return Array.from({ length: 24 }, () => ({ c: cols[Math.floor(r() * 4)], p: r() }));
  }, []);
  const pulse = clampI(t, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], [0.4, 1, 0.4, 1, 0.4, 1, 0.4, 1]);
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#160B2E", opacity: clampI(t, [0, 0.06], [0, 0.85]) }]} />
      <Animated.View style={{ position: "absolute", left: 0, top: h * 0.08, opacity: pulse }}>
        <SvgXml xml={BEAMS} width={w} height={h * 0.85} preserveAspectRatio="none" />
      </Animated.View>
      <Animated.View style={{ position: "absolute", left: w / 2 - 40, top: 0, transform: [{ translateY: clampI(t, [0, 0.14, 0.18], [-120, h * 0.06, h * 0.05]) }] }}>
        <SvgXml xml={DISCO_BALL} width={80} height={90} />
      </Animated.View>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", flexWrap: "wrap" }}>
        {tiles.map((x, i) => (
          <Animated.View key={i} style={{ width: w / 8, height: 26, backgroundColor: x.c, opacity: x.p > 0.5 ? pulse : clampI(t, [0.1, 0.25, 0.4, 0.55, 0.7, 0.85], [1, 0.3, 1, 0.3, 1, 0.3]) }} />
        ))}
      </View>
    </>
  );
});

const Lanterns = memo(function Lanterns({ t, w, h }: { t: Animated.Value; w: number; h: number }) {
  const list = useMemo(() => {
    const r = rand(13);
    return Array.from({ length: 12 }, () => ({ x: r() * (w - 40), start: r() * 0.35, dur: 0.45 + r() * 0.3, s: 0.7 + r() * 0.6, sway: 10 + r() * 16 }));
  }, [w]);
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#1A1030", opacity: clampI(t, [0, 0.06], [0, 0.8]) }]} />
      {list.map((l, i) => (
        <Animated.View
          key={i}
          style={{
            position: "absolute",
            left: l.x,
            top: 0,
            transform: [
              { translateY: clampI(t, [l.start, l.start + l.dur], [h + 40, -90]) },
              { translateX: clampI(t, [l.start, l.start + l.dur * 0.33, l.start + l.dur * 0.66, l.start + l.dur], [0, l.sway, -l.sway, 0]) },
              { scale: l.s },
            ],
          }}
        >
          <SvgXml xml={LANTERN} width={40} height={64} />
        </Animated.View>
      ))}
    </>
  );
});

const Fanfare = memo(function Fanfare({ t, w, h }: { t: Animated.Value; w: number; h: number }) {
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#2A1A04", opacity: clampI(t, [0, 0.06], [0, 0.75]) }]} />
      <Confetti t={t} w={w} h={h} gold />
      {[false, true].map((flip) => (
        <Animated.View
          key={String(flip)}
          style={{
            position: "absolute",
            top: h * 0.12,
            [flip ? "right" : "left"]: 6,
            transform: [{ scaleX: flip ? 1 : -1 }, { rotate: "-22deg" }, { scale: clampI(t, [0, 0.1, 0.14, 0.2, 0.24], [0, 1.15, 1, 1.12, 1]) }],
          }}
        >
          <SvgXml xml={TRUMPET} width={120} height={75} />
        </Animated.View>
      ))}
    </>
  );
});

// Confetti over a dim backdrop, so the winner's name reads on any screen.
const ConfettiStorm = memo(function ConfettiStorm({ t, w, h }: { t: Animated.Value; w: number; h: number }) {
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#140F2A", opacity: clampI(t, [0, 0.06], [0, 0.7]) }]} />
      <Confetti t={t} w={w} h={h} />
    </>
  );
});

const SCENES: Record<CelebrationId, React.ComponentType<{ t: Animated.Value; w: number; h: number }>> = {
  confetti: ConfettiStorm,
  fanfare: Fanfare,
  fireworks: Fireworks,
  disco: Disco,
  lanterns: Lanterns,
};

// The whole moment, on this phone. `onDone` when it has played (or is skipped).
export function CelebrationOverlay({ moment, onDone, playerId }: { moment: Pick<WinMoment, "name" | "avatar" | "celebration" | "pose" | "winnerId">; onDone: () => void; playerId?: string }) {
  const { width: w, height: h } = useWindowDimensions();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    playSound("reveal-2");
    haptics.success();
    const a = Animated.timing(t, { toValue: 1, duration: MOMENT_MS, easing: Easing.linear, useNativeDriver: true });
    a.start(({ finished }) => finished && onDone());
    return () => a.stop();
  }, []);
  const Scene = moment.celebration ? SCENES[moment.celebration] : null;
  const mine = playerId && moment.winnerId === playerId;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.layer, { opacity: clampI(t, [0, 0.04, 0.9, 1], [0, 1, 1, 0]) }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onDone} accessibilityRole="button" accessibilityLabel="Skip the winner's celebration">
        {!Scene && <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(10,8,24,0.8)" }]} />}
        {Scene && <Scene t={t} w={w} h={h} />}
        <View style={styles.center} pointerEvents="none">
          <Animated.View style={{ transform: [{ scale: clampI(t, [0, 0.08, 0.12], [0.6, 1.08, 1]) }] }}>
            <PoseAvatar avatar={moment.avatar} playerId={moment.winnerId} pose={moment.pose} size={Math.min(150, w * 0.38)} t={t} />
          </Animated.View>
          <Text style={styles.name} numberOfLines={1}>{mine ? "You win!" : `${moment.name} wins!`}</Text>
          <Text style={styles.skip}>Tap to skip</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

// ── Watching for wins (App.tsx) ─────────────────────────────────────────
const SEEN_KEY = "winMomentsSeen";
const seen = new Set<string>();
let seenLoaded = false;
const loadSeen = async () => {
  if (seenLoaded) return;
  seenLoaded = true;
  try {
    (JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) ?? "[]") as string[]).forEach((k) => seen.add(k));
  } catch {
    // nothing saved yet
  }
};
const markSeen = (key: string) => {
  seen.add(key);
  AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-30))).catch(() => {});
};

export type MomentRoute = { name: string; params?: { groupId?: string; playerId?: string } } | undefined;
const GROUP_SCREENS = new Set(["ImposterFlow", "TimerFlow", "BombFlow", "QuizBoardFlow", "ClashFlow", "HoldemFlow", "CotFlow", "MtfFlow", "RrfFlow", "MlFlow", "GameMenu", "GroupLobby"]);

export default function WinMomentLayer({ route }: { route: MomentRoute }) {
  const groupId = route && GROUP_SCREENS.has(route.name) ? route.params?.groupId : undefined;
  const playerId = route?.params?.playerId;
  const [moment, setMoment] = useState<WinMoment | null>(null);
  useEffect(() => {
    if (!groupId) return;
    let off = false;
    const unsub = onSnapshot(
      doc(db, "groups", groupId),
      async (snap) => {
        const g = snap.data() as Group | undefined;
        if (!g?.lastResult || seen.has(g.lastResult.key)) return;
        await loadSeen();
        if (off || seen.has(g.lastResult.key)) return;
        const m = winMoment(g, g.lastResult, getServerNow());
        markSeen(g.lastResult.key); // looked at once; only ever played once
        if (m) setMoment(m);
      },
      () => {},
    );
    return () => {
      off = true;
      unsub();
    };
  }, [groupId]);
  if (!moment) return null;
  return <CelebrationOverlay key={moment.key} moment={moment} playerId={playerId} onDone={() => setMoment(null)} />;
}

const styles = StyleSheet.create({
  layer: { zIndex: 2000, elevation: 2000 },
  center: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 18 },
  name: { ...display, color: "#FFC94A", fontSize: 38, textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 8, paddingHorizontal: 20 },
  skip: { ...displaySemi, color: "rgba(255,255,255,0.6)", fontSize: 13 },
});
