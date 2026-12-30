// ⚔️ Trial by combat: the accused takes on one accuser in a showdown
// (reflex standoff, wire bluff or Name 3: no quiz). The loser takes the
// life hit; the host then goes back to the replay.
import { useEffect, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Group, BombGameState } from "../../../../shared/types";
import { closeTrialByCombat } from "../../logic/timer/duelFastestFinger";
import { startTbcShowdown } from "../../logic/timer/showdown";
import { awayAmong } from "../../logic/timer/showdownPresence";
import ShowdownPanel from "./ShowdownPanel";
import { padBottom, useBottomInset } from "../../../../shared/hooks/useSafeBottom";

type Props = { group: Group; playerId: string };

export default function BombTbcDuelScreen({ group, playerId }: Props) {
  const bottomInset = useBottomInset();
  const gameState = group.gameState as BombGameState;
  const isHost = group.hostId === playerId;
  const challenge = gameState.tbcChallenge;
  const accusedId = challenge?.accusedId ?? "";
  const opponentId = challenge?.opponentId ?? "";
  const tbcLoserId = gameState.tbcLoserId;
  const showdown = gameState.showdown;
  const startedRef = useRef(false);
  const nameOf = (id: string) => group.players.find((p) => p.id === id)?.name ?? "Someone";

  // Host, once: set up the showdown for a fresh challenge.
  useEffect(() => {
    if (!isHost || !challenge || showdown || tbcLoserId || startedRef.current) return;
    startedRef.current = true;
    awayAmong(group.id, group.players.map((p) => p.id), playerId)
      .then((away) => startTbcShowdown(group.id, away))
      .finally(() => {
        startedRef.current = false;
      });
  }, [isHost, !!challenge, !!showdown, tbcLoserId]);

  // ── Decided: the penalty has landed ──
  if (tbcLoserId) {
    const winnerId = tbcLoserId === accusedId ? opponentId : accusedId;
    const iLost = tbcLoserId === playerId;
    const iWon = winnerId === playerId;
    return (
      <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
        <Text style={styles.banner}>⚔️ TRIAL BY COMBAT — DECIDED</Text>
        <Text style={styles.resultEmoji}>{iLost ? "💥" : iWon ? "🏆" : "⚔️"}</Text>
        <Text style={styles.resultTitle}>
          {iLost ? "You lost the showdown!" : iWon ? "You won the showdown!" : `${nameOf(winnerId)} defeated ${nameOf(tbcLoserId)}`}
        </Text>
        <Text style={styles.resultSub}>
          {iLost ? "That cost you a life." : iWon ? `${nameOf(tbcLoserId)} pays the price instead.` : `${nameOf(tbcLoserId)} takes the life hit.`}
        </Text>
        {showdown?.reason ? <Text style={styles.reason}>{showdown.reason}</Text> : null}
        {isHost ? (
          <TouchableOpacity style={styles.continueBtn} onPress={() => closeTrialByCombat(group.id)}>
            <Text style={styles.continueText}>Back to Replay →</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.waiting}>Waiting for host to continue...</Text>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <Text style={styles.banner}>⚔️ TRIAL BY COMBAT</Text>
      <Text style={styles.sub}>
        {nameOf(accusedId)} challenged {nameOf(opponentId)}. Loser takes the hit.
      </Text>
      {showdown && showdown.context === "tbc" ? (
        <ShowdownPanel group={group} playerId={playerId} showdown={showdown} loserLine="takes the life hit." />
      ) : (
        <Text style={styles.waiting}>Setting up the showdown…</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0D0D0D", paddingTop: 12, paddingHorizontal: 8, alignItems: "center" },
  banner: { color: "#FF4500", fontSize: 13, fontWeight: "900", letterSpacing: 2, marginTop: 8 },
  sub: { color: "#aaa", fontSize: 13, textAlign: "center", marginTop: 6, paddingHorizontal: 16 },
  resultEmoji: { fontSize: 72, marginTop: 30 },
  resultTitle: { color: "#fff", fontSize: 24, fontWeight: "900", textAlign: "center", marginTop: 10 },
  resultSub: { color: "#aaa", fontSize: 15, textAlign: "center", marginTop: 6 },
  reason: { color: "#FFD60A", fontSize: 13, textAlign: "center", marginTop: 10, paddingHorizontal: 20 },
  continueBtn: { marginTop: 30, backgroundColor: "#FF4500", borderRadius: 14, paddingVertical: 16, paddingHorizontal: 30 },
  continueText: { color: "#fff", fontSize: 16, fontWeight: "900" },
  waiting: { color: "#888", fontSize: 14, marginTop: 30, textAlign: "center" },
});
