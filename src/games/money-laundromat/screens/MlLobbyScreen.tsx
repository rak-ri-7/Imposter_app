// src/games/money-laundromat/screens/MlLobbyScreen.tsx
import { useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { QUIZ_CATEGORIES } from "../../../shared/quiz";
import type { QuizCategory } from "../../../shared/quiz";
import type { Group, MlAnswerMode, MlMode, QuizBoardSize } from "../../../shared/types";
import HowToPlay from "../../../shared/components/HowToPlay";
import { padBottom, useBottomInset } from "../../../shared/hooks/useSafeBottom";
import { BOARD_SIZES, randomCategories } from "../logic/board";
import { startMl } from "../logic/game";
import * as R from "../logic/rules";
import { Btn } from "../components";
import { ML, display, semi, rupees } from "../theme";

type Props = { group: Group; playerId: string };

const rulesFor = (start: number, passes: number): Record<MlMode, string[]> => ({
  wash: [
    `Everyone starts with ${rupees(start)} of black money. It's only for bidding, and there are no top-ups.`,
    "Pick a machine: its question shows on every phone. Bids start at the machine's value and go up in steps.",
    "One raise can add at most half the machine's value: no jumping straight to the top.",
    `You can go past ${R.WASH_CAP_TIMES}× the machine (your phone asks first), as far as your black money goes. Big risk, big wash.`,
    "Highest bid answers. Winning the bid spends it, right or wrong.",
    "Right: it comes back as white money, your score. Wrong: it's seized, and the next highest bidder has a go.",
    "Two misses (or no bids) and the machine goes unsold.",
    "When nobody can afford a machine that's left, it's closing time.",
    "Leftover black money is worth nothing at the end. Most white money wins.",
  ],
  tender: [
    `Everyone starts with ${passes} tender passes.`,
    "Pick a machine: its question shows on every phone. Its value is the most it pays.",
    `Bid the price down in steps, fast: bidding runs ${R.TENDER_BID_MS / 1000} seconds and new bids don't add time. Nobody can go under ${Math.round(R.TENDER_FLOOR_SHARE * 100)}% of the machine.`,
    "Lowest bid answers, and hands in a tender pass to do it.",
    "Right: you're paid your bid and keep your pass. Wrong: the pass is gone, and the next lowest bidder has a go.",
    "No passes left, no bidding. Two misses (or no bids) and the machine goes unsold.",
    "When nobody has a pass left, it's closing time. Most money at the end wins.",
  ],
});

export default function MlLobbyScreen({ group, playerId }: Props) {
  const bottomInset = useBottomInset();
  const isHost = group.hostId === playerId;
  const [mode, setMode] = useState<MlMode>("wash");
  const [answerMode, setAnswerMode] = useState<MlAnswerMode>("options");
  const [size, setSize] = useState<QuizBoardSize>("quick");
  const [cats, setCats] = useState<QuizCategory[]>(() => randomCategories(BOARD_SIZES.quick.categories));
  const [starting, setStarting] = useState(false);

  const chooseSize = (next: QuizBoardSize) => {
    setSize(next);
    setCats(randomCategories(BOARD_SIZES[next].categories));
  };

  const start = async () => {
    if (group.players.length < 2) return Alert.alert("Need at least 2 players!");
    setStarting(true);
    try {
      await startMl(group, { mode, answerMode, size, categories: cats });
    } catch (e) {
      console.error(e);
      Alert.alert("Couldn't fill the machines", String((e as Error)?.message ?? e));
      setStarting(false);
    }
  };

  const show = BOARD_SIZES[size];
  const boardTotal = show.rows.reduce((n, r) => n + r.value, 0) * show.categories;
  const RULES = rulesFor(R.startingBlack(boardTotal, Math.max(2, group.players.length)), R.startingPasses(size, group.players.length));
  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={{ alignItems: "center", gap: 4 }}>
          <Text style={display(34, ML.soap)}>Money Laundromat</Text>
          <Text style={semi(13, ML.muted)}>Bid for the right to answer</Text>
        </View>

        <HowToPlay
          game="money-laundromat"
          center
          details={RULES[mode]}
          detailsTitle={mode === "wash" ? "WASH CYCLE" : "LOWEST BID"}
          theme={{ text: ML.text, muted: ML.muted, accent: ML.soap, sheet: ML.bg, panel: ML.panel, sheetText: ML.text, sheetMuted: ML.muted }}
        />

        {isHost ? (
          <>
            <Text style={styles.label}>MODE</Text>
            <View style={{ gap: 8 }}>
              {(["wash", "tender"] as MlMode[]).map((m) => (
                <TouchableOpacity key={m} accessibilityRole="button" accessibilityState={{ selected: mode === m }} onPress={() => setMode(m)} style={[styles.card, mode === m && styles.cardOn]}>
                  <Text style={display(18, mode === m ? ML.soap : ML.text)}>{R.MODE_INFO[m].name}</Text>
                  <Text style={semi(13, ML.muted)}>{R.MODE_INFO[m].blurb}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>ANSWERS</Text>
            <View style={styles.row}>
              {([["options", "4 options", "Tap an answer. A wrong one gets crossed out for the next bidder."], ["spoken", "Say it", "Answer out loud. The host marks it."]] as [MlAnswerMode, string, string][]).map(([m, t, b]) => (
                <TouchableOpacity key={m} accessibilityRole="button" accessibilityState={{ selected: answerMode === m }} onPress={() => setAnswerMode(m)} style={[styles.card, styles.half, answerMode === m && styles.cardOn]}>
                  <Text style={display(16, answerMode === m ? ML.soap : ML.text)}>{t}</Text>
                  <Text style={semi(12, ML.muted)}>{b}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>BOARD</Text>
            <View style={styles.row}>
              {(["quick", "full"] as QuizBoardSize[]).map((s) => (
                <TouchableOpacity key={s} accessibilityRole="button" accessibilityState={{ selected: size === s }} onPress={() => chooseSize(s)} style={[styles.card, styles.half, size === s && styles.cardOn]}>
                  <Text style={display(16, size === s ? ML.soap : ML.text)}>{s === "quick" ? "Quick" : "Full"}</Text>
                  <Text style={semi(12, ML.muted)}>{BOARD_SIZES[s].categories * BOARD_SIZES[s].rows.length} machines · {rupees(BOARD_SIZES[s].rows[0].value)}–{rupees(BOARD_SIZES[s].rows[BOARD_SIZES[s].rows.length - 1].value)}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={[styles.row, { alignItems: "center", justifyContent: "space-between" }]}>
              <Text style={styles.label}>CATEGORIES</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => setCats(randomCategories(show.categories))} style={styles.shuffle}>
                <Text style={semi(13, ML.soap)}>Shuffle</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.cats}>
              {cats.map((c) => (
                <View key={c} style={styles.cat}><Text style={semi(13)}>{QUIZ_CATEGORIES[c]?.label ?? c}</Text></View>
              ))}
            </View>
          </>
        ) : (
          <View style={[styles.card, { alignItems: "center" }]}>
            <Text style={semi(15)}>Waiting for the host to start the machines…</Text>
          </View>
        )}
      </ScrollView>
      {isHost && (
        <View style={styles.footer}>
          <Btn label={starting ? "Filling the machines…" : `Start ${R.MODE_INFO[mode].name}`} onPress={start} disabled={starting} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ML.bg, paddingTop: 48 },
  scroll: { padding: 16, gap: 12, paddingBottom: 24 },
  label: { ...semi(12, ML.muted), letterSpacing: 1, marginTop: 6 },
  row: { flexDirection: "row", gap: 8 },
  card: { backgroundColor: ML.card, borderRadius: 14, borderWidth: 2, borderColor: ML.card, padding: 12, gap: 4 },
  cardOn: { borderColor: ML.soap, backgroundColor: ML.cardMine },
  half: { flex: 1 },
  shuffle: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, borderWidth: 2, borderColor: ML.edge, minHeight: 36, justifyContent: "center" },
  cats: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  cat: { backgroundColor: ML.header, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  footer: { paddingHorizontal: 16, paddingTop: 8 },
});
