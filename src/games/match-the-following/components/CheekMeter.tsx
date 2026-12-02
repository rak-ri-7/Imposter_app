// src/games/match-the-following/components/CheekMeter.tsx
// 🌶️ How cheeky? Shown under the Cheeky deck only. "Cheeky" keeps it
// friendly; "No filter" also deals the bold ones (exes, crushes, secrets).
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { MtfDeck } from "../../../shared/types";
import { MF } from "../theme";

const LEVELS: { id: MtfDeck; title: string; sub: string }[] = [
  { id: "cheeky", title: "😏 Cheeky", sub: "Teasing, nothing too personal" },
  { id: "nofilter", title: "🌶️ No filter", sub: "Exes, crushes and secrets. Close friends only" },
];

type Props = { deck: MtfDeck; onPick: (d: MtfDeck) => void; disabled?: boolean };

/** True for both cheeky levels. */
export const isCheeky = (d: MtfDeck) => d === "cheeky" || d === "nofilter";

export default function CheekMeter({ deck, onPick, disabled }: Props) {
  if (!isCheeky(deck)) return null;
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>HOW CHEEKY?</Text>
      <View style={styles.row}>
        {LEVELS.map((l) => {
          const on = deck === l.id;
          return (
            <TouchableOpacity
              key={l.id}
              style={[styles.pill, on && (l.id === "nofilter" ? styles.hotOn : styles.on)]}
              onPress={() => onPick(l.id)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.title, on && { color: l.id === "nofilter" ? "#fff" : MF.ink }]}>{l.title}</Text>
              <Text style={[styles.sub, on && l.id === "nofilter" && { color: "#FFE3DD" }]}>{l.sub}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 2, marginLeft: 14, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: MF.cardLine, gap: 6 },
  label: { color: MF.muted, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  row: { flexDirection: "row", gap: 8 },
  pill: { flex: 1, backgroundColor: MF.card, borderRadius: 12, borderWidth: 2, borderColor: MF.cardLine, padding: 10 },
  on: { borderColor: MF.ink, backgroundColor: "#EEF2FF" },
  hotOn: { borderColor: "#C0392B", backgroundColor: "#C0392B" },
  title: { color: MF.pencil, fontSize: 15, fontWeight: "900" },
  sub: { color: MF.muted, fontSize: 11, marginTop: 2 },
});
