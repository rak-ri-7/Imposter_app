// 👥 The shop's Group items tab: boards, tables and stages the group buys
// together (price split between everyone), and switches on for everyone.
import { useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { getServerNow } from "../firebase/time";
import { haptics } from "../haptics";
import type { Group } from "../types";
import { RARITY } from "./catalog";
import { Coin } from "./Art";
import GroupBuyCard from "./GroupBuyCard";
import { groupThumbXml } from "./groupArt";
import { GROUP_ITEMS, GROUP_SLOTS, groupLook, groupOwns, liveBuy, memberIds, shareFor, SLOT_INFO, type GroupItem, type GroupSlot } from "./groupBuy";
import { setGroupLook, startGroupBuy } from "./groupStore";
import type { Wallet } from "./wallet";

const fmt = (n: number) => n.toLocaleString("en-US");

export default function GroupShop({ group, playerId, wallet, colW }: { group: Group; playerId: string; wallet: Wallet; colW: number }) {
  const [busy, setBusy] = useState<string | null>(null);
  const n = memberIds(group).length;
  const buy = liveBuy(group, getServerNow());

  const start = (it: GroupItem) => {
    const share = shareFor(it.price, n);
    if (wallet.coins < share) {
      Alert.alert("Not enough coins", `Your share of ${it.name} is ${fmt(share)}. You have ${fmt(wallet.coins)}. Keep playing to earn more!`);
      return;
    }
    Alert.alert(
      `Start a group buy for ${it.name}?`,
      n === 1
        ? `It's ${fmt(it.price)} and it's just you, so it's yours (and your group's) straight away.`
        : `${fmt(it.price)} split between all ${n} of you: ${fmt(share)} each. Yours is held now. It unlocks for everyone when the last person chips in. If that doesn't happen in 48 hours, everyone gets their coins back.`,
      [
        { text: "Not now", style: "cancel" },
        {
          text: n === 1 ? `Buy for ${fmt(share)}` : `Chip in ${fmt(share)}`,
          onPress: async () => {
            setBusy(it.id);
            const r = await startGroupBuy(group.id, playerId, it.id);
            setBusy(null);
            if (!r.ok) Alert.alert("Couldn't start it", r.reason);
            else haptics.success();
          },
        },
      ],
    );
  };

  const use = (slot: GroupSlot, skin: string | null) => {
    haptics.tap();
    setGroupLook(group.id, slot, skin, group);
  };

  const card = (slot: GroupSlot, it: GroupItem | null) => {
    const skin = it?.skin ?? "classic";
    const owned = !it || groupOwns(group, it.id);
    const on = groupLook(group, slot) === skin;
    const r = it ? RARITY[it.rarity] : RARITY.free;
    const share = it ? shareFor(it.price, n) : 0;
    const going = buy?.item === it?.id;
    let btn: { label: string; style: object; text: object; onPress?: () => void; coin?: boolean };
    if (on) btn = { label: "✓ On for everyone", style: styles.btnOn, text: styles.btnTextOn };
    else if (owned) btn = { label: "Use it", style: styles.btnWear, text: styles.btnTextWear, onPress: () => use(slot, it ? skin : null) };
    else if (going) btn = { label: "Group buy going", style: styles.btnShort, text: styles.btnTextShort };
    else if (buy) btn = { label: "Another buy is going", style: styles.btnShort, text: styles.btnTextShort };
    else if (wallet.coins < share) btn = { label: `${fmt(share)} each`, style: styles.btnShort, text: styles.btnTextShort, onPress: () => start(it!), coin: true };
    else btn = { label: n === 1 ? `${fmt(share)}` : `Group buy · ${fmt(share)}`, style: styles.btnBuy, text: styles.btnTextBuy, onPress: () => start(it!), coin: true };
    return (
      <View key={`${slot}:${skin}`} style={[styles.card, { width: colW, borderColor: it ? r.color : "#34304D" }, on && styles.cardOn]}>
        <View style={styles.art}>
          <SvgXml xml={it ? groupThumbXml(slot, skin, 200, 140) : groupThumbXml(slot, "classic", 200, 140)} width={colW - 20} height={128} preserveAspectRatio="xMidYMid slice" />
        </View>
        <Text style={styles.name} numberOfLines={1}>{it?.name ?? "Classic"}</Text>
        <Text style={[styles.rarity, { color: r.color, borderColor: r.color }]}>{it ? r.label.toUpperCase() : owned ? "FREE" : ""}</Text>
        <Text style={styles.blurb} numberOfLines={2}>{it?.blurb ?? SLOT_INFO[slot].classic}</Text>
        {it && !owned && <Text style={styles.total}>{fmt(it.price)} for the group</Text>}
        {it && owned && <Text style={styles.total}>Owned by your group</Text>}
        <TouchableOpacity style={[styles.btn, btn.style]} onPress={btn.onPress} disabled={!btn.onPress || busy === it?.id} accessibilityRole="button">
          <View style={styles.priceRow}>
            {btn.coin && <Coin size={15} />}
            <Text style={btn.text} numberOfLines={1} adjustsFontSizeToFit>{busy === it?.id ? "…" : btn.label}</Text>
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={{ gap: 14 }}>
      <Text style={styles.intro}>
        Bought together: the price is split between everyone in the group{n > 1 ? ` (${n} of you right now)` : ""}, so more players means a smaller share. Once it's yours, anyone can switch it on.
      </Text>
      {buy && <GroupBuyCard group={group} playerId={playerId} wallet={wallet} />}
      {GROUP_SLOTS.map((slot) => (
        <View key={slot} style={{ gap: 10 }}>
          <View>
            <Text style={styles.slotTitle}>{SLOT_INFO[slot].title}</Text>
            <Text style={styles.slotSub}>{SLOT_INFO[slot].game}</Text>
          </View>
          <View style={styles.grid}>
            {card(slot, null)}
            {GROUP_ITEMS.filter((i) => i.slot === slot).map((i) => card(slot, i))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { color: "#B9B3D1", fontSize: 12, lineHeight: 17 },
  slotTitle: { color: "#F4F1FF", fontSize: 18, fontWeight: "800" },
  slotSub: { color: "#7EE2A8", fontSize: 11, fontWeight: "800", letterSpacing: 1, marginTop: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  card: { backgroundColor: "#1E1A33", borderRadius: 18, borderWidth: 1.5, padding: 10, gap: 6 },
  cardOn: { borderWidth: 2.5 },
  art: { height: 128, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  name: { color: "#F4F1FF", fontSize: 16, fontWeight: "800" },
  rarity: { alignSelf: "flex-start", fontSize: 10, fontWeight: "900", letterSpacing: 1, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
  blurb: { color: "#B9B3D1", fontSize: 12, lineHeight: 16, minHeight: 32 },
  total: { color: "#8C86A8", fontSize: 11 },
  btn: { minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 2, paddingHorizontal: 6 },
  btnBuy: { backgroundColor: "#FFC94A" },
  btnShort: { backgroundColor: "#2A2545" },
  btnWear: { backgroundColor: "#3B3462" },
  btnOn: { backgroundColor: "#1B3B2A" },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  btnTextBuy: { color: "#1A1530", fontSize: 14, fontWeight: "900" },
  btnTextShort: { color: "#8C86A8", fontSize: 14, fontWeight: "900" },
  btnTextWear: { color: "#F4F1FF", fontSize: 15, fontWeight: "800" },
  btnTextOn: { color: "#7EE2A8", fontSize: 14, fontWeight: "800" },
});
