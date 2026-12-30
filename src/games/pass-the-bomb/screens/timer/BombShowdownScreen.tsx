// 🤠 The final duel, played as a showdown (no quiz). The loser's bomb goes
// off; the round then ends as usual (exploded → replay).
import { View, Text, StyleSheet } from "react-native";
import { Group, BombGameState } from "../../../../shared/types";
import ShowdownPanel from "./ShowdownPanel";
import { padBottom, useBottomInset } from "../../../../shared/hooks/useSafeBottom";

type Props = { group: Group; playerId: string };

export default function BombShowdownScreen({ group, playerId }: Props) {
  const bottomInset = useBottomInset();
  const gameState = group.gameState as BombGameState;
  const s = gameState.showdown;
  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <Text style={styles.banner}>🏁 FINAL DUEL · ROUND {gameState.duelRoundIndex ?? 1}</Text>
      {s && s.context === "duel" ? (
        <ShowdownPanel group={group} playerId={playerId} showdown={s} loserLine="loses a life." />
      ) : (
        <Text style={styles.waiting}>Setting up the showdown…</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0D0D0D", paddingTop: 12, alignItems: "center" },
  banner: { color: "#FF4500", fontSize: 13, fontWeight: "900", letterSpacing: 2, marginTop: 8 },
  waiting: { color: "#888", fontSize: 14, marginTop: 30 },
});
