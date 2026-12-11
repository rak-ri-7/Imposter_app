// src/shared/components/GamePauseLayer.tsx
// ⏸ The host's pause, over every game.
//
// While a game is on, the host sees a small ⏸ tab on the left edge of the
// screen. Tapping it pauses the game on every phone at once: each one shows
// this pause screen (which also blocks taps on the game underneath) and
// goes quiet. The host resumes from the same screen; everyone's timers then
// carry on from where they stopped (see shared/firebase/pause.ts).
//
// Shown on the group's game screens, and on the menu and lobby too, so a
// pause is never left on with nobody seeing it.
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase/config";
import { getServerNow } from "../firebase/time";
import { pauseGame, resumeGame } from "../firebase/pause";
import { setGamePaused } from "../audio/sounds";
import { display, displaySemi } from "../theme/fonts";
import type { Group } from "../types";

// Game screens that run on everyone's phones (not the pass-the-phone ones).
const GAME_SCREENS = new Set([
  "ImposterFlow",
  "TimerFlow",
  "BombFlow",
  "QuizBoardFlow",
  "ClashFlow",
  "HoldemFlow",
  "CotFlow",
  "MtfFlow",
  "RrfFlow",
]);
const GROUP_SCREENS = new Set([...GAME_SCREENS, "GameMenu", "GroupLobby"]);

type Seen = Pick<Group, "hostId" | "players" | "currentGame" | "pause"> & { hasGame: boolean };

export type PauseRoute = { name: string; params?: { groupId?: string; playerId?: string } } | undefined;

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function GamePauseLayer({ route }: { route: PauseRoute }) {
  const insets = useSafeAreaInsets();
  const groupId = route && GROUP_SCREENS.has(route.name) ? route.params?.groupId : undefined;
  const playerId = route?.params?.playerId;
  const onGame = !!route && GAME_SCREENS.has(route.name);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    setSeen(null);
    if (!groupId) return;
    return onSnapshot(
      doc(db, "groups", groupId),
      (snap) => {
        const d = snap.data() as Group | undefined;
        setSeen(
          d
            ? { hostId: d.hostId, players: d.players ?? [], currentGame: d.currentGame, pause: d.pause ?? null, hasGame: !!d.gameState }
            : null,
        );
      },
      () => setSeen(null),
    );
  }, [groupId]);

  const paused = !!seen?.pause?.on;

  // Quiet on this phone for as long as the pause lasts.
  useEffect(() => {
    setGamePaused(paused);
    if (!paused) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [paused]);
  useEffect(() => () => setGamePaused(false), []);

  if (!groupId || !playerId || !seen) return null;
  const isHost = seen.hostId === playerId;
  const nameOf = (id: string) => seen.players.find((p) => p.id === id)?.name ?? "The host";

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      console.error(e);
      Alert.alert("Couldn't do that", "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (paused && seen.pause) {
    const host = nameOf(seen.hostId);
    return (
      <View style={styles.overlay} pointerEvents="auto">
        <View style={[styles.card, { marginTop: insets.top }]}>
          <Text style={styles.icon}>⏸</Text>
          <Text style={styles.title}>Game paused</Text>
          <Text style={styles.sub}>
            {seen.pause.by === playerId ? "You paused the game." : `${nameOf(seen.pause.by)} paused the game.`}
          </Text>
          <Text style={styles.time}>{clock(getServerNow() - seen.pause.at)}</Text>
          {isHost ? (
            <Pressable
              style={({ pressed }) => [styles.resume, (pressed || busy) && styles.pressed]}
              onPress={() => run(() => resumeGame(groupId, playerId))}
              disabled={busy}
            >
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.resumeText}>▶  Resume</Text>}
            </Pressable>
          ) : (
            <Text style={styles.wait}>Waiting for {host} to resume. Timers are stopped for everyone.</Text>
          )}
        </View>
      </View>
    );
  }

  // The host's pause tab, only while a game is on screen.
  if (onGame && isHost && seen.currentGame && seen.hasGame) {
    return (
      <Pressable
        accessibilityLabel="Pause the game for everyone"
        hitSlop={8}
        style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
        onPress={() => run(() => pauseGame(groupId, playerId))}
      >
        <Text style={styles.tabText}>⏸</Text>
      </Pressable>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(10,10,20,0.88)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
    elevation: 1000,
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: "#1d1d2b",
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  icon: { fontSize: 44, marginBottom: 6 },
  title: { ...display, fontSize: 30, color: "#fff" },
  sub: { color: "rgba(255,255,255,0.75)", fontSize: 15, marginTop: 6, textAlign: "center" },
  time: { ...displaySemi, fontSize: 22, color: "#ffd166", marginTop: 14 },
  resume: {
    marginTop: 22,
    backgroundColor: "#2bb673",
    borderRadius: 16,
    paddingVertical: 15,
    alignSelf: "stretch",
    alignItems: "center",
  },
  resumeText: { ...display, color: "#fff", fontSize: 20 },
  wait: { color: "rgba(255,255,255,0.7)", fontSize: 14, marginTop: 20, textAlign: "center", lineHeight: 20 },
  pressed: { opacity: 0.7 },
  tab: {
    position: "absolute",
    left: 0,
    top: "42%",
    width: 34,
    height: 46,
    borderTopRightRadius: 14,
    borderBottomRightRadius: 14,
    backgroundColor: "rgba(20,20,30,0.72)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
    elevation: 999,
  },
  tabText: { color: "#fff", fontSize: 18 },
});
