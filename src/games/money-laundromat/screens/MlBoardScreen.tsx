// src/games/money-laundromat/screens/MlBoardScreen.tsx
// The wall of washing machines. The picker taps one to open bidding.
import { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView } from "react-native";
import { QUIZ_CATEGORIES } from "../../../shared/quiz";
import type { Group, MlGameState } from "../../../shared/types";
import { padBottom, useBottomInset } from "../../../shared/hooks/useSafeBottom";
import { mlEndEarly, mlPick, mlSkipPicker } from "../logic/game";
import { nameIn } from "../logic/useMl";
import * as R from "../logic/rules";
import { Dot, MoneyKey, PlayerStrip } from "../components";
import { ML, display, semi, shortRupees, rupees } from "../theme";

type Props = { group: Group; gs: MlGameState; playerId: string };

export default function MlBoardScreen({ group, gs, playerId }: Props) {
  const bottomInset = useBottomInset();
  const nameOf = nameIn(group);
  const isHost = group.hostId === playerId;
  const myPick = gs.pickerId === playerId;
  const canPick = myPick || isHost;
  const [busy, setBusy] = useState(false);
  const cols = gs.categories.length;
  const rows = Math.ceil(gs.tiles.length / cols);

  const pick = async (i: number) => {
    if (!canPick || busy || gs.tiles[i].used) return;
    setBusy(true);
    try {
      await mlPick(group.id, playerId, i);
    } finally {
      setBusy(false);
    }
  };

  const hostMenu = () =>
    Alert.alert("Host", undefined, [
      { text: `Skip ${nameOf(gs.pickerId)}'s pick`, onPress: () => mlSkipPicker(group.id, playerId) },
      {
        text: "End the game now",
        style: "destructive",
        onPress: () =>
          Alert.alert("End the game?", "Scores so far stand. Only 1st place gets leaderboard points.", [
            { text: "Keep playing", style: "cancel" },
            { text: "End it", style: "destructive", onPress: () => mlEndEarly(group.id, playerId) },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);

  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.head}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={display(22)}>Money Laundromat</Text>
            <Text style={semi(13, ML.muted)}>{R.tilesLeft(gs)} machine{R.tilesLeft(gs) === 1 ? "" : "s"} left</Text>
          </View>
          <View style={[styles.modePill, gs.mode === "tender" && { backgroundColor: ML.paper }]}>
            <Text style={semi(13, gs.mode === "tender" ? "#5A2A10" : ML.soapInk)}>{R.MODE_INFO[gs.mode].name}</Text>
          </View>
        </View>

        <PlayerStrip gs={gs} group={group} playerId={playerId} highlight={gs.pickerId} />
        {gs.mode === "wash" && <MoneyKey />}

        <View style={styles.board}>
          <View style={styles.row}>
            {gs.categories.map((c) => (
              <View key={c} style={styles.catHead}>
                <Text style={semi(cols > 4 ? 10 : 11)} numberOfLines={2}>{QUIZ_CATEGORIES[c]?.label ?? c}</Text>
              </View>
            ))}
          </View>
          {Array.from({ length: rows }, (_, r) => (
            <View key={r} style={styles.row}>
              {gs.tiles.slice(r * cols, r * cols + cols).map((t, c) => {
                const i = r * cols + c;
                const unsold = t.used && !t.winnerId;
                const label = t.used ? (unsold ? "Unsold" : t.winnerId === playerId ? "You" : nameOf(t.winnerId)) : shortRupees(t.value);
                const a11y = `${QUIZ_CATEGORIES[t.category]?.label ?? t.category}, ${rupees(t.value)}${t.used ? (unsold ? ", unsold" : `, won by ${label}`) : ""}`;
                return (
                  <TouchableOpacity
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={a11y}
                    disabled={t.used || !canPick || busy}
                    onPress={() => pick(i)}
                    activeOpacity={0.75}
                    style={[styles.machine, t.used && !unsold && { opacity: 0.8 }]}
                  >
                    <View style={styles.panel}>
                      <View style={styles.slot} />
                      <View style={[styles.led, { backgroundColor: t.used ? (unsold ? ML.raidEdge : "#9aa5a1") : ML.green }]} />
                    </View>
                    <View style={[styles.door, { backgroundColor: t.used ? (unsold ? ML.unsoldDoor : ML.usedDoor) : ML.door }]}>
                      <Text style={t.used ? semi(10, unsold ? ML.unsoldInk : ML.usedInk) : display(cols > 4 ? 13 : 15, ML.doorInk)} numberOfLines={1} adjustsFontSizeToFit>
                        {label}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Dot gs={gs} group={group} id={gs.pickerId} size={34} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={semi(15)}>{myPick ? "Your pick: tap a machine" : `${nameOf(gs.pickerId)} picks the next machine`}</Text>
          <Text style={semi(12, ML.muted)}>Everyone bids once the question is shown</Text>
        </View>
        {isHost && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Host options" onPress={hostMenu} style={styles.hostBtn}>
            <Text style={semi(13, ML.soap)}>Host</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ML.bg, paddingTop: 44 },
  scroll: { padding: 14, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  modePill: { backgroundColor: ML.soap, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  board: { backgroundColor: ML.machineFrame, borderRadius: 16, padding: 8, gap: 6, borderBottomWidth: 4, borderBottomColor: "#9fb0aa" },
  row: { flexDirection: "row", gap: 6 },
  catHead: { flex: 1, backgroundColor: ML.header, borderRadius: 8, minHeight: 34, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  machine: { flex: 1, aspectRatio: 0.86, backgroundColor: ML.machine, borderRadius: 9, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderBottomColor: ML.machineShadow, paddingTop: 8 },
  panel: { position: "absolute", top: 5, left: 7, right: 7, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  slot: { width: 14, height: 4, borderRadius: 2, backgroundColor: "#c3ccc8" },
  led: { width: 6, height: 6, borderRadius: 3 },
  door: { width: "74%", aspectRatio: 1, borderRadius: 999, borderWidth: 4, borderColor: ML.doorRim, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  footer: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 14, marginTop: 6, padding: 12, borderRadius: 14, borderWidth: 2, borderStyle: "dashed", borderColor: "#2F6A64", backgroundColor: ML.panel },
  hostBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 2, borderColor: ML.edge, minHeight: 40, justifyContent: "center" },
});
