// 💡 Lights on: the lit room with everyone's balance (red = lost money,
// green = gained), footprints still fading if the Thief walked late, and
// how many people saw the heist. Then the deals open.
//
// 🧤 A Thief who didn't make it home is still standing out in the room, but
// the game doesn't say so. Whoever spots the glove taps it and picks what to
// do, by role: the Police arrests, the Judge convicts or demands money,
// anyone else demands money or tips off the Police.
import { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, useWindowDimensions } from "react-native";
import type { CotGameState, Group } from "../../../shared/types";
import Room from "../components/Room";
import { CT, rupees } from "../theme";
import { useServerNow } from "../../../shared/hooks/useServerNow";
import HostSkip from "../components/HostSkip";
import { padBottom, useBottomInset } from "../../../shared/hooks/useSafeBottom";
import { FLAG_CHOICES, SPOT_REWARD, thiefOf, type FlagChoice } from "../logic/engine";
import { cotFlag } from "../logic/game";
import { haptics } from "../../../shared/haptics";

type Props = { group: Group; gs: CotGameState; playerId: string };

const CHOICE: Record<FlagChoice, { title: string; sub: string }> = {
  arrest: { title: "🚓 Arrest them now", sub: `Caught red-handed: the money goes back and you earn ₹${SPOT_REWARD}.` },
  convict: { title: "⚖️ Convict them now", sub: `Guilty on the spot: the money goes back and you earn ₹${SPOT_REWARD}.` },
  bribe: { title: "🤫 Make them pay", sub: "Keep quiet for now and squeeze them in the deals." },
  tip: { title: "🔎 Tell the Police", sub: "Send the Police their name when the deals open." },
};

export default function CotLightsScreen({ group, gs, playerId }: Props) {
  const { width } = useWindowDimensions();
  const now = useServerNow(80);
  const size = Math.min(width, 430);
  const last = gs.last;
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const nameOf = (id: string) => (id === playerId ? "Your" : `${group.players.find((p) => p.id === id)?.name ?? "Someone"}'s`);
  const plainName = (id: string) => group.players.find((p) => p.id === id)?.name ?? "Someone";
  const secs = Math.max(0, Math.ceil(((gs.phaseEndsAt ?? now) - now) / 1000));
  const witnesses = last?.witnessIds.length ?? 0;
  const deltas: Record<string, number> = {};
  for (const id of gs.seats) deltas[id] = (last?.after[id] ?? 0) - (last?.before[id] ?? 0);
  const changed = gs.seats.filter((id) => deltas[id] !== 0);
  const bottomInset = useBottomInset(); // clear of the phone's bottom bar

  const thief = thiefOf(gs);
  const myRole = gs.roles[playerId];
  const myFlag = (gs.flags ?? []).find((f) => f.by === playerId);
  const canFlag = !!last?.stranded && playerId !== thief && !myFlag && FLAG_CHOICES[myRole]?.length > 0;

  const flag = async (choice: FlagChoice) => {
    setBusy(true);
    setErr(null);
    const r = await cotFlag(group.id, playerId, choice);
    setBusy(false);
    if (!r.success) setErr(r.reason === "stale" ? "Too late: the moment has passed." : r.reason ?? "Try again.");
    else {
      haptics.success();
      setSheet(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: CT.lit }} contentContainerStyle={[styles.content, padBottom(styles.content, bottomInset)]}>
      <Text style={styles.title}>💡 Lights on!</Text>
      <View style={styles.pill}>
        <Text style={styles.pillText}>
          {last?.seen
            ? `👀 ${witnesses} ${witnesses === 1 ? "person" : "people"} saw the heist`
            : "🙈 Nobody saw a thing"}
        </Text>
      </View>
      <View style={{ alignItems: "center" }}>
        <Room
          gs={gs}
          group={group}
          playerId={playerId}
          size={size}
          look="lit"
          now={now}
          balances={last?.after}
          deltas={deltas}
          onPressGlove={canFlag ? () => { haptics.tap(); setSheet(true); } : undefined}
        />
      </View>
      {/* Said every round, so it gives nothing away */}
      <Text style={styles.hint}>{myFlag ? `You made your move: ${CHOICE[myFlag.choice].title.slice(3)}.` : "Spot something out of place? Tap it, fast."}</Text>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>DURING THE OUTAGE</Text>
        {changed.length === 0 ? (
          <Text style={styles.line}>Every bag looks untouched…</Text>
        ) : (
          changed.map((id) => (
            <View key={id} style={styles.row}>
              <Text style={styles.line}>{nameOf(id)} bag</Text>
              <Text style={[styles.amount, { color: deltas[id] < 0 ? CT.litBad : CT.litGood }]}>
                {deltas[id] > 0 ? "+" : "−"}
                {rupees(Math.abs(deltas[id]))}
              </Text>
            </View>
          ))
        )}
      </View>
      <Text style={styles.next}>Deals open in {secs}… Talk it out!</Text>
      <HostSkip group={group} gs={gs} playerId={playerId} label="Open deals now" light />

      <Modal visible={sheet && canFlag} transparent animationType="fade" onRequestClose={() => setSheet(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>🧤 {thief ? plainName(thief) : "Someone"} is out of their seat!</Text>
            <Text style={styles.sheetSub}>Caught with the glove on. What do you do?</Text>
            {(FLAG_CHOICES[myRole] ?? []).map((c) => (
              <TouchableOpacity key={c} style={[styles.choice, (c === "arrest" || c === "convict") && styles.choiceHot]} disabled={busy} onPress={() => flag(c)}>
                <Text style={[styles.choiceTitle, (c === "arrest" || c === "convict") && { color: "#fff" }]}>{CHOICE[c].title}</Text>
                <Text style={[styles.choiceSub, (c === "arrest" || c === "convict") && { color: "#FFE3DD" }]}>{CHOICE[c].sub}</Text>
              </TouchableOpacity>
            ))}
            {err && <Text style={styles.err}>{err}</Text>}
            <TouchableOpacity onPress={() => setSheet(false)} style={styles.cancel}>
              <Text style={styles.cancelText}>Pretend I didn't see</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 52, paddingBottom: 32, gap: 12 },
  title: { color: CT.litText, fontSize: 32, fontWeight: "900", paddingHorizontal: 20 },
  pill: { alignSelf: "flex-start", marginHorizontal: 20, backgroundColor: CT.litText, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 16 },
  pillText: { color: CT.lit, fontSize: 14, fontWeight: "800" },
  hint: { color: CT.litMuted, fontSize: 14, fontWeight: "800", textAlign: "center", paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 16, backgroundColor: CT.litCard, borderColor: CT.litLine, borderWidth: 1, borderRadius: 20, gap: 10 },
  cardLabel: { color: CT.litMuted, fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  line: { color: CT.litText, fontSize: 15, fontWeight: "700" },
  amount: { fontSize: 15, fontWeight: "900" },
  next: { color: CT.litMuted, fontSize: 15, fontWeight: "800", textAlign: "center", marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: "rgba(10,8,20,0.6)", justifyContent: "flex-end" },
  sheet: { backgroundColor: CT.litCard, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34, gap: 10 },
  sheetTitle: { color: CT.litText, fontSize: 21, fontWeight: "900" },
  sheetSub: { color: CT.litMuted, fontSize: 14, fontWeight: "700", marginBottom: 4 },
  choice: { borderRadius: 16, borderWidth: 2, borderColor: CT.litLine, backgroundColor: CT.lit, padding: 14 },
  choiceHot: { backgroundColor: "#C0392B", borderColor: "#C0392B" },
  choiceTitle: { color: CT.litText, fontSize: 17, fontWeight: "900" },
  choiceSub: { color: CT.litMuted, fontSize: 13, marginTop: 2 },
  err: { color: CT.litBad, fontSize: 13, fontWeight: "800", textAlign: "center" },
  cancel: { alignSelf: "center", paddingVertical: 8 },
  cancelText: { color: CT.litMuted, fontSize: 14, fontWeight: "800" },
});
