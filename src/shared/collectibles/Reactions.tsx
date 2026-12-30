// 💬 Reactions during games: a floating button (drag it anywhere) opens your
// stickers; tap one and it pops up on every phone in the group with your
// name. One every few seconds per player, so nobody can spam.
//
// Mounted once in App.tsx, shown on the group's game screens.
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase/config";
import { getServerNow } from "../firebase/time";
import { haptics } from "../haptics";
import DraggableFab from "../components/DraggableFab";
import type { Group } from "../types";
import { StickerView } from "./Sticker";
import { stickerById, type Sticker } from "./stickers";
import { listenWallet } from "./store";
import { stickersOf, type Wallet } from "./wallet";
import { COOLDOWN_MS, FRESH_MS, listenReactions, sendReaction } from "./reactionsStore";

const GAME_SCREENS = new Set(["ImposterFlow", "TimerFlow", "BombFlow", "QuizBoardFlow", "ClashFlow", "HoldemFlow", "CotFlow", "MtfFlow", "RrfFlow", "MlFlow"]);
export type ReactionRoute = { name: string; params?: { groupId?: string; playerId?: string } } | undefined;

type Pop = { key: string; sticker: Sticker; name: string; x: number; y: number; tilt: number };

function PopUp({ pop, onDone }: { pop: Pop; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => onDone());
  }, []);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: pop.x,
        top: pop.y,
        alignItems: "center",
        opacity: t.interpolate({ inputRange: [0, 0.08, 0.8, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -60] }) },
          { scale: t.interpolate({ inputRange: [0, 0.1, 0.16, 1], outputRange: [0.3, 1.15, 1, 1] }) },
        ],
      }}
    >
      <StickerView sticker={pop.sticker} size={1.2} tilt={pop.tilt} />
      <Text style={styles.from}>{pop.name}</Text>
    </Animated.View>
  );
}

export default function ReactionsLayer({ route }: { route: ReactionRoute }) {
  const groupId = route && GAME_SCREENS.has(route.name) ? route.params?.groupId : undefined;
  const playerId = route?.params?.playerId;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [names, setNames] = useState<Record<string, string>>({});
  const [inGame, setInGame] = useState(false);
  const [wallet, setWallet] = useState<Wallet | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pops, setPops] = useState<Pop[]>([]);
  const lastAt = useRef<Record<string, number>>({});
  const namesRef = useRef(names);
  namesRef.current = names;
  const lastSent = useRef(0);
  const [, tick] = useState(0);

  // Who's here (names), and whether a game is on
  useEffect(() => {
    if (!groupId) return;
    return onSnapshot(doc(db, "groups", groupId), (s) => {
      const g = s.data() as Group | undefined;
      setNames(Object.fromEntries((g?.players ?? []).map((p) => [p.id, p.name])));
      setInGame(!!g?.gameState && !(g?.pause?.on));
    }, () => {});
  }, [groupId]);
  useEffect(() => (playerId && groupId ? listenWallet(playerId, setWallet) : undefined), [playerId, groupId]);

  // Pop up anything new
  useEffect(() => {
    if (!groupId) return;
    lastAt.current = {};
    return listenReactions(groupId, (all) => {
      const now = getServerNow();
      const fresh: Pop[] = [];
      for (const [pid, r] of Object.entries(all)) {
        if (!r || typeof r.at !== "number" || r.at <= (lastAt.current[pid] ?? 0)) continue;
        lastAt.current[pid] = r.at;
        const sticker = stickerById(r.s);
        if (!sticker || Math.abs(now - r.at) > FRESH_MS) continue;
        fresh.push({
          key: `${pid}:${r.at}`,
          sticker,
          name: pid === playerId ? "You" : namesRef.current[pid] ?? r.n ?? "Someone",
          x: 16 + Math.random() * Math.max(10, width - 190),
          y: height * (0.22 + Math.random() * 0.36),
          tilt: Math.round((Math.random() - 0.5) * 16),
        });
      }
      if (fresh.length) setPops((p) => [...p.slice(-8), ...fresh]);
    });
  }, [groupId, playerId, width, height]);

  if (!groupId || !playerId) return null;
  const mine = stickersOf(wallet);
  const wait = Math.max(0, COOLDOWN_MS - (Date.now() - lastSent.current));
  const send = async (s: Sticker) => {
    if (Date.now() - lastSent.current < COOLDOWN_MS) return;
    lastSent.current = Date.now();
    setOpen(false);
    haptics.tap();
    setTimeout(() => tick((n) => n + 1), COOLDOWN_MS + 50);
    await sendReaction(groupId, playerId, s.id, names[playerId] ?? "").catch(() => {});
  };

  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {pops.map((p) => (
          <PopUp key={p.key} pop={p} onDone={() => setPops((all) => all.filter((x) => x.key !== p.key))} />
        ))}
      </View>
      {inGame && (
        <DraggableFab memory="reactions" onPress={() => setOpen((o) => !o)} accessibilityLabel="Send a reaction" side="right" yFraction={0.55}>
          <Text style={styles.fabText}>{open ? "✕" : "😄"}</Text>
        </DraggableFab>
      )}
      {inGame && open && (
        <View style={[styles.tray, { bottom: insets.bottom + 16 }]}>
          <Text style={styles.trayTitle}>{wait > 0 ? "Wait a moment…" : "Send a reaction"}</Text>
          <View style={styles.trayGrid}>
            {mine.map((s) => (
              <TouchableOpacity key={s.id} onPress={() => send(s)} disabled={wait > 0} style={[styles.trayItem, wait > 0 && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel={`Send ${s.text}`}>
                <StickerView sticker={s} size={0.85} tilt={0} />
              </TouchableOpacity>
            ))}
          </View>
          {mine.length <= 4 && <Text style={styles.trayHint}>More packs in the shop (game menu).</Text>}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  from: { marginTop: 4, color: "#fff", fontSize: 12, fontWeight: "800", backgroundColor: "rgba(26,26,46,0.9)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
  fabText: { fontSize: 22 },
  tray: {
    position: "absolute",
    left: 12,
    right: 12,
    backgroundColor: "rgba(20,16,36,0.96)",
    borderRadius: 20,
    padding: 14,
    gap: 10,
    zIndex: 999,
    elevation: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
  },
  trayTitle: { color: "#F4F1FF", fontSize: 14, fontWeight: "800", textAlign: "center" },
  trayGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10 },
  trayItem: { minHeight: 44, justifyContent: "center" },
  trayHint: { color: "#B9B3D1", fontSize: 12, textAlign: "center" },
});
