// ⏭ The host's "skip" button for a timed phase. Tap once to arm it, tap
// again within 3 s to skip (so a stray tap doesn't cut anyone off).
// Only the host sees it; everyone else just sees the phase move on.
import { useEffect, useState } from "react";
import { Text, TouchableOpacity, StyleSheet, StyleProp, ViewStyle } from "react-native";
import type { CotGameState, Group } from "../../../shared/types";
import { canHostSkip } from "../logic/engine";
import { cotHostSkip } from "../logic/game";
import { CT } from "../theme";

type Props = {
  group: Group;
  gs: CotGameState;
  playerId: string;
  label?: string;   // e.g. "Skip speaker"
  armed?: string;   // what the second tap does, e.g. "Tap again: no arrest"
  light?: boolean;  // on the lit (cream) screen
  style?: StyleProp<ViewStyle>;
};

const ARM_MS = 3000;

export default function HostSkip({ group, gs, playerId, label = "Skip", armed, light, style }: Props) {
  const [armedAt, setArmedAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const isArmed = armedAt > 0;

  // Disarm after a moment, and whenever the phase moves on.
  useEffect(() => {
    if (!isArmed) return;
    const t = setTimeout(() => setArmedAt(0), ARM_MS);
    return () => clearTimeout(t);
  }, [armedAt]);
  useEffect(() => setArmedAt(0), [gs.seq]);

  if (group.hostId !== playerId || !canHostSkip(gs)) return null;

  const onPress = async () => {
    if (busy) return;
    if (!isArmed) return setArmedAt(Date.now());
    setBusy(true);
    try {
      await cotHostSkip(group.id, playerId, gs.seq);
    } finally {
      setBusy(false);
      setArmedAt(0);
    }
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={isArmed ? "Tap again to skip" : `${label} (host)`}
      style={[styles.pill, light && styles.pillLight, isArmed && styles.pillArmed, busy && styles.dim, style]}
    >
      <Text style={[styles.text, light && styles.textLight, isArmed && styles.textArmed]}>
        {isArmed ? armed ?? "Tap again to skip" : `⏭ ${label}`}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "center",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: CT.line,
    backgroundColor: CT.panel,
  },
  pillLight: { backgroundColor: CT.litCard, borderColor: CT.litLine },
  pillArmed: { backgroundColor: CT.gold, borderColor: CT.gold },
  text: { color: CT.textMuted, fontSize: 13, fontWeight: "800" },
  textLight: { color: CT.litMuted },
  textArmed: { color: CT.ink },
  dim: { opacity: 0.5 },
});
