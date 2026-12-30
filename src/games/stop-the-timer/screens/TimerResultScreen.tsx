import { useEffect, useRef } from "react";
import { WatchFace } from "../../../shared/collectibles/WatchFace";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
} from "react-native";
import { Group, TimerGameState } from "../../../shared/types";
import { useTimerGame } from "../logic/useTimerGame";
import { isLastRound, playedInFull, teamRanking, teamsStillPlaying } from "../logic/game";
import { timerStandings } from "../logic/records";
import { Alert } from "react-native";
import { padBottom, useBottomInset } from "../../../shared/hooks/useSafeBottom";

type Props = {
  group: Group;
  playerId: string;
};

const ordinal = (n: number) => {
  const suffixes = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]);
};

// 2 decimals: the ranking uses exact milliseconds, so show enough to see why.
const formatSeconds = (ms: number, dp = 2) => `${(ms / 1000).toFixed(dp)}s`;

// 2 decimals, or 3 when two different times would look identical at 2
// (5.123 vs 5.127). Equal to the millisecond is a real tie.
const decimalsFor = (values: number[]): number => {
  const seen = new Map<string, number>();
  for (const v of values) {
    const key = (v / 1000).toFixed(2);
    const other = seen.get(key);
    if (other !== undefined && other !== v) return 3;
    seen.set(key, v);
  }
  return 2;
};

const getDiffText = (ms: number, answerMs: number, dp = 2) => {
  const diff = ms - answerMs;
  const absDiff = Math.abs(diff);
  if (absDiff < 100) return "exact! 🎯";
  if (absDiff < 500)
    return `incredibly close! (${diff > 0 ? "+" : "-"}${formatSeconds(absDiff, dp)})`;
  if (diff > 0) return `${formatSeconds(diff, dp)} too late`;
  return `${formatSeconds(absDiff, dp)} too early`;
};

const getRankLabel = (rank: number, didNotStop: boolean) => {
  if (didNotStop) return "—";
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return ordinal(rank);
};

const joinNames = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;

export default function TimerResultScreen({ group, playerId }: Props) {
  const bottomInset = useBottomInset(); // clear of the phone's bottom bar
  const { isHost, getRanking, handleNextRound, handleEndGame, loading } =
    useTimerGame(group, playerId);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const gameState = group.gameState as TimerGameState;
  const ranking = getRanking();

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const getPlayerName = (pid: string) =>
    group.players.find((p) => p.id === pid)?.name ?? "Unknown";

  const answerMs = gameState.answer * 1000;
  // Everyone sharing first place among players who actually stopped.
  // Voided because a player dropped out: no ranking, no points.
  const voided =
    gameState.voidedRound?.round === gameState.roundNumber
      ? gameState.voidedRound
      : null;
  // Team mode: the teams' standings come first, and points go by team.
  const teams = voided ? null : teamsStillPlaying(gameState.teams, group.players);
  const teamRows = teams ? teamRanking(gameState.finalStops ?? {}, gameState.answer, teams) : null;
  const teamWinners = teamRows ? teamRows.filter((t) => t.place === 1 && t.anyStopped) : [];
  const pointsByPlayer: Record<string, number> = {};
  if (teamRows)
    for (const t of teamRows) for (const id of t.team.memberIds) pointsByPlayer[id] = t.points;
  const winners = voided || teamRows
    ? []
    : ranking.filter((r) => r.rank === 1 && !r.didNotStop);
  const nobodyStopped = !voided && ranking.length > 0 && ranking.every((r) => r.didNotStop);
  // 🏆 Game standings: the tally so far plus this round (counted when the
  // host moves on), so everyone sees where they stand right now.
  const counted = gameState.pointsAwardedRound === gameState.roundNumber;
  const thisRound: Record<string, number> = {};
  if (!voided && !counted && !nobodyStopped) {
    if (teamRows) Object.assign(thisRound, pointsByPlayer);
    else for (const r of ranking) if (r.points > 0) thisRound[r.playerId] = r.points;
  }
  const ids = group.players.map((p) => p.id);
  const totals: Record<string, number> = { ...(gameState.tally?.points ?? {}) };
  for (const [id, n] of Object.entries(thisRound)) totals[id] = (totals[id] ?? 0) + n;
  const lastRound = isLastRound(gameState);
  const standings = timerStandings(
    { points: totals, bestGap: {}, rounds: (gameState.tally?.rounds ?? 0) + (Object.keys(thisRound).length ? 1 : 0) },
    ids,
    teams ?? teamsStillPlaying(gameState.teams, group.players),
    playedInFull(gameState),
  );
  const standingsPanel = standings.length > 0 && (
    <View style={[styles.standings, lastRound && styles.standingsFinal]}>
      <Text style={styles.standingsTitle}>
        {lastRound
          ? "FINAL STANDINGS"
          : `STANDINGS · after round ${gameState.roundNumber}${gameState.totalRounds ? ` of ${gameState.totalRounds}` : ""}`}
      </Text>
      {standings.map((s) => (
        <View key={s.id} style={styles.standingRow}>
          <Text style={styles.standingRank}>{getRankLabel(s.rank, false)}</Text>
          <Text style={[styles.standingName, s.id === playerId && styles.standingMe]} numberOfLines={1}>
            {getPlayerName(s.id)}
          </Text>
          <Text style={styles.standingTotal}>{s.total} pts</Text>
          {lastRound && s.points > 0 && <Text style={styles.standingLb}>+{s.points}</Text>}
        </View>
      ))}
      {lastRound && <Text style={styles.standingsNote}>Leaderboard: 1st 10 · 2nd 5 · everyone else 2</Text>}
    </View>
  );
  const confirmEndEarly = () =>
    Alert.alert(
      "End the game early?",
      gameState.totalRounds
        ? `It's round ${gameState.roundNumber} of ${gameState.totalRounds}. Ending now gives leaderboard points to the leader only (10).`
        : "Ending now pays the leaderboard from the standings.",
      [
        { text: "Keep playing", style: "cancel" },
        { text: "End game", style: "destructive", onPress: handleEndGame },
      ],
    );
  const stoppedEntries = ranking.filter((r) => r.stoppedAt !== null);
  const dp = Math.max(
    decimalsFor(stoppedEntries.map((r) => r.stoppedAt as number)),
    decimalsFor(stoppedEntries.map((r) => r.diff)),
  );

  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <Animated.View
        style={{
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
          flex: 1,
        }}
      >
        <Text style={styles.title}>
          Round {gameState.roundNumber}
          {gameState.totalRounds ? ` of ${gameState.totalRounds}` : ""}
        </Text>

        {/* Question reminder */}
        <View style={styles.questionReminder}>
          <Text style={styles.questionReminderText}>{gameState.question}</Text>
          <View style={styles.answerReveal}>
            <Text style={styles.answerLabel}>Answer</Text>
            <Text style={styles.answerValue}>{gameState.answer}</Text>
            <Text style={styles.answerSub}>
              You had to stop at {gameState.answer}.0s
            </Text>
          </View>
        </View>

        {/* Winner callout */}
        {winners.length === 1 && winners[0].stoppedAt !== null && (
          <View style={styles.winnerBox}>
            <Text style={styles.winnerEmoji}>🏆</Text>
            <Text style={styles.winnerText}>
              <Text style={styles.winnerName}>
                {getPlayerName(winners[0].playerId)}
              </Text>
              {` stopped at ${formatSeconds(winners[0].stoppedAt, dp)} — closest!`}
            </Text>
          </View>
        )}

        {winners.length > 1 && (
          <View style={styles.winnerBox}>
            <Text style={styles.winnerEmoji}>🤝</Text>
            <Text style={styles.winnerText}>
              <Text style={styles.winnerName}>
                {joinNames(winners.map((w) => getPlayerName(w.playerId)))}
              </Text>
              {` tied for closest — each ${formatSeconds(winners[0].diff, dp)} off!`}
            </Text>
          </View>
        )}

        {/* Team mode: who won the round, then every team */}
        {teamRows && teamWinners.length > 0 && (
          <View style={styles.winnerBox}>
            <Text style={styles.winnerEmoji}>{teamWinners.length > 1 ? "🤝" : "🏆"}</Text>
            <Text style={styles.winnerText}>
              <Text style={styles.winnerName}>
                {joinNames(teamWinners.map((t) => t.team.name))}
              </Text>
              {teamWinners.length > 1
                ? ` tied, ${formatSeconds(teamWinners[0].avgMs)} off on average!`
                : ` win the round, ${formatSeconds(teamWinners[0].avgMs)} off on average!`}
            </Text>
          </View>
        )}
        {teamRows && (
          <View style={styles.teamTable}>
            {teamRows.map((t) => (
              <View key={t.team.id} style={[styles.teamRow, { borderLeftColor: t.team.color }]}>
                <Text style={styles.teamPlace}>{getRankLabel(t.place, !t.anyStopped)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.teamName}>{t.team.name}</Text>
                  <Text style={styles.teamSub}>
                    {t.anyStopped
                      ? `avg ${formatSeconds(t.avgMs)} off${t.best ? ` · closest: ${getPlayerName(t.best)}` : ""}`
                      : "nobody stopped in time"}
                  </Text>
                </View>
                {t.points > 0 && (
                  <View style={styles.pointsBadge}>
                    <Text style={styles.pointsText}>+{t.points}pt each</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}

        {nobodyStopped && (
          <View style={styles.winnerBox}>
            <Text style={styles.winnerEmoji}>⏰</Text>
            <Text style={styles.winnerText}>
              Nobody stopped in time — no points awarded this round!
            </Text>
          </View>
        )}

        {voided && (
          <View style={styles.winnerBox}>
            <Text style={styles.winnerEmoji}>🚫</Text>
            <Text style={styles.winnerText}>
              Round voided
              {voided.awayIds.length > 0
                ? ` — ${joinNames(voided.awayIds.map(getPlayerName))} dropped out`
                : ""}
              . No points this round.
            </Text>
          </View>
        )}

        {/* Player breakdown */}
        {!voided && (
          <Text style={styles.sectionLabel}>HOW EVERYONE DID</Text>
        )}
        <ScrollView
          style={styles.rankingList}
          showsVerticalScrollIndicator={false}
        >
          {lastRound && standingsPanel}
          {(voided ? [] : ranking).map((r) => {
            const isMe = r.playerId === playerId;
            const isWinner = r.rank === 1 && !r.didNotStop;

            return (
              <View
                key={r.playerId}
                style={[
                  styles.rankRow,
                  isMe && styles.rankRowMe,
                  isWinner && styles.rankRowWinner,
                ]}
              >
                <Text style={styles.rankEmoji}>
                  {getRankLabel(r.rank, r.didNotStop)}
                </Text>
                <View style={styles.rankInfo}>
                  <View style={styles.rankNameRow}>
                    {!!group.looks?.[r.playerId]?.watch && group.looks[r.playerId].watch !== "classic" && (
                      <WatchFace skin={group.looks[r.playerId].watch} size={22} label={null} />
                    )}
                    <Text style={styles.rankName}>
                      {getPlayerName(r.playerId)}
                      {isMe ? " (you)" : ""}
                    </Text>
                    {!teamRows && r.points > 0 && (
                      <View style={styles.pointsBadge}>
                        <Text style={styles.pointsText}>+{r.points}pt</Text>
                      </View>
                    )}
                    {teamRows && (
                      <Text style={styles.teamTag}>
                        {teams?.find((t) => t.memberIds.includes(r.playerId))?.name ?? "watching"}
                        {pointsByPlayer[r.playerId] ? ` · +${pointsByPlayer[r.playerId]}` : ""}
                      </Text>
                    )}
                  </View>
                  {r.stoppedAt === null ? (
                    <Text style={styles.rankTimeMissed}>
                      Ran out of time ⏰
                    </Text>
                  ) : (
                    <Text style={styles.rankTime}>
                      Stopped at{" "}
                      <Text style={styles.rankTimeValue}>
                        {formatSeconds(r.stoppedAt, dp)}
                      </Text>{" "}
                      — {getDiffText(r.stoppedAt, answerMs, dp)}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
          {!lastRound && standingsPanel}
        </ScrollView>

        {isHost ? (
          <View style={styles.hostBtns}>
            {lastRound ? (
              <TouchableOpacity
                style={[styles.nextBtn, loading && styles.btnDisabled]}
                onPress={handleEndGame}
                disabled={loading}
              >
                <Text style={styles.nextBtnText}>Finish game 🏆</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.nextBtn, loading && styles.btnDisabled]}
                  onPress={handleNextRound}
                  disabled={loading}
                >
                  <Text style={styles.nextBtnText}>Next Round →</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.endBtn, loading && styles.btnDisabled]}
                  onPress={confirmEndEarly}
                  disabled={loading}
                >
                  <Text style={styles.endBtnText}>End Game</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        ) : (
          <View style={styles.waitingBox}>
            <Text style={styles.waitingText}>
              Waiting for host to continue...
            </Text>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0D1B2A",
    padding: 24,
    paddingTop: 60,
  },
  title: {
    color: "#888",
    fontSize: 14,
    letterSpacing: 2,
    textAlign: "center",
    marginBottom: 16,
  },
  questionReminder: {
    backgroundColor: "#1B2A3B",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#2A3A4B",
  },
  questionReminderText: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 12,
  },
  answerReveal: { alignItems: "center" },
  answerLabel: {
    color: "#888",
    fontSize: 11,
    letterSpacing: 2,
    marginBottom: 4,
  },
  answerValue: {
    color: "#4FC3F7",
    fontSize: 42,
    fontWeight: "bold",
    lineHeight: 48,
  },
  answerSub: { color: "#888", fontSize: 12, marginTop: 4 },
  winnerBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1B2A3B",
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    gap: 10,
    borderWidth: 1,
    borderColor: "#FFD700",
  },
  winnerEmoji: { fontSize: 24 },
  winnerText: { color: "#888", fontSize: 13, flex: 1, lineHeight: 20 },
  winnerName: { color: "#FFD700", fontWeight: "bold", fontSize: 15 },
  teamTable: { gap: 6, marginBottom: 16 },
  teamRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#1B2A3B",
    borderRadius: 12,
    padding: 12,
    borderLeftWidth: 5,
  },
  teamPlace: { fontSize: 20, width: 36, textAlign: "center", color: "#888" },
  teamName: { color: "#fff", fontSize: 15, fontWeight: "700" },
  teamSub: { color: "#9AA7B5", fontSize: 12, marginTop: 2 },
  teamTag: { color: "#9AA7B5", fontSize: 11 },
  sectionLabel: {
    color: "#888",
    fontSize: 11,
    letterSpacing: 2,
    marginBottom: 10,
  },
  rankingList: { flex: 1, marginBottom: 16 },
  rankRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1B2A3B",
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    gap: 12,
    borderWidth: 1,
    borderColor: "transparent",
  },
  rankRowMe: { borderColor: "#4FC3F7" },
  rankRowWinner: { borderColor: "#FFD700", backgroundColor: "#1E2D1A" },
  rankEmoji: { fontSize: 22, width: 44, textAlign: "center", color: "#888" },
  rankInfo: { flex: 1 },
  rankNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  rankName: { color: "#fff", fontSize: 15, fontWeight: "600", flex: 1 },
  pointsBadge: {
    backgroundColor: "#0D3349",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: "#4FC3F7",
  },
  pointsText: { color: "#4FC3F7", fontSize: 12, fontWeight: "600" },
  rankTime: { color: "#888", fontSize: 12, lineHeight: 18 },
  rankTimeValue: { color: "#fff", fontWeight: "600" },
  rankTimeMissed: { color: "#E63946", fontSize: 12 },
  hostBtns: { gap: 10 },
  standings: { backgroundColor: "#13263A", borderRadius: 14, padding: 14, marginTop: 14, marginBottom: 10, gap: 6, borderWidth: 1, borderColor: "#2A3A4B" },
  standingsFinal: { borderColor: "#4FC3F7", marginTop: 0 },
  standingsTitle: { color: "#4FC3F7", fontSize: 12, fontWeight: "800", letterSpacing: 1.2, marginBottom: 2 },
  standingRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 26 },
  standingRank: { color: "#9AA7B5", fontSize: 14, width: 34 },
  standingName: { color: "#E6EEF5", fontSize: 15, fontWeight: "600", flex: 1 },
  standingMe: { color: "#4FC3F7" },
  standingTotal: { color: "#E6EEF5", fontSize: 14, fontWeight: "700" },
  standingLb: { color: "#0D1B2A", backgroundColor: "#4FC3F7", fontSize: 12, fontWeight: "800", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, overflow: "hidden" },
  standingsNote: { color: "#9AA7B5", fontSize: 11, marginTop: 4 },
  nextBtn: {
    backgroundColor: "#4FC3F7",
    borderRadius: 14,
    padding: 18,
    alignItems: "center",
  },
  nextBtnText: { color: "#0D1B2A", fontSize: 16, fontWeight: "bold" },
  endBtn: {
    backgroundColor: "transparent",
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E63946",
  },
  endBtnText: { color: "#E63946", fontSize: 15, fontWeight: "600" },
  btnDisabled: { opacity: 0.5 },
  waitingBox: { padding: 18, alignItems: "center" },
  waitingText: { color: "#888", fontSize: 14, textAlign: "center" },
});
