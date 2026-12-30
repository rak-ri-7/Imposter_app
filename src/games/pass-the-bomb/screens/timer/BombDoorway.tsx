// 🛒 The Pit Stop and 🚪 the Door: where players go after the replay.
// Everyone moves on in their own time. The pit stop puts the shop and the
// bets in front of them; the door shows who's ready, and the host opens it
// when everyone's there (or starts without the stragglers).
import { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert } from "react-native";
import type { BombGameState, Group } from "../../../../shared/types";
import { DoorSpot } from "../../logic/timer/game";
import { STALL_RULES } from "../../logic/timer/stallRules";

type Props = {
  group: Group;
  playerId: string;
  spot: Exclude<DoorSpot, "replay">;
  onMove: (spot: DoorSpot) => void;
  onOpenBets: () => void;
  onOpenAlley: () => void;
  onStart: () => Promise<void>;
};

export default function BombDoorway({ group, playerId, spot, onMove, onOpenBets, onOpenAlley, onStart }: Props) {
  const gs = group.gameState as BombGameState;
  const isHost = group.hostId === playerId;
  const [starting, setStarting] = useState(false);
  const fp = gs.fusePoints?.[playerId] ?? 0;
  const alive = group.players.filter((p) => !gs.ghosts.includes(p.id));
  const nextLabel =
    alive.length <= 1 ? "See final results 🏆" : alive.length === 2 ? "Start the final duel ⚔️" : `Start round ${gs.roundNumber + 1} 💣`;
  const here = gs.doorArrived ?? [];
  const pit = gs.pitStop ?? [];
  const everyoneHere = group.players.every((p) => here.includes(p.id));
  const missing = group.players.filter((p) => !here.includes(p.id));
  const isGhost = gs.ghosts.includes(playerId);

  const start = async () => {
    if (starting) return;
    const go = async () => {
      setStarting(true);
      try {
        await onStart();
      } catch {
        Alert.alert("Couldn't start", "Something went wrong. Tap again to retry.");
      } finally {
        setStarting(false);
      }
    };
    if (everyoneHere) return go();
    Alert.alert(
      "Start without them?",
      `${missing.map((p) => p.name).join(", ")} ${missing.length === 1 ? "isn't" : "aren't"} at the door yet. They'll be pulled straight into the round.`,
      [
        { text: "Wait", style: "cancel" },
        { text: "Start anyway", style: "destructive", onPress: go },
      ],
    );
  };

  if (spot === "pitstop") {
    return (
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.title}>🛒 THE PIT STOP</Text>
        <Text style={styles.sub}>Gear up and place your bets before round {gs.roundNumber + 1}.</Text>
        <View style={styles.fpPill}>
          <Text style={styles.fpText}>💰 You have {fp} FP</Text>
        </View>

        <TouchableOpacity style={[styles.card, styles.cardBets]} onPress={onOpenBets} activeOpacity={0.8}>
          <Text style={styles.cardEmoji}>🎲</Text>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Betting Alley</Text>
            <Text style={styles.cardLine}>
              {isGhost ? "Back someone to survive, or to blow up. Ghosts win big." : "Bet on who blows up next, who wins it all, and more."}
            </Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.card, styles.cardShop]} onPress={onOpenAlley} activeOpacity={0.8}>
          <Text style={styles.cardEmoji}>🕯️</Text>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>The Alley shop</Text>
            <Text style={styles.cardLine}>Wire revealers, shields, extra lives, tickets. Spend your FP.</Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </TouchableOpacity>

        {gs.stallRule === "speed" && (
          <Text style={styles.tip}>⚡ Tip: quick passes earn FP. A combo of quick passes earns more.</Text>
        )}

        <TouchableOpacity style={styles.primary} onPress={() => onMove("door")}>
          <Text style={styles.primaryText}>🚪 Head to the door →</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onMove("replay")}>
          <Text style={styles.link}>← Back to the replay</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // 🚪 the door
  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>🚪 THE DOOR</Text>
      <Text style={styles.sub}>
        {alive.length <= 1 ? "The game is over." : "Next round starts when the host opens the door."}
      </Text>
      <Text style={styles.count}>
        {here.length} <Text style={styles.countOf}>of {group.players.length} here</Text>
      </Text>

      <View style={styles.list}>
        {group.players.map((p) => {
          const at = here.includes(p.id) ? "door" : pit.includes(p.id) ? "pit" : "replay";
          return (
            <View key={p.id} style={[styles.row, at === "door" && styles.rowHere]}>
              <Text style={styles.rowName} numberOfLines={1}>
                {p.id === playerId ? "You" : p.name}
                {gs.ghosts.includes(p.id) ? " 👻" : ""}
              </Text>
              <Text style={[styles.rowStatus, at === "door" && styles.rowStatusHere]}>
                {at === "door" ? "✅ at the door" : at === "pit" ? "🛒 at the pit stop" : "👀 watching the replay"}
              </Text>
            </View>
          );
        })}
      </View>

      {gs.stallRule && (
        <Text style={styles.tip}>
          {STALL_RULES[gs.stallRule].emoji} {STALL_RULES[gs.stallRule].name}: {STALL_RULES[gs.stallRule].short.toLowerCase()}.
        </Text>
      )}

      {isHost ? (
        <TouchableOpacity
          style={[styles.primary, !everyoneHere && styles.primaryWarn, starting && styles.dim]}
          onPress={start}
          disabled={starting}
        >
          <Text style={styles.primaryText}>
            {starting ? "Opening…" : everyoneHere ? nextLabel : `Start without ${missing.length} →`}
          </Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.waiting}>
          {everyoneHere ? "Everyone's here. Waiting for the host to open the door…" : "Waiting for everyone to arrive…"}
        </Text>
      )}

      <View style={styles.links}>
        <TouchableOpacity onPress={() => onMove("pitstop")}>
          <Text style={styles.link}>🛒 Pit stop</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onMove("replay")}>
          <Text style={styles.link}>← Replay</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, gap: 12, paddingBottom: 30 },
  title: { color: "#FF4500", fontSize: 22, fontWeight: "900", textAlign: "center", letterSpacing: 2 },
  sub: { color: "#aaa", fontSize: 14, textAlign: "center" },
  fpPill: { alignSelf: "center", backgroundColor: "#2A2306", borderColor: "#FFD700", borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 16 },
  fpText: { color: "#FFD700", fontSize: 15, fontWeight: "900" },
  card: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 16, padding: 18, borderWidth: 1 },
  cardBets: { backgroundColor: "#141A2E", borderColor: "#3B5BDB" },
  cardShop: { backgroundColor: "#2A1A10", borderColor: "#FF8A50" },
  cardEmoji: { fontSize: 34 },
  cardTitle: { color: "#fff", fontSize: 18, fontWeight: "900" },
  cardLine: { color: "#aaa", fontSize: 12, marginTop: 3, lineHeight: 16 },
  chev: { color: "#666", fontSize: 30, fontWeight: "300" },
  flex: { flex: 1 },
  tip: { color: "#888", fontSize: 12, textAlign: "center" },
  primary: { backgroundColor: "#FF4500", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 6 },
  primaryWarn: { backgroundColor: "#8E3A12" },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "900" },
  dim: { opacity: 0.5 },
  link: { color: "#FF8A50", fontSize: 14, fontWeight: "700", textAlign: "center", paddingVertical: 6 },
  links: { flexDirection: "row", justifyContent: "center", gap: 30 },
  count: { color: "#fff", fontSize: 40, fontWeight: "900", textAlign: "center" },
  countOf: { color: "#888", fontSize: 16, fontWeight: "600" },
  list: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#1A1A1A", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, gap: 10 },
  rowHere: { backgroundColor: "#0F2418" },
  rowName: { color: "#fff", fontSize: 15, fontWeight: "700", flex: 1 },
  rowStatus: { color: "#888", fontSize: 12 },
  rowStatusHere: { color: "#7CFF9B" },
  waiting: { color: "#888", fontSize: 14, textAlign: "center", marginTop: 6 },
});
