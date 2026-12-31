// src/games/money-laundromat/components.tsx
import { ReactNode } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ViewStyle, StyleProp } from "react-native";
import type { Group, MlGameState } from "../../shared/types";
import { ML, SEAT_COLORS, display, semi, typed, rupees } from "./theme";
import * as R from "./logic/rules";

export const seatColor = (gs: MlGameState, id: string) => SEAT_COLORS[Math.max(0, gs.order.indexOf(id)) % SEAT_COLORS.length];

export function Dot({ gs, group, id, size = 28 }: { gs: MlGameState; group: Group; id: string; size?: number }) {
  const name = group.players.find((p) => p.id === id)?.name ?? "?";
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: seatColor(gs, id), alignItems: "center", justifyContent: "center" }}>
      <Text style={display(size * 0.46, ML.ink)}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

// Everyone's money across the top. Wash Cycle shows white (score) and black
// (left to bid); Lowest Bid shows only white.
export function PlayerStrip({ gs, group, playerId, highlight }: { gs: MlGameState; group: Group; playerId: string; highlight?: string | null }) {
  const wash = gs.mode === "wash";
  const ids = gs.order.filter((id) => group.players.some((p) => p.id === id));
  return (
    <View style={styles.strip}>
      {ids.map((id) => {
        const me = id === playerId;
        const name = me ? "You" : group.players.find((p) => p.id === id)?.name ?? "?";
        return (
          <View key={id} style={[styles.chip, me && styles.chipMine, highlight === id && styles.chipLit]}>
            <Dot gs={gs} group={group} id={id} size={24} />
            <Text style={semi(12)} numberOfLines={1}>{name}</Text>
            <View style={styles.white}><Text style={semi(11, ML.ink)}>{rupees(gs.white[id] ?? 0)}</Text></View>
            {wash && <View style={styles.black}><Text style={semi(11, "#E7E7E7")}>{rupees(gs.black[id] ?? 0)}</Text></View>}
            {R.usesPasses(gs) && (
              <View style={[styles.passes, R.passesOf(gs, id) <= 1 && styles.passesLow]}>
                <Text style={semi(11, R.passesOf(gs, id) <= 1 ? "#FFF" : ML.ink)}>🎟️ {R.passesOf(gs, id)}</Text>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function MoneyKey() {
  return (
    <View style={styles.key}>
      <View style={styles.keyItem}><View style={[styles.swatch, { backgroundColor: ML.machine }]} /><Text style={semi(11, ML.muted)}>White money: your score</Text></View>
      <View style={styles.keyItem}><View style={[styles.swatch, { backgroundColor: ML.black, borderColor: "#5d6e6c", borderWidth: 1 }]} /><Text style={semi(11, ML.muted)}>Black money: left to bid</Text></View>
    </View>
  );
}

export function Btn({ label, onPress, kind = "soap", disabled, style }: { label: string; onPress: () => void; kind?: "soap" | "plain" | "ghost"; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const k = kind === "soap" ? styles.soap : kind === "plain" ? styles.plain : styles.ghost;
  return (
    <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress} activeOpacity={0.8} style={[styles.btn, k, disabled && { opacity: 0.45 }, style]}>
      <Text style={kind === "soap" ? display(17, ML.soapInk) : semi(15)}>{label}</Text>
    </TouchableOpacity>
  );
}

// A round countdown: `left` of `total` milliseconds.
export function Countdown({ left, total, size = 64, color = ML.soap }: { left: number; total: number; size?: number; color?: string }) {
  const secs = Math.max(0, Math.ceil(left / 1000));
  const frac = Math.max(0, Math.min(1, left / Math.max(1, total)));
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 5, borderColor: frac > 0.25 ? color : ML.raidEdge, backgroundColor: ML.panel, alignItems: "center", justifyContent: "center" }}>
      <Text style={display(size * 0.36)}>{secs}</Text>
    </View>
  );
}

// The question, as a cream card (Wash Cycle) or a typed tender notice (Lowest Bid).
export function QuestionCard({ gs, category, children, stamp }: { gs: MlGameState; category: string; children?: ReactNode; stamp?: string }) {
  const cur = gs.current!;
  if (gs.mode === "tender") {
    return (
      <View style={styles.paper}>
        <View style={styles.paperHead}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={typed(12, ML.paperInk, true)}>TENDER NOTICE · {category.toUpperCase()}</Text>
            <Text style={typed(12)}>Contract value <Text style={typed(12, ML.paperInk, true)}>{rupees(cur.value)}</Text></Text>
          </View>
          {!!stamp && <View style={styles.stamp}><Text style={display(12, ML.stamp)}>{stamp}</Text></View>}
        </View>
        <Text style={typed(17, ML.paperInk, true)}>{cur.prompt}</Text>
        {children}
      </View>
    );
  }
  return (
    <View style={styles.cream}>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <View style={styles.catPill}><Text style={semi(12)}>{category}</Text></View>
        <View style={styles.valuePill}><Text style={display(12, ML.ink)}>{rupees(cur.value)} machine</Text></View>
        {!!stamp && <Text style={semi(12, ML.usedInk)}>{stamp}</Text>}
      </View>
      <Text style={semi(18, ML.ink)}>{cur.prompt}</Text>
      {children}
    </View>
  );
}

// One option row. state: open (tappable), knocked (ruled out), right, idle.
export function Option({ gs, index, text, state, note, onPress }: { gs: MlGameState; index: number; text: string; state: "open" | "idle" | "knocked" | "right"; note?: string; onPress?: () => void }) {
  const tender = gs.mode === "tender";
  const letter = "ABCD"[index] ?? "?";
  const bg = state === "knocked" ? (tender ? "#E7D3C3" : ML.unsoldDoor) : state === "right" ? "#CDEBD6" : state === "open" ? (tender ? "#FFFDF4" : "#FFFFFF") : tender ? "transparent" : "#E3E8E5";
  const ink = state === "knocked" ? ML.unsoldInk : tender ? ML.paperInk : ML.ink;
  const txt = tender ? typed(15, ink, state === "right") : semi(15, ink);
  const body = (
    <View style={[styles.option, { backgroundColor: bg, borderColor: state === "open" ? (tender ? ML.paperInk : "#B8C4BF") : state === "right" ? ML.green : "transparent" }, tender && { borderRadius: 6 }]}>
      <Text style={[txt, { flex: 1 }, state === "knocked" && { textDecorationLine: "line-through" }]}>{letter} · {text}</Text>
      {!!note && <Text style={tender ? typed(11, ink, true) : semi(11, ink)}>{note}</Text>}
    </View>
  );
  if (state !== "open" || !onPress) return body;
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${letter}: ${text}`} onPress={onPress} activeOpacity={0.75}>
      {body}
    </TouchableOpacity>
  );
}

export function Banner({ tone, title, line }: { tone: "raid" | "botch" | "win" | "info"; title: string; line?: string }) {
  const c =
    tone === "raid" ? { bg: ML.raid, edge: ML.raidEdge, sub: ML.raidText } :
    tone === "botch" ? { bg: ML.botch, edge: ML.botchEdge, sub: ML.botchText } :
    tone === "win" ? { bg: ML.win, edge: ML.winEdge, sub: "#CDEBD6" } :
    { bg: ML.panel, edge: ML.edge, sub: ML.muted };
  return (
    <View style={[styles.banner, { backgroundColor: c.bg, borderColor: c.edge }]}>
      <Text style={display(16)}>{title}</Text>
      {!!line && <Text style={semi(13, c.sub)}>{line}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexGrow: 1, flexBasis: "22%", minWidth: 76, backgroundColor: ML.card, borderRadius: 12, borderWidth: 2, borderColor: ML.card, paddingVertical: 7, paddingHorizontal: 5, alignItems: "center", gap: 4 },
  chipMine: { backgroundColor: ML.cardMine, borderColor: ML.mine },
  chipLit: { borderColor: ML.soap },
  white: { alignSelf: "stretch", backgroundColor: ML.machine, borderRadius: 6, alignItems: "center", paddingVertical: 2 },
  black: { alignSelf: "stretch", backgroundColor: ML.black, borderColor: ML.blackEdge, borderWidth: 1, borderRadius: 6, alignItems: "center", paddingVertical: 2 },
  passes: { alignSelf: "stretch", backgroundColor: "#FFF3C4", borderColor: "#D9B44A", borderWidth: 1, borderRadius: 6, alignItems: "center", paddingVertical: 2 },
  passesLow: { backgroundColor: "#D64545", borderColor: "#9E2B2B" },
  key: { flexDirection: "row", justifyContent: "center", gap: 14 },
  keyItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  btn: { borderRadius: 14, paddingVertical: 13, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", minHeight: 48 },
  soap: { backgroundColor: ML.soap, borderBottomWidth: 4, borderBottomColor: ML.soapDark },
  plain: { backgroundColor: ML.raised },
  ghost: { borderWidth: 2, borderColor: ML.edge },
  cream: { backgroundColor: ML.machine, borderRadius: 16, padding: 14, gap: 10, borderBottomWidth: 4, borderBottomColor: ML.machineShadow },
  catPill: { backgroundColor: ML.header, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 9 },
  valuePill: { backgroundColor: "#E3E8E5", borderRadius: 8, paddingVertical: 4, paddingHorizontal: 9 },
  paper: { backgroundColor: ML.paper, borderRadius: 6, padding: 14, gap: 10, borderBottomWidth: 4, borderBottomColor: ML.paperShadow },
  paperHead: { flexDirection: "row", alignItems: "flex-start", borderBottomWidth: 2, borderBottomColor: ML.paperInk, paddingBottom: 8, gap: 8 },
  stamp: { borderWidth: 3, borderColor: ML.stamp, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 1, transform: [{ rotate: "6deg" }] },
  option: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 2, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, minHeight: 46 },
  banner: { borderWidth: 2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
});
