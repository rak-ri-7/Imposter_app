// 👻 For a player who's out of cards (or watching from the start): every
// card still in play, live. While the caller picks, everyone's top card;
// once a stat is called, each card's number on it, with the leader marked.
// In a Gold Defence, just the two cards in it. Spectators can see what the
// players can't, hence the "no hints" note.
import { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import type { ClashGameState, Group } from "../../../shared/types";
import { cardById, statByKey } from "../data/decks";
import { formatStat } from "../data/types";
import { MiniCard } from "./ClashCardView";
import { CC } from "../theme";

type Props = { group: Group; gs: ClashGameState; playerId: string };

type Seat = { id: string; cardId: string; note?: string };

const seatsOf = (gs: ClashGameState): Seat[] => {
  const d = gs.defence;
  const inDefence = gs.phase === "defending" || (gs.phase === "answering" && gs.called?.stage === "defence");
  if (inDefence && d) {
    return [
      { id: d.defenderId, cardId: d.goldCard, note: "★ defending" },
      { id: d.challengerId, cardId: d.challengerCard, note: "challenger" },
    ];
  }
  const folder = gs.fold?.round === gs.round ? gs.fold.folderId : undefined;
  return Object.entries(gs.piles)
    .filter(([, pile]) => pile.length > 0)
    .map(([id, pile]) => ({ id, cardId: pile[0], note: id === folder ? "🏳️ folded" : undefined }));
};

export default function SpectatorView({ group, gs, playerId }: Props) {
  const [gridW, setGridW] = useState(0);
  const seats = seatsOf(gs);
  const nameOf = (id: string) => group.players.find((p) => p.id === id)?.name ?? "Someone";
  const out = gs.piles[playerId] !== undefined;

  const c = gs.phase === "answering" ? gs.called : undefined;
  const stat = c ? statByKey(gs.deck, c.statKey) : undefined;
  const valueOf = (s: Seat) => (stat ? cardById(s.cardId)?.stats[stat.key] : undefined);
  const counted = seats.filter((s) => !s.note?.startsWith("🏳️"));
  const best = stat ? Math.max(...counted.map((s) => valueOf(s) ?? -Infinity)) : undefined;
  const leaders = stat ? counted.filter((s) => valueOf(s) === best) : [];

  // Up to 4 cards two to a row, more three to a row, sized to the space there is.
  const cols = seats.length <= 4 ? 2 : 3;
  const cardW = gridW ? Math.floor(Math.min(gridW / cols - 10, cols === 2 ? 170 : 140)) : 0;

  const head =
    gs.phase === "calling"
      ? `📣 ${nameOf(gs.callerId)} is picking a stat`
      : gs.phase === "defending"
        ? `★ Gold Defence: ${nameOf(gs.defence?.defenderId ?? "")} picks a stat`
        : stat
          ? `${stat.emoji} ${stat.label}${leaders.length === 1 ? ` · ${nameOf(leaders[0].id)} is ahead` : leaders.length > 1 ? " · it's a tie so far" : ""}`
          : "";

  return (
    <View style={styles.box}>
      <Text style={styles.title}>{out ? "👻 You're out · spectating" : "👀 Spectating"}</Text>
      <Text style={styles.hush}>You can see everyone's cards. No hints! 🤫</Text>
      {!!head && <Text style={styles.head}>{head}</Text>}
      <View style={styles.grid} onLayout={(e) => setGridW(e.nativeEvent.layout.width)}>
        {cardW > 0 && seats.map((s) => {
          const card = cardById(s.cardId);
          if (!card) return null;
          const v = valueOf(s);
          const label = `${nameOf(s.id)}${s.id === gs.callerId && gs.phase === "calling" ? " 📣" : ""}${s.note ? ` · ${s.note}` : ""}`;
          return (
            <View key={s.id} style={{ width: cardW }}>
              <MiniCard
                card={card}
                deck={gs.deck}
                width={cardW}
                label={label}
                value={stat && v !== undefined ? formatStat(stat, v) : "…"}
                win={!!stat && leaders.some((l) => l.id === s.id) && leaders.length === 1}
                gold={!!gs.gold?.[s.cardId]}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: CC.panel,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: CC.line,
    padding: 12,
    gap: 8,
  },
  title: { color: CC.text, fontSize: 17, fontWeight: "900", textAlign: "center" },
  hush: { color: CC.textMuted, fontSize: 12, textAlign: "center", marginTop: -4 },
  head: { color: CC.gold, fontSize: 14, fontWeight: "800", textAlign: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" },
});
