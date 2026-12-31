// src/games/money-laundromat/screens/MlFinalScreen.tsx
import { useState } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import type { Group, MlGameState } from "../../../shared/types";
import { padBottom, useBottomInset } from "../../../shared/hooks/useSafeBottom";
import { placePoints } from "../../../shared/utils/leaderboard";
import { EndPodium, podiumEntries } from "../../../shared/components/WinnerPodium";
import { finishMl } from "../logic/game";
import { nameIn } from "../logic/useMl";
import * as R from "../logic/rules";
import { Btn, Dot } from "../components";
import { ML, display, semi, rupees } from "../theme";

type Props = { group: Group; gs: MlGameState; playerId: string };

export default function MlFinalScreen({ group, gs, playerId }: Props) {
  const bottomInset = useBottomInset();
  const nameOf = nameIn(group);
  const isHost = group.hostId === playerId;
  const [busy, setBusy] = useState(false);
  const rows = R.standings(gs, group.players.map((p) => p.id));
  const top = rows[0];
  const sold = gs.rounds.filter((r) => r.winnerId).length;
  const unsold = gs.rounds.length - sold;
  const wash = gs.mode === "wash";

  const finish = async () => {
    setBusy(true);
    try {
      await finishMl(group);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <EndPodium
        id={gs.rounds.length > 0 ? `${group.id}:ml:${rows.map((r) => r.playerId + r.white).join(",")}` : null}
        subtitle="MONEY LAUNDROMAT · FINAL"
        entries={podiumEntries(rows, group.players, (r) => rupees(r.white))}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={{ alignItems: "center", gap: 4 }}>
          <Text style={semi(14, ML.muted)}>{gs.endedEarly ? "Closed early" : gs.endReason === "broke" ? (gs.mode === "tender" ? "Closing time: no tender passes left" : "Closing time: nobody could afford another machine") : "Closing time"}</Text>
          <Text style={[display(34, ML.soap), { textAlign: "center" }]}>
            {top && top.white > 0 ? `${top.playerId === playerId ? "You" : nameOf(top.playerId)} ${top.playerId === playerId ? "come" : "comes"} out cleanest` : "Nobody came out clean"}
          </Text>
          <Text style={semi(13, ML.muted)}>
            {sold} machine{sold === 1 ? "" : "s"} sold · {unsold} unsold
          </Text>
        </View>

        <View style={{ gap: 8 }}>
          {rows.map((r) => {
            const pts = gs.rounds.length > 0 ? placePoints(r.rank, { sides: rows.length, full: !gs.endedEarly }) : 0;
            const me = r.playerId === playerId;
            return (
              <View key={r.playerId} style={[styles.row, me && styles.rowMine]}>
                <Text style={display(18, r.rank === 1 ? ML.soap : ML.muted)}>{r.rank}</Text>
                <Dot gs={gs} group={group} id={r.playerId} size={32} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={semi(15)}>{me ? "You" : nameOf(r.playerId)}</Text>
                  {wash && <Text style={semi(11, ML.muted)}>{rupees(r.black)} black left over, worth nothing</Text>}
                </View>
                <View style={{ alignItems: "flex-end", gap: 2 }}>
                  <View style={styles.white}><Text style={display(15, ML.ink)}>{rupees(r.white)}</Text></View>
                  {pts > 0 && <Text style={semi(11, ML.soap)}>+{pts} leaderboard pts</Text>}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {isHost ? (
          <Btn label={busy ? "Locking up…" : "Back to the Game Menu"} onPress={finish} disabled={busy} />
        ) : (
          <Text style={[semi(14, ML.muted), { textAlign: "center" }]}>The host takes everyone back to the menu</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ML.bg, paddingTop: 48 },
  scroll: { padding: 16, gap: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: ML.card, borderRadius: 14, padding: 12, borderWidth: 2, borderColor: ML.card },
  rowMine: { borderColor: ML.mine, backgroundColor: ML.cardMine },
  white: { backgroundColor: ML.machine, borderRadius: 8, paddingVertical: 3, paddingHorizontal: 8 },
  footer: { paddingHorizontal: 16, paddingTop: 8 },
});
