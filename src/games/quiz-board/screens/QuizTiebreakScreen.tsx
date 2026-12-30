// src/games/quiz-board/screens/QuizTiebreakScreen.tsx
// 🎯 Tie-breaker: the leader finished without a single right answer, so
// they and 2nd place answer multiple-choice questions, first right answer
// wins 1st place. Nobody right → the next one (#2, #3…). Everyone else
// watches. The host can move on if one of them stops answering.
import { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from "react-native";
import { formatRupees } from "../../../shared/quiz";
import type { Group } from "../../../shared/types";
import type { QuizBoardCtx } from "../logic/useQuizBoard";
import { tiebreakPick, tiebreakSkip } from "../logic/game";
import { correctCounts } from "../logic/fairPlay";
import { RetroButton } from "../components";
import { QB, bevel, digitText, displayText } from "../theme";
import { haptics } from "../../../shared/haptics";
import { padBottom, useBottomInset } from "../../../shared/hooks/useSafeBottom";

type Props = { group: Group; playerId: string; ctx: QuizBoardCtx };

const LETTERS = ["A", "B", "C", "D"];

export default function QuizTiebreakScreen({ group, playerId, ctx }: Props) {
  const bottomInset = useBottomInset();
  const { gs, isHost, nameOf } = ctx;
  const tb = gs?.tiebreak;
  const [local, setLocal] = useState<number | undefined>(undefined);
  useEffect(() => setLocal(undefined), [tb?.n]);
  if (!gs || !tb) return <View style={styles.container} />;

  const [leader, second] = tb.players;
  const right = correctCounts(gs.rounds);
  const playing = tb.players.includes(playerId);
  const myPick = tb.picks[playerId] ?? local;
  const other = tb.players.find((id) => id !== playerId);
  const otherWrong = !!other && other in tb.picks;
  const who = (id: string) => (id === playerId ? "You" : nameOf(id));

  const onPick = (i: number) => {
    if (!playing || myPick !== undefined) return;
    setLocal(i);
    haptics.press();
    tiebreakPick(group.id, playerId, i).catch(() => {
      setLocal(undefined);
      Alert.alert("Answer not sent", "Check your connection and tap again.");
    });
  };

  const Contender = ({ id }: { id: string }) => (
    <View style={styles.contender}>
      <Text style={displayText(17)} numberOfLines={1}>
        {who(id)}
      </Text>
      <Text style={digitText(16)}>{formatRupees(gs.money?.[id] ?? 0)}</Text>
      <Text style={styles.small}>
        {right[id] ?? 0} right answer{(right[id] ?? 0) === 1 ? "" : "s"}
      </Text>
      {id in tb.picks && <Text style={styles.wrongTag}>✗ wrong</Text>}
    </View>
  );

  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.marquee}>
          <Text style={displayText(28, QB.gold)}>🎯 Tie-breaker #{tb.n}</Text>
          <Text style={[styles.why]}>
            {who(leader)} {leader === playerId ? "have" : "has"} the most money but no right answers all game.
            First right answer takes 1st place.
          </Text>
        </View>

        <View style={styles.vsRow}>
          <Contender id={leader} />
          <Text style={displayText(18, QB.dim)}>vs</Text>
          <Contender id={second} />
        </View>

        {tb.last && (
          <Text style={styles.note}>
            Nobody got #{tb.last.n}. The answer was {tb.last.answer}.
          </Text>
        )}

        <View style={styles.card}>
          <Text style={[displayText(tb.prompt.length > 90 ? 19 : 23), styles.center]}>{tb.prompt}</Text>
        </View>

        <View style={styles.options}>
          {tb.options.map((o, i) => {
            const mine = myPick === i;
            return (
              <TouchableOpacity
                key={i}
                disabled={!playing || myPick !== undefined}
                onPress={() => onPick(i)}
                style={[
                  styles.option,
                  mine && styles.optionWrong,
                  !playing && styles.watch,
                  playing && myPick !== undefined && !mine && styles.dim,
                ]}
              >
                <Text style={digitText(18)}>{LETTERS[i]}</Text>
                <Text style={[displayText(16), styles.flex]}>{o.text}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.note}>
          {!playing
            ? `Only ${nameOf(leader)} and ${nameOf(second)} answer. Watch closely.`
            : myPick !== undefined
              ? otherWrong
                ? "Both wrong. Next question coming…"
                : `Not that one. Hoping ${nameOf(other ?? "")} misses too…`
              : otherWrong
                ? `${nameOf(other ?? "")} got it wrong. Your chance!`
                : "One answer each. First right answer wins."}
        </Text>
      </ScrollView>

      {isHost && (
        <View style={styles.footer}>
          <RetroButton
            label="Next question ⏭"
            variant="ghost"
            onPress={() =>
              Alert.alert(
                "Skip this question?",
                "Use this if one of them isn't answering. Nobody wins it, and a new question comes up.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Skip", onPress: () => tiebreakSkip(group.id, playerId, tb.n) },
                ],
              )
            }
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: QB.bg, paddingTop: 48 },
  scroll: { padding: 16, gap: 12, paddingBottom: 30 },
  marquee: { alignItems: "center", paddingVertical: 14, paddingHorizontal: 12, gap: 6, backgroundColor: QB.tile, ...bevel, borderWidth: 4 },
  why: { color: QB.white, fontSize: 13, textAlign: "center", lineHeight: 18 },
  vsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  contender: { flex: 1, alignItems: "center", gap: 2, padding: 10, backgroundColor: QB.panel },
  small: { color: QB.dim, fontSize: 11 },
  wrongTag: { color: QB.red, fontSize: 12, fontWeight: "bold" },
  card: { backgroundColor: QB.tile, minHeight: 140, justifyContent: "center", padding: 16, ...bevel, borderWidth: 5 },
  center: { textAlign: "center" },
  options: { gap: 8 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, backgroundColor: QB.panel, ...bevel },
  optionWrong: { backgroundColor: QB.redDark },
  watch: { opacity: 0.85 },
  dim: { opacity: 0.5 },
  flex: { flex: 1 },
  note: { color: QB.dim, fontSize: 13, textAlign: "center" },
  footer: { padding: 16, paddingBottom: 20, borderTopWidth: 2, borderTopColor: QB.tileDark },
});
