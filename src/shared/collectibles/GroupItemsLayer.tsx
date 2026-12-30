// 👥 Group items, app-wide (mounted once in App.tsx):
//   • tells the winner podium which stage the group has switched on,
//   • says when a group buy you chipped into didn't happen (the server
//     refunded you: hourly for ones that ran out of time),
//   • shows "Unlocked together!" on every phone when a buy completes
//     (on the game menu or lobby, never over a game).
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SvgXml } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { getServerNow } from "../firebase/time";
import { playSound } from "../audio/sounds";
import { haptics } from "../haptics";
import { display, displaySemi } from "../theme/fonts";
import PixelAvatar from "../avatars/PixelAvatar";
import { avatarIdFor } from "../avatars/sprites";
import type { Group } from "../types";
import { setActiveStage } from "./activeStage";
import { groupThumbXml } from "./groupArt";
import { groupItemById, groupLook, SLOT_INFO } from "./groupBuy";
import { listenWallet } from "./store";
import { retryWalletMove } from "../records/store";

type LayerRoute = { name: string; params?: { groupId?: string; playerId?: string } } | undefined;
const QUIET_SCREENS = new Set(["GameMenu", "GroupLobby"]); // where the unlock moment may play
const UNLOCK_FRESH_MS = 30 * 60 * 1000;
const REFUND_FRESH_MS = 3 * 24 * 60 * 60 * 1000;
const SEEN_KEY = "groupUnlockSeen";
const fmt = (n: number) => n.toLocaleString("en-US");

let seen: Set<string> | null = null;
const loadSeen = async () => {
  if (seen) return seen;
  seen = new Set();
  try {
    (JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) ?? "[]") as string[]).forEach((k) => seen!.add(k));
  } catch {}
  return seen;
};
const markSeen = (k: string) => {
  seen?.add(k);
  AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...(seen ?? [])].slice(-20))).catch(() => {});
};

export default function GroupItemsLayer({ route }: { route: LayerRoute }) {
  const groupId = route?.params?.groupId;
  const [group, setGroup] = useState<Group | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [unlock, setUnlock] = useState<Group["groupUnlock"] | null>(null);
  const quiet = !!route && QUIET_SCREENS.has(route.name);

  // Watch the group this screen is about.
  useEffect(() => {
    if (!groupId) {
      setGroup(null);
      setActiveStage("classic");
      return;
    }
    return onSnapshot(
      doc(db, "groups", groupId),
      (s) => {
        const g = s.exists() ? ({ ...(s.data() as Group), id: s.id } as Group) : null;
        setGroup(g);
        setActiveStage(groupLook(g, "stage"));
      },
      () => {},
    );
  }, [groupId]);

  // 🪙 A group buy that didn't happen: the server refunded you. Say so, once.
  useEffect(() => {
    let off: (() => void) | undefined;
    let dead = false;
    auth.authStateReady().then(() => {
      const uid = auth.currentUser?.uid;
      if (!uid || dead) return;
      retryWalletMove().catch(() => {}); // 🏷️ a phone move that didn't finish
      off = listenWallet(uid, (w) => {
        const r = w.lastRefund;
        if (!r || getServerNow() - r.at > REFUND_FRESH_MS) return;
        const key = `refund:${r.at}`;
        loadSeen().then((s) => {
          if (s.has(key)) return;
          markSeen(key);
          setToast(`${groupItemById(r.item)?.name ?? "A group buy"} didn't happen: ${fmt(r.amount)} coins back in your wallet.`);
        });
      });
    });
    return () => {
      dead = true;
      off?.();
    };
  }, []);

  // 🎉 Unlocked together: once per phone, on the menu or lobby.
  useEffect(() => {
    const u = group?.groupUnlock;
    if (!u || !quiet || getServerNow() - u.at > UNLOCK_FRESH_MS) return;
    let off = false;
    loadSeen().then((s) => {
      if (off || s.has(u.buy)) return;
      markSeen(u.buy);
      setUnlock(u);
    });
    return () => {
      off = true;
    };
  }, [group?.groupUnlock?.buy, quiet]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <>
      {toast && (
        <Pressable style={styles.toast} onPress={() => setToast(null)} accessibilityRole="alert">
          <Text style={styles.toastText}>🪙 {toast}</Text>
        </Pressable>
      )}
      {unlock && group && <Unlocked unlock={unlock} group={group} onDone={() => setUnlock(null)} />}
    </>
  );
}

export function Unlocked({ unlock, group, onDone }: { unlock: NonNullable<Group["groupUnlock"]>; group: Group; onDone: () => void }) {
  const it = groupItemById(unlock.item);
  const { width } = useWindowDimensions();
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    playSound("podiumFanfare");
    haptics.success();
    Animated.timing(pop, { toValue: 1, duration: 650, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }).start();
  }, []);
  if (!it) return null;
  const everyone = [...group.players, ...(group.benchedPlayers ?? [])];
  const crew = unlock.members.map((id) => everyone.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const artW = Math.min(300, width - 64);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone} statusBarTranslucent>
      <View style={styles.back}>
        <Text style={styles.kicker}>{unlock.members.length > 1 ? `ALL ${unlock.members.length} CHIPPED IN` : "IT'S YOURS"}</Text>
        <Text style={styles.title}>Unlocked together!</Text>
        <Animated.View style={[styles.art, { width: artW, height: artW * 0.67, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: pop }]}>
          <SvgXml xml={groupThumbXml(it.slot, it.skin, 300, 200)} width={artW} height={artW * 0.67} />
        </Animated.View>
        <Text style={styles.name}>{it.name}</Text>
        <View style={styles.crew}>
          {crew.map((p) => (
            <View key={p.id} style={styles.member}>
              <PixelAvatar avatar={avatarIdFor(p, everyone)} playerId={p.id} size={42} />
              <Text style={styles.memberName} numberOfLines={1}>{p.name}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.note}>It's your group's for good, and it's on now. Anyone can switch it in the shop: {SLOT_INFO[it.slot].game}.</Text>
        <TouchableOpacity style={styles.btn} onPress={onDone} accessibilityRole="button">
          <Text style={styles.btnText}>Nice!</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  toast: { position: "absolute", left: 16, right: 16, top: 56, backgroundColor: "#1E1A33", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1.5, borderColor: "#FFC94A", zIndex: 3000, elevation: 3000 },
  toastText: { color: "#FFE08A", fontSize: 14, fontWeight: "700", textAlign: "center" },
  back: { flex: 1, backgroundColor: "rgba(12,10,24,0.96)", alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  kicker: { color: "#FFC94A", fontSize: 12, letterSpacing: 2, ...displaySemi },
  title: { color: "#F4F1FF", fontSize: 34, textAlign: "center", ...display },
  art: { borderRadius: 18, overflow: "hidden", borderWidth: 2, borderColor: "#FFC94A" },
  name: { color: "#FFE08A", fontSize: 22, ...display },
  crew: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10 },
  member: { width: 56, alignItems: "center", gap: 4 },
  memberName: { color: "#F4F1FF", fontSize: 11, fontWeight: "600", maxWidth: 56 },
  note: { color: "#B9B3D1", fontSize: 13, lineHeight: 19, textAlign: "center", maxWidth: 320 },
  btn: { alignSelf: "stretch", minHeight: 52, borderRadius: 14, backgroundColor: "#FFC94A", alignItems: "center", justifyContent: "center", marginTop: 6 },
  btnText: { color: "#1A1530", fontSize: 17, fontWeight: "900" },
});
