// src/games/quiz-board/screens/QuizBoardScreen.tsx
import { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  useWindowDimensions,
} from "react-native";
import { QUIZ_CATEGORIES, formatRupees } from "../../../shared/quiz";
import type { Group } from "../../../shared/types";
import { getServerNow } from "../../../shared/firebase/time";
import type { QuizBoardCtx } from "../logic/useQuizBoard";
import { endBoardEarly, pickTile } from "../logic/game";
import { doubleMoneyActive } from "../logic/board";
import { MoneyStrip, RetroButton, RoundOutcome } from "../components";
import { QB, bevel, digitText, displayText } from "../theme";
import { haptics } from "../../../shared/haptics";
import { padBottom, useBottomInset } from "../../../shared/hooks/useSafeBottom";
import { groupLook } from "../../../shared/collectibles/groupBuy";
import { BOARD_SKINS, type BoardSkin } from "../../../shared/collectibles/groupArt";

// 👥 A board the group owns (shop → Group items), as style overrides.
// Text without the 90s drop shadow (dark text on light tiles).
const noShadow = <T extends object>({ textShadowColor: _c, textShadowOffset: _o, textShadowRadius: _r, ...rest }: T & { textShadowColor?: unknown; textShadowOffset?: unknown; textShadowRadius?: unknown }) => rest;
const skinStyles = (k: BoardSkin) => {
  const edges = k.dashed
    ? { borderColor: k.edgeLight, borderStyle: "dashed" as const, borderWidth: 2 }
    : { borderTopColor: k.edgeLight, borderLeftColor: k.edgeLight, borderBottomColor: k.edgeDark, borderRightColor: k.edgeDark };
  return {
    container: { backgroundColor: k.bg },
    board: { backgroundColor: k.frame, borderColor: k.frameEdge },
    cat: { backgroundColor: k.head, ...edges },
    catText: { color: k.headText },
    tile: { backgroundColor: k.tile, ...edges },
    used: { backgroundColor: k.used, borderColor: k.used, borderTopColor: k.used, borderLeftColor: k.used, borderBottomColor: k.used, borderRightColor: k.used },
    shadow: k.valueShadow,
  };
};

type Props = { group: Group; playerId: string; ctx: QuizBoardCtx };

const GAP = 4;
const SIDE = 10;

export default function QuizBoardScreen({ group, playerId, ctx }: Props) {
  const bottomInset = useBottomInset(); // clear of the phone's bottom bar
  const { gs, isHost, canPick, nameOf, lastRound } = ctx;
  const board = BOARD_SKINS[groupLook(group, "board")];
  const sk = board ? skinStyles(board) : null;
  const { width } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  if (!gs) return null;

  const cols = gs.categories.length;
  const tileW = Math.floor((width - SIDE * 2 - GAP * (cols - 1) - 8) / cols);
  const valueSize = Math.max(13, Math.min(22, tileW / 4.2));
  const myPick = gs.pickerId === playerId;
  const left = gs.tiles.filter((t) => !t.used).length;
  // Double Money: the last few tiles show (and pay) twice their value.
  const double = doubleMoneyActive(gs.tiles, gs.boardSize);

  const onTile = async (index: number) => {
    if (!canPick || busy) return;
    setBusy(true);
    haptics.tap();
    try {
      await pickTile(group.id, playerId, index, getServerNow());
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  const confirmEnd = () =>
    Alert.alert(
      "End the board now?",
      `${left} tile${left === 1 ? "" : "s"} left. Final standings use the money so far.`,
      [
        { text: "Keep playing", style: "cancel" },
        { text: "End board", style: "destructive", onPress: () => endBoardEarly(group.id) },
      ],
    );

  return (
    <View style={[styles.container, sk?.container, padBottom(styles.container, bottomInset)]}>
      <View style={styles.header}>
        <Text style={displayText(myPick ? 22 : 16, myPick ? QB.gold : QB.white)}>
          {myPick ? "Your pick!" : `${nameOf(gs.pickerId)} is picking`}
        </Text>
        {!myPick && isHost && (
          <Text style={styles.hint}>Host can pick for them</Text>
        )}
      </View>

      <MoneyStrip group={group} ctx={ctx} playerId={playerId} />

      {double && (
        <View style={styles.doubleBanner}>
          <Text style={displayText(18, QB.ink, false)}>
            💰 Double Money · last {left} tile{left === 1 ? "" : "s"}
          </Text>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.board, sk?.board]}>
          {/* category headers */}
          <View style={styles.row}>
            {gs.categories.map((c) => (
              <View key={c} style={[styles.catCell, sk?.cat, { width: tileW }]}>
                <Text style={styles.catEmoji}>{QUIZ_CATEGORIES[c].emoji}</Text>
                <Text
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  style={[sk ? noShadow(displayText(10)) : displayText(10), styles.catText, sk?.catText]}
                >
                  {QUIZ_CATEGORIES[c].label}
                </Text>
              </View>
            ))}
          </View>

          {/* value rows */}
          {Array.from({ length: Math.ceil(gs.tiles.length / cols) }, (_, r) => (
            <View key={r} style={styles.row}>
              {gs.categories.map((_, c) => {
                const index = r * cols + c;
                const tile = gs.tiles[index];
                if (!tile) return <View key={c} style={{ width: tileW }} />;
                return (
                  <TouchableOpacity
                    key={c}
                    disabled={tile.used || !canPick || busy}
                    onPress={() => onTile(index)}
                    activeOpacity={0.7}
                    style={[
                      styles.tile,
                      sk?.tile,
                      { width: tileW, height: Math.min(64, tileW * 0.8) },
                      tile.used && styles.tileUsed,
                      tile.used && sk?.used,
                    ]}
                  >
                    {!tile.used && (
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={sk && !sk.shadow ? noShadow(digitText(valueSize, board?.value)) : digitText(valueSize, board?.value)}
                      >
                        {formatRupees(tile.value * (double ? 2 : 1))}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>

        {lastRound && (
          <RoundOutcome round={lastRound} ctx={ctx} playerId={playerId} compact />
        )}

        {isHost && (
          <RetroButton
            label="End board"
            variant="ghost"
            onPress={confirmEnd}
            style={styles.endBtn}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: QB.bg, paddingTop: 48 },
  doubleBanner: {
    backgroundColor: QB.gold,
    alignItems: "center",
    paddingVertical: 8,
    marginHorizontal: 10,
    marginBottom: 6,
    borderWidth: 3,
    borderColor: QB.goldDark,
  },
  header: { alignItems: "center", paddingBottom: 4 },
  hint: { color: QB.dim, fontSize: 11 },
  scroll: { paddingBottom: 30, gap: 12 },
  board: {
    backgroundColor: QB.frame,
    marginHorizontal: SIDE,
    padding: 4,
    gap: GAP,
    borderWidth: 3,
    borderColor: QB.goldDark,
  },
  row: { flexDirection: "row", gap: GAP },
  catCell: {
    height: 58,
    backgroundColor: QB.tile,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
    ...bevel,
    borderWidth: 2,
  },
  catEmoji: { fontSize: 16 },
  catText: { textAlign: "center", lineHeight: 12 },
  tile: {
    backgroundColor: QB.tile,
    alignItems: "center",
    justifyContent: "center",
    ...bevel,
  },
  tileUsed: {
    backgroundColor: QB.tileUsed,
    borderTopColor: QB.tileUsed,
    borderLeftColor: QB.tileUsed,
    borderBottomColor: QB.tileUsed,
    borderRightColor: QB.tileUsed,
  },
  endBtn: { marginHorizontal: 12 },
});
