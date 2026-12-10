// src/games/match-the-following/components/ModePick.tsx
// ⌨️ Type, ✍️ Write or 🎨 Draw: how everyone answers, for the whole game.
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { MtfMode } from "../../../shared/types";
import { MF } from "../theme";

const MODES: { id: MtfMode; title: string; sub: string }[] = [
  { id: "type", title: "⌨️ Type", sub: "Spelling and emojis are clues" },
  { id: "write", title: "✍️ Write", sub: "By hand. Handwriting is a clue" },
  { id: "draw", title: "🎨 Draw", sub: "Draw the prompt. Pure chaos" },
];

type Props = { mode: MtfMode; onPick: (m: MtfMode) => void; disabled?: boolean };

export default function ModePick({ mode, onPick, disabled }: Props) {
  return (
    <View style={styles.row}>
      {MODES.map((m) => {
        const on = mode === m.id;
        return (
          <TouchableOpacity
            key={m.id}
            style={[styles.tile, on && styles.on]}
            onPress={() => onPick(m.id)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.title, on && { color: MF.ink }]}>{m.title}</Text>
            <Text style={styles.sub}>{m.sub}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  tile: { flex: 1, backgroundColor: MF.card, borderRadius: 12, borderWidth: 2, borderColor: MF.cardLine, padding: 10 },
  on: { borderColor: MF.ink, backgroundColor: "#EEF2FF" },
  title: { color: MF.pencil, fontSize: 15, fontWeight: "900" },
  sub: { color: MF.muted, fontSize: 12, marginTop: 2 },
});
