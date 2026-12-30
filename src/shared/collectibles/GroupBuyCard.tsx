// 👥 The group buy in progress: who's in (never anyone's balance), your
// Chip in button, and a way out (the starter calls it off, or someone who
// hasn't paid says they can't make it). Shown on the game menu and in the
// shop's Group items tab.
import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SvgXml } from "react-native-svg";
import PixelAvatar from "../avatars/PixelAvatar";
import { avatarIdFor } from "../avatars/sprites";
import { getServerNow } from "../firebase/time";
import { haptics } from "../haptics";
import type { Group } from "../types";
import { Coin } from "./Art";
import { groupThumbXml } from "./groupArt";
import { groupItemById, liveBuy, mayCancel, SLOT_INFO, stillToPay } from "./groupBuy";
import { cancelGroupBuy, chipInGroupBuy } from "./groupStore";
import type { Wallet } from "./wallet";

const fmt = (n: number) => n.toLocaleString("en-US");
const left = (ms: number) => {
  const h = Math.floor(ms / 3_600_000);
  return h >= 1 ? `${h} h left` : `${Math.max(1, Math.ceil(ms / 60_000))} min left`;
};

export default function GroupBuyCard({ group, playerId, wallet }: { group: Group; playerId: string; wallet: Wallet }) {
  const [now, setNow] = useState(getServerNow);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(getServerNow()), 30_000);
    return () => clearInterval(t);
  }, []);
  const buy = liveBuy(group, now);
  const it = buy && groupItemById(buy.item);
  if (!buy || !it) return null;

  const everyone = [...group.players, ...(group.benchedPlayers ?? [])];
  const members = buy.members.map((id) => everyone.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const paid = members.filter((p) => buy.paid[p.id]).length;
  const waiting = stillToPay(buy, group).length;
  const starter = everyone.find((p) => p.id === buy.by)?.name ?? "Someone";
  const mine = buy.members.includes(playerId);
  const iPaid = !!buy.paid[playerId];
  const short = Math.max(0, buy.share - wallet.coins);

  const chip = async () => {
    if (short) {
      Alert.alert("Not enough coins yet", `Your share is ${fmt(buy.share)}. You need ${fmt(short)} more. Play a few games and come back: there's ${left(buy.until - now).replace(" left", "")} to go.`);
      return;
    }
    setBusy(true);
    const r = await chipInGroupBuy(group.id, playerId, buy.id);
    setBusy(false);
    if (!r.ok) Alert.alert("Couldn't chip in", r.reason);
    else haptics.success();
  };
  const out = () =>
    Alert.alert(
      buy.by === playerId ? "Call off this group buy?" : "Can't make it?",
      "The group buy ends for everyone, and everyone who chipped in gets their coins back.",
      [
        { text: "Keep it going", style: "cancel" },
        { text: buy.by === playerId ? "Call it off" : "I can't make it", style: "destructive", onPress: () => cancelGroupBuy(group.id, playerId, buy.id) },
      ],
    );

  return (
    <View style={styles.card} accessibilityLabel={`Group buy: ${it.name}, ${paid} of ${members.length} in`}>
      <View style={styles.top}>
        <View style={styles.thumb}>
          <SvgXml xml={groupThumbXml(it.slot, it.skin, 120, 84)} width={84} height={58} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>GROUP BUY · {SLOT_INFO[it.slot].game.toUpperCase()}</Text>
          <Text style={styles.name}>{it.name}</Text>
          <Text style={styles.sub}>Started by {starter} · {left(buy.until - now)}</Text>
        </View>
      </View>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${(paid / Math.max(1, members.length)) * 100}%` }]} />
      </View>
      <Text style={styles.count}>
        {paid} of {members.length} in{waiting ? ` · waiting on ${waiting}` : ""}
      </Text>
      <View style={styles.faces}>
        {members.map((p) => (
          <View key={p.id} style={styles.face}>
            <View style={!buy.paid[p.id] && styles.unpaid}>
              <PixelAvatar avatar={avatarIdFor(p, everyone)} playerId={p.id} size={38} />
            </View>
            {!!buy.paid[p.id] && (
              <View style={styles.tick}>
                <Text style={styles.tickText}>✓</Text>
              </View>
            )}
            <Text style={styles.faceName} numberOfLines={1}>{p.id === playerId ? "You" : p.name}</Text>
          </View>
        ))}
      </View>
      {mine && !iPaid && (
        <TouchableOpacity style={[styles.btn, short ? styles.btnShort : null]} onPress={chip} disabled={busy} accessibilityRole="button">
          {!short && <Coin size={18} />}
          <Text style={[styles.btnText, short ? styles.btnTextShort : null]}>
            {busy ? "…" : short ? `Need ${fmt(short)} more` : `Chip in ${fmt(buy.share)}`}
          </Text>
        </TouchableOpacity>
      )}
      {mine && iPaid && <Text style={styles.done}>✓ You're in. Your {fmt(buy.share)} is held until everyone's in.</Text>}
      {!mine && <Text style={styles.done}>You joined after this one started, so it's on the others. You'll get it too.</Text>}
      <Text style={styles.small}>Coins are held, not spent, until everyone's in. If time runs out, everyone gets theirs back.</Text>
      {mayCancel(buy, playerId) && (
        <TouchableOpacity onPress={out} accessibilityRole="button" style={styles.outBtn}>
          <Text style={styles.outText}>{buy.by === playerId ? "Call it off" : "I can't make it"}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#FFC94A", borderRadius: 20, padding: 14, gap: 10, marginHorizontal: 16, marginBottom: 12 },
  top: { flexDirection: "row", gap: 12, alignItems: "center" },
  thumb: { width: 84, height: 58, borderRadius: 10, overflow: "hidden" },
  kicker: { color: "#B8860B", fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  name: { color: "#1A1A2E", fontSize: 19, fontWeight: "800", marginTop: 1 },
  sub: { color: "#6B6880", fontSize: 12, marginTop: 1 },
  bar: { height: 9, borderRadius: 5, backgroundColor: "#EEEAF6", overflow: "hidden" },
  fill: { height: "100%", backgroundColor: "#F5A623" },
  count: { color: "#1A1A2E", fontSize: 14, fontWeight: "800" },
  faces: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  face: { width: 50, alignItems: "center", gap: 3 },
  unpaid: { opacity: 0.4 },
  tick: { position: "absolute", right: 1, top: 26, width: 18, height: 18, borderRadius: 9, backgroundColor: "#2DB36B", borderWidth: 2, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  tickText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  faceName: { color: "#45425A", fontSize: 11, fontWeight: "600", maxWidth: 50 },
  btn: { minHeight: 48, borderRadius: 14, backgroundColor: "#FFC94A", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  btnShort: { backgroundColor: "#EEEAF6" },
  btnText: { color: "#1A1530", fontSize: 16, fontWeight: "900" },
  btnTextShort: { color: "#6B6880" },
  done: { color: "#1B7A45", fontSize: 13, fontWeight: "700", textAlign: "center" },
  small: { color: "#6B6880", fontSize: 11, lineHeight: 15, textAlign: "center" },
  outBtn: { alignSelf: "center", minHeight: 36, justifyContent: "center", paddingHorizontal: 12 },
  outText: { color: "#B3261E", fontSize: 13, fontWeight: "700" },
});
