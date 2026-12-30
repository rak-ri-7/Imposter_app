// ⚡ / 🔥 The anti-stall rule, live on the play screen.
//  ⚡ Pass Speed: the holder sees what passing right now pays (or costs);
//     everyone sees the combo.
//  🔥 Heat Meter: the holder's heat bar; everyone sees how hot they are.
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import type { BombGameState } from "../../../../shared/types";
import { HEAT_MAX_MS, heatPct, speedPreview } from "../../logic/timer/stallRules";
import { allowanceFor } from "../../data/prompts";
import { getServerNow } from "../../../../shared/firebase/time";

type Props = {
  gameState: BombGameState;
  playerId: string;
  isHolder: boolean;
  fuseRunning: boolean;      // the holder's stopwatch is running
  readHoldMs: () => number;  // the holder's own stopwatch
  nameOf: (id: string) => string;
};

export default function StallMeter({ gameState, playerId, isHolder, fuseRunning, readHoldMs, nameOf }: Props) {
  const rule = gameState.stallRule;
  const live = !!rule && gameState.phase === "playing" && !gameState.duelRound && gameState.personalityEffect !== "auction";
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(id);
  }, [live]);
  if (!live) return null;

  if (rule === "speed") {
    const combo = gameState.combo ?? 0;
    if (!isHolder) {
      return combo > 1 ? (
        <View style={styles.box}>
          <Text style={styles.comboText}>⚡ Combo x{combo} · keep it moving!</Text>
        </View>
      ) : null;
    }
    const allowance = allowanceFor(gameState.instructionIds?.[playerId]);
    const p = speedPreview(readHoldMs(), combo, allowance);
    return (
      <View style={[styles.box, p.quick ? styles.boxGood : styles.boxBad]}>
        <Text style={[styles.big, { color: p.quick ? "#7CFF9B" : "#FF6B6B" }]}>
          {p.quick ? `⚡ Pass now: +${p.amount} FP` : `🐢 Passing now costs ${Math.abs(p.amount)} FP`}
        </Text>
        {p.quick && <TaskBar left={p.msLeft} total={allowance} />}
        <Text style={styles.small}>
          {p.quick
            ? `⏱ ${(p.msLeft / 1000).toFixed(1)}s task time left${p.clean ? " · clean bonus +1" : ""}${combo > 0 ? ` · combo x${combo + 1}` : ""}`
            : fuseRunning
              ? "Task time's up: −2 FP every second you keep holding"
              : "fuse paused"}
        </Text>
      </View>
    );
  }

  // 🔥 Heat
  const h = gameState.heat;
  if (!h || h.holderId !== gameState.currentHolderId) return null;
  const now = gameState.isPaused && gameState.pausedAt ? gameState.pausedAt : getServerNow();
  const grace = h.graceMs ?? 0;
  const held = isHolder ? readHoldMs() : Math.max(0, now - h.since);
  const graceLeft = Math.max(0, grace - held);
  const ms = h.base + Math.max(0, held - grace);
  const pct = heatPct(Math.min(ms, HEAT_MAX_MS));
  const color = pct >= 80 ? "#FF3B30" : pct >= 50 ? "#FF9500" : "#FFD60A";
  return (
    <View style={[styles.box, isHolder && pct >= 80 && styles.boxBad]}>
      <Text style={[styles.heatLabel, { color }]}>
        🔥 {isHolder ? "Your heat" : `${nameOf(h.holderId)}'s heat`} · {pct}%
        {isHolder && pct >= 80 ? "  PASS IT!" : ""}
      </Text>
      {graceLeft > 0 && <TaskBar left={graceLeft} total={grace} />}
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
      {(graceLeft > 0 || isHolder) && (
        <Text style={styles.small}>
          {graceLeft > 0
            ? `⏱ ${(graceLeft / 1000).toFixed(1)}s task time: no heat yet`
            : h.base > 0 && pct < 80
              ? "Still warm from your last hold"
              : "Heating up: pass it!"}
        </Text>
      )}
    </View>
  );
}

// ⏱ The card's task time, draining.
function TaskBar({ left, total }: { left: number; total: number }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, (left / total) * 100)) : 0;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: "#34C759" }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignSelf: "stretch",
    marginHorizontal: 16,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#1A1A1A",
    borderWidth: 1,
    borderColor: "#333",
    gap: 4,
  },
  boxGood: { borderColor: "#2E7D4F", backgroundColor: "#0F2418" },
  boxBad: { borderColor: "#8E1B24", backgroundColor: "#2A0E10" },
  big: { fontSize: 16, fontWeight: "900", textAlign: "center" },
  small: { color: "#999", fontSize: 11, textAlign: "center" },
  comboText: { color: "#FFD60A", fontSize: 13, fontWeight: "800", textAlign: "center" },
  heatLabel: { fontSize: 13, fontWeight: "900" },
  track: { height: 8, borderRadius: 4, backgroundColor: "#333", overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
});
