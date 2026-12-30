// 🛍️ The shop: spend Couch Coins on bomb skins and card backs, and pick
// which ones you have on. Opens from the game menu. Avatars: a bought
// edition becomes your avatar in this group (and on this phone).
import { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { CURRENCY, KIND_INFO, RARITY, itemsOf, type Item, type ItemKind } from "./catalog";
import { DAILY, PLACE, PLAY, equippedId, owns, type Wallet } from "./wallet";
import { buyItem, equipItem } from "./store";
import { BombArt, CardBackArt, Coin } from "./Art";
import { WatchFace } from "./WatchFace";
import GroupShop from "./GroupShop";
import type { Group } from "../types";
import { InkView } from "../../games/match-the-following/components/Ink";
import { encodeInk } from "../../games/match-the-following/logic/ink";
import { playSound, preloadSounds, type SoundKey } from "../sounds/soundManager";

// "Hi!" written in each ink, for the shop card (on the pad's 900 × 450 card).
const SAMPLE_INK = encodeInk(
  [
    [[80, 50], [78, 100], [76, 150]],
    [[78, 100], [110, 98], [140, 100]],
    [[140, 48], [142, 100], [140, 152]],
    [[190, 92], [192, 150]],
    [[191, 62], [191, 66]],
    [[250, 46], [248, 85], [246, 122]],
    [[246, 148], [246, 152]],
  ].map((st) => st.map(([x, y]) => [x * 3.6 - 160, y * 3 - 70] as [number, number])),
);
import { display } from "../theme/fonts";
import { padBottom, useBottomInset } from "../hooks/useSafeBottom";
import { haptics } from "../haptics";
import PixelAvatar from "../avatars/PixelAvatar";
import { SvgXml } from "react-native-svg";
import { CELEBRATION_STILL } from "./momentArt";
import { CelebrationOverlay, PoseAvatar } from "./WinMoment";
import { PACKS, type PackId } from "./stickers";
import { StickerView } from "./Sticker";
import type { CelebrationId, PoseId } from "./moments";
import { setPlayerAvatar } from "../firebase/groups";
import { saveAvatar } from "../utils/session";

type Props = { visible: boolean; onClose: () => void; playerId: string; groupId?: string; wallet: Wallet; currentAvatar?: string; group?: Group | null };

const fmt = (n: number) => n.toLocaleString("en-US");

export default function ShopSheet({ visible, onClose, playerId, groupId, wallet, currentAvatar, group }: Props) {
  const bottomInset = useBottomInset();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<ItemKind | "group">("avatar");
  const [busy, setBusy] = useState<string | null>(null);
  // ▶ Try a celebration or pose before buying (plays here only)
  const [preview, setPreview] = useState<Item | null>(null);
  useEffect(() => {
    if (!visible) setBusy(null);
  }, [visible]);
  const colW = Math.floor((Math.min(width, 520) - 32 - 12) / 2);

  const act = async (item: Item) => {
    if (busy) return;
    const have = owns(wallet, item.id);
    if (!have && wallet.coins < item.price) {
      Alert.alert("Not enough coins", `${item.name} costs ${fmt(item.price)} ${CURRENCY.many}. You have ${fmt(wallet.coins)}. Keep playing to earn more!`);
      return;
    }
    const go = async () => {
      setBusy(item.id);
      const r = have ? await equipItem(playerId, item.id, groupId) : await buyItem(playerId, item.id, groupId);
      if (r.ok && item.kind === "avatar") {
        // Your avatar is on your player entry: put the edition there too.
        saveAvatar(item.skin);
        const ok = groupId ? await setPlayerAvatar(groupId, playerId, item.skin).catch(() => false) : true;
        if (!ok) Alert.alert("Someone has it on", `${item.name} is yours, but someone in this group is using it right now. It's saved for your next group.`);
      }
      setBusy(null);
      if (!r.ok) Alert.alert("Couldn't do that", r.reason);
      else haptics.success();
    };
    if (have) return go();
    Alert.alert(`Buy ${item.name}?`, `${fmt(item.price)} ${CURRENCY.many}. You'll have ${fmt(wallet.coins - item.price)} left.`, [
      { text: "Not now", style: "cancel" },
      { text: "Buy", onPress: go },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close the shop" />
      <View style={[styles.sheet, padBottom(styles.sheet, bottomInset)]}>
        <View style={styles.head}>
          <Text style={styles.title}>Shop</Text>
          <View style={styles.balance} accessibilityLabel={`${wallet.coins} ${CURRENCY.name}`}>
            <Coin size={18} />
            <Text style={styles.balanceText}>{fmt(wallet.coins)}</Text>
          </View>
        </View>
        <Text style={styles.earn}>
          Earn {CURRENCY.name} by playing: +{PLAY} a game, +{PLACE[1]} for a win, +{DAILY} for your first game each day. Your points are never spent.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs}>
          {(Object.keys(KIND_INFO) as ItemKind[]).map((k) => (
            <TouchableOpacity key={k} style={[styles.tab, tab === k && styles.tabOn]} onPress={() => setTab(k)} accessibilityRole="button" accessibilityState={{ selected: tab === k }}>
              <Text style={[styles.tabText, tab === k && styles.tabTextOn]}>{KIND_INFO[k].title}</Text>
              <Text style={styles.tabSub}>{KIND_INFO[k].game}</Text>
            </TouchableOpacity>
          ))}
          {group && (
            <TouchableOpacity style={[styles.tab, styles.tabGroup, tab === "group" && styles.tabOn]} onPress={() => setTab("group")} accessibilityRole="button" accessibilityState={{ selected: tab === "group" }}>
              <Text style={[styles.tabText, tab === "group" && styles.tabTextOn]}>👥 Group items</Text>
              <Text style={styles.tabSub}>Bought together</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
        <ScrollView contentContainerStyle={tab === "group" ? undefined : styles.grid}>
          {tab === "group" && group && <GroupShop group={group} playerId={playerId} wallet={wallet} colW={colW} />}
          {tab !== "group" && itemsOf(tab).map((item) => {
            const r = RARITY[item.rarity];
            const have = owns(wallet, item.id);
            const on =
              item.kind === "avatar" ? currentAvatar === item.skin : item.kind === "reactions" ? have : equippedId(wallet, item.kind) === item.id;
            const short = !have && wallet.coins < item.price;
            return (
              <View key={item.id} style={[styles.card, { width: colW, borderColor: item.rarity === "free" ? "#34304D" : r.color }, on && styles.cardOn]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={item.kind !== "celebration" && item.kind !== "pose" && item.kind !== "buzzer"}
                  onPress={() => {
                    if (item.kind === "buzzer") {
                      // 🔔 Hear it (plays here only).
                      preloadSounds().then(() => playSound(`buzz-${item.skin}` as SoundKey));
                    } else setPreview(item);
                  }}
                  accessibilityLabel={`Preview ${item.name}`}
                  style={[styles.art, { backgroundColor: r.deep }]}
                >
                  {(item.kind === "celebration" || item.kind === "pose") && <Text style={styles.play}>▶ Try</Text>}
                  {item.kind === "buzzer" && <Text style={styles.play}>🔊 Hear</Text>}
                  {item.kind === "celebration" ? (
                    <SvgXml xml={CELEBRATION_STILL[item.skin]} width={colW - 20} height={128} preserveAspectRatio="xMidYMid slice" />
                  ) : item.kind === "pose" ? (
                    <View style={{ paddingTop: 22 }}>
                      <PoseAvatar avatar={currentAvatar ?? "fox.hero"} playerId={playerId} pose={item.skin as PoseId} size={Math.min(78, colW - 80)} />
                    </View>
                  ) : item.kind === "reactions" ? (
                    <View style={styles.packGrid}>
                      {PACKS[item.skin as PackId].stickers.map((st, i) => (
                        <StickerView key={st.id} sticker={st} size={0.62} tilt={[-5, 4, -3, 6][i]} />
                      ))}
                    </View>
                  ) : item.kind === "avatar" ? (
                    <PixelAvatar avatar={item.skin} size={Math.min(100, colW - 50)} />
                  ) : item.kind === "buzzer" ? (
                    <BuzzerArt skin={item.skin} size={Math.min(96, colW - 50)} />
                  ) : item.kind === "ink" ? (
                    <View style={{ width: colW - 24, backgroundColor: "#FFFFFF", borderRadius: 8, overflow: "hidden" }}>
                      <InkView ink={SAMPLE_INK} lines inkStyle={item.skin} weight={2.2} />
                    </View>
                  ) : item.kind === "watch" ? (
                    <WatchFace skin={item.skin === "classic" ? undefined : item.skin} size={Math.min(104, colW - 50)} label={item.skin === "classic" ? "STOP" : null} />
                  ) : item.kind === "bomb" ? (
                    <BombArt skin={item.skin} size={Math.min(110, colW - 40)} />
                  ) : (
                    <CardBackArt skin={item.skin} width={Math.min(80, colW - 60)} height={Math.min(112, (colW - 60) * 1.4)} />
                  )}
                </TouchableOpacity>
                <View style={styles.nameRow}>
                  <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
                </View>
                <Text style={[styles.rarity, { color: r.color, borderColor: r.color, backgroundColor: r.deep }]}>{r.label.toUpperCase()}</Text>
                <Text style={styles.blurb}>{item.blurb}</Text>
                <TouchableOpacity
                  style={[styles.btn, on ? styles.btnOn : have ? styles.btnWear : short ? styles.btnShort : styles.btnBuy]}
                  disabled={on || busy !== null}
                  onPress={() => act(item)}
                  accessibilityRole="button"
                  accessibilityLabel={on ? `${item.name}, wearing it` : have ? `Use ${item.name}` : `Buy ${item.name} for ${item.price} ${CURRENCY.many}`}
                >
                  {on ? (
                    <Text style={styles.btnTextOn}>{item.kind === "reactions" ? "✓ Yours" : "✓ Using it"}</Text>
                  ) : have ? (
                    <Text style={styles.btnTextWear}>{busy === item.id ? "…" : "Use it"}</Text>
                  ) : (
                    <View style={styles.priceRow}>
                      <Coin size={15} />
                      <Text style={short ? styles.btnTextShort : styles.btnTextBuy}>{busy === item.id ? "…" : fmt(item.price)}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
        <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button">
          <Text style={styles.closeText}>Done</Text>
        </TouchableOpacity>
      </View>
      {preview && (
        <CelebrationOverlay
          key={preview.id}
          playerId={playerId}
          moment={{
            name: "You",
            winnerId: playerId,
            avatar: currentAvatar,
            celebration: preview.kind === "celebration" ? (preview.skin as CelebrationId) : undefined,
            pose: preview.kind === "pose" ? (preview.skin as PoseId) : undefined,
          }}
          onDone={() => setPreview(null)}
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: { maxHeight: "88%", backgroundColor: "#120F22", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 16, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { ...display, color: "#F4F1FF", fontSize: 28 },
  balance: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "#1E1A33", borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  balanceText: { color: "#FFE08A", fontSize: 17, fontWeight: "800" },
  earn: { color: "#B9B3D1", fontSize: 12, lineHeight: 17 },
  tabsScroll: { flexGrow: 0, flexShrink: 0 },
  tabs: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  tab: { minWidth: 112, paddingHorizontal: 12, backgroundColor: "#1E1A33", borderRadius: 14, paddingVertical: 9, alignItems: "center", borderWidth: 1.5, borderColor: "transparent" },
  tabOn: { borderColor: "#FFC94A", backgroundColor: "#2A2545" },
  tabGroup: { backgroundColor: "#16302A" },
  tabText: { color: "#B9B3D1", fontSize: 15, fontWeight: "800" },
  tabTextOn: { color: "#FFE08A" },
  tabSub: { color: "#8C86A8", fontSize: 11, marginTop: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingBottom: 8 },
  card: { backgroundColor: "#1E1A33", borderRadius: 18, borderWidth: 1.5, padding: 10, gap: 6 },
  cardOn: { borderWidth: 2.5 },
  art: { height: 128, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  play: { position: "absolute", top: 6, right: 6, zIndex: 2, color: "#fff", fontSize: 11, fontWeight: "900", backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden" },
  packGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 6, paddingHorizontal: 6 },
  nameRow: { minHeight: 22 },
  name: { color: "#F4F1FF", fontSize: 16, fontWeight: "800" },
  rarity: { alignSelf: "flex-start", fontSize: 10, fontWeight: "900", letterSpacing: 1, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
  blurb: { color: "#B9B3D1", fontSize: 12, lineHeight: 16, minHeight: 32 },
  btn: { minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 2 },
  btnBuy: { backgroundColor: "#FFC94A" },
  btnShort: { backgroundColor: "#2A2545" },
  btnWear: { backgroundColor: "#3B3462" },
  btnOn: { backgroundColor: "#1B3B2A" },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  btnTextBuy: { color: "#1A1530", fontSize: 15, fontWeight: "900" },
  btnTextShort: { color: "#8C86A8", fontSize: 15, fontWeight: "900" },
  btnTextWear: { color: "#F4F1FF", fontSize: 15, fontWeight: "800" },
  btnTextOn: { color: "#7EE2A8", fontSize: 15, fontWeight: "800" },
  close: { backgroundColor: "#2A2545", borderRadius: 14, minHeight: 48, alignItems: "center", justifyContent: "center" },
  closeText: { color: "#F4F1FF", fontSize: 16, fontWeight: "800" },
});

// 🔔 A buzzer button in the buzzer's own colours.
const BUZZ_LOOK: Record<string, { top: string; rim: string; icon: string }> = {
  classic: { top: "#E63946", rim: "#8E1414", icon: "🔔" },
  ding: { top: "#F5C542", rim: "#8A6A10", icon: "🛎️" },
  retro: { top: "#6C5CE7", rim: "#2E2470", icon: "👾" },
  laser: { top: "#00B8D4", rim: "#00525E", icon: "⚡" },
  quack: { top: "#FFD54F", rim: "#C77800", icon: "🦆" },
  airhorn: { top: "#FF6B35", rim: "#8A2A00", icon: "📯" },
  drumroll: { top: "#B0B6C6", rim: "#4A5268", icon: "🥁" },
};
function BuzzerArt({ skin, size }: { skin: string; size: number }) {
  const l = BUZZ_LOOK[skin] ?? BUZZ_LOOK.classic;
  return (
    <View style={{ width: size, height: size * 0.8, alignItems: "center", justifyContent: "flex-end" }}>
      <View style={{ position: "absolute", bottom: 0, width: size, height: size * 0.28, borderRadius: size * 0.08, backgroundColor: "#2A2F3D", borderWidth: 2, borderColor: "#11141C" }} />
      <View style={{ position: "absolute", bottom: size * 0.16, width: size * 0.76, height: size * 0.5, borderTopLeftRadius: size * 0.38, borderTopRightRadius: size * 0.38, borderBottomLeftRadius: size * 0.06, borderBottomRightRadius: size * 0.06, backgroundColor: l.top, borderWidth: 3, borderColor: l.rim, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: size * 0.24 }}>{l.icon}</Text>
      </View>
    </View>
  );
}
