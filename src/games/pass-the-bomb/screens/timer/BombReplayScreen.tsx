import { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
  Modal,
  Alert,
} from "react-native";
import { Group, BombGameState, PassDispute } from "../../../../shared/types";
import { startNextRound, endBombGame, toggleDisputeVote, moveToSpot, spotOf, DoorSpot } from "../../logic/timer/game";
import BombDoorway from "./BombDoorway";
import BombAlleyScreen from "./BombAlleyScreen";
import { QUIRK_INFO, QuirkVariant } from "../../logic/timer/bombQuirks";
import { ACHIEVEMENTS, AchievementId, rewardText } from "../../data/achievements";
import BombBetSheet, { betPickLabel } from "./BombBetSheet";
import { settleBets } from "../../logic/timer/betEngine";
import { liarOffset } from "../../logic/timer/liarClock";
import { padBottom, useBottomInset } from "../../../../shared/hooks/useSafeBottom";
import type { ScrollRef } from "../../../../shared/utils/refs";

type Props = {
  group: Group;
  playerId: string;
};

// Passes nobody can call out: duel passes and auction sales (no instruction).
const isDuelPass = (p: { instruction?: string }) =>
  p.instruction === "(Hot potato)" ||
  p.instruction === "(Fastest Finger First)" ||
  p.instruction === "(Auction 🔨)";

const verdictInfo = (
  d: PassDispute,
  nameOf: (id?: string) => string,
): { text: string; good: boolean } => {
  const opp = d.tbcOpponentId ? nameOf(d.tbcOpponentId) : "their accuser";
  switch (d.outcome) {
    case "caught":
      return {
        text: "🔨 Found guilty — cut the wrong wire and paid the price",
        good: false,
      };
    case "safe":
      return {
        text: "😅 Found guilty — but cut the right wire and walked free",
        good: true,
      };
    case "tbc-won":
      return {
        text: `⚔️ Found guilty — won Trial by Combat! ${opp} paid the price`,
        good: true,
      };
    case "tbc-lost":
      return {
        text: `⚔️ Found guilty — lost Trial by Combat to ${opp}`,
        good: false,
      };
    default:
      return { text: "🔨 Found guilty — penalty underway", good: false };
  }
};

export default function BombReplayScreen({ group, playerId }: Props) {
  const bottomInset = useBottomInset(); // clear of the phone's bottom bar
  const gameState = group.gameState as BombGameState;
  const isHost = group.hostId === playerId;
  const [fadeAnim] = useState(new Animated.Value(0));
  const scrollRef = useRef<ScrollRef>(null);
  const itemOffsetsRef = useRef<Record<number, number>>({});
  // Where the pass list starts inside the scroll, so a callout can scroll
  // to the right pass now that the whole screen scrolls as one.
  const journeyTopRef = useRef(0);
  // Callouts this player has dismissed ("Let it slide") — never prompted again.
  const [dismissedDisputes, setDismissedDisputes] = useState<number[]>([]);
  // One funky line per callout, picked once so it doesn't change on re-render.
  const funkyLineRef = useRef<Record<number, string>>({});
  const [pulseAnim] = useState(new Animated.Value(0));
  const [loading, setLoading] = useState(false);
  const [showAlley, setShowAlley] = useState(false);
  const [showBets, setShowBets] = useState(false);
  const [showAch, setShowAch] = useState(false);
  // 🚪 Where I am after the replay. The game state is the truth; the local
  // value just makes the tap feel instant until it lands.
  const [localSpot, setLocalSpot] = useState<DoorSpot | null>(null);
  const [showMovePrompt, setShowMovePrompt] = useState(false);
  const serverSpot = spotOf(gameState, playerId);
  useEffect(() => {
    if (localSpot && localSpot === serverSpot) setLocalSpot(null);
  }, [serverSpot, localSpot]);
  const spot = localSpot ?? serverSpot;
  const goTo = (to: DoorSpot) => {
    setLocalSpot(to);
    moveToSpot(group.id, playerId, to).catch(() => {
      setLocalSpot(null);
      Alert.alert("Couldn't move", "Check your connection and try again.");
    });
  };
  // Everyone's unlocked achievements, for the 🏅 button / pop-up.
  const achByPlayer = group.players
    .map((p) => ({
      player: p,
      ids: Object.keys(gameState.achievements?.[p.id]?.earned ?? {}).filter(
        (id) => !!ACHIEVEMENTS[id as AchievementId],
      ) as AchievementId[],
    }))
    .filter((x) => x.ids.length > 0);
  const achCount = achByPlayer.reduce((n, x) => n + x.ids.length, 0);
  const [expandedPasses, setExpandedPasses] = useState<Record<number, boolean>>(
    {},
  );

  const activePlayers = group.players.filter(
    (p) => !gameState.ghosts.includes(p.id),
  );
  const gameOver = activePlayers.length <= 1;
  const disputes = gameState.disputes ?? [];

  const nameOf = (id?: string) =>
    group.players.find((p) => p.id === id)?.name ?? "Someone";

  // Host settles any open bets that this replay can decide. Safe to repeat.
  const openBetCount = (gameState.matchBets ?? []).filter(
    (b) => b.status === "open",
  ).length;
  const lie = liarOffset(gameState.roundNumber, gameState.passHistory.length);
  const lieText =
    lie > 0
      ? `it showed ${lie}s more than was really left`
      : `it showed ${-lie}s less than was really left`;

  const getPlayerName = (id: string) =>
    group.players.find((p) => p.id === id)?.name ?? "Unknown";

  const handleNext = async () => {
    setLoading(true);
    try {
      if (gameOver) {
        await endBombGame(group);
      } else {
        await startNextRound(group);
      }
    } catch (e) {
      console.error(e);
      Alert.alert(
        "Couldn't start the next round",
        "Something went wrong. Tap the button again to retry.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCallout = async (passIndex: number) => {
    await toggleDisputeVote(group, passIndex, playerId);
  };

  // Auction rounds have no instructions.
  const finalInstruction = gameState.explodedPlayerId && gameState.personalityEffect !== "auction"
    ? gameState.instructions[gameState.explodedPlayerId]
    : undefined;

  const funkyCalloutLines = [
    "Chaos has entered the chat.",
    "The jury has been summoned.",
    "Time to pick a side.",
    "Drama o'clock.",
    "Someone's about to regret that pass.",
  ];

  //Effects
  useEffect(() => {
    if (isHost && openBetCount > 0) settleBets(group);
  }, [
    isHost,
    openBetCount,
    gameState.roundNumber,
    gameState.everGhosted?.length,
  ]);

  const settledThisRound = (gameState.matchBets ?? []).filter(
    (b) => b.status !== "open" && b.settledRound === gameState.roundNumber,
  );

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: false,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 500,
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Same majority rule as the server: everyone except the accused can vote.
  const majorityNeeded = Math.floor((group.players.length - 1) / 2) + 1;

  // The live callout this player should be asked about, if any. Recomputed
  // on every snapshot, so the vote count is always current and the prompt
  // disappears by itself once the player has voted, dismissed it, or the
  // callout is withdrawn.
  const activePrompt = disputes.find(
    (d) =>
      !d.resolved &&
      d.voterIds.length > 0 &&
      d.accusedId !== playerId &&
      !d.voterIds.includes(playerId) &&
      !dismissedDisputes.includes(d.passIndex),
  );

  if (activePrompt && !funkyLineRef.current[activePrompt.passIndex]) {
    funkyLineRef.current[activePrompt.passIndex] =
      funkyCalloutLines[Math.floor(Math.random() * funkyCalloutLines.length)];
  }

  // Scroll the disputed pass into view when a new callout appears.
  useEffect(() => {
    if (!activePrompt) return;
    const y = itemOffsetsRef.current[activePrompt.passIndex];
    if (y !== undefined) {
      const top = journeyTopRef.current + y;
      scrollRef.current?.scrollTo({ y: Math.max(0, top - 40), animated: true });
    }
  }, [activePrompt?.passIndex]);

  const dismissPrompt = (passIndex: number) =>
    setDismissedDisputes((prev) => [...prev, passIndex]);

  const joinCallout = (passIndex: number) => {
    dismissPrompt(passIndex); // close straight away; the vote follows
    handleCallout(passIndex);
  };

  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      {spot !== "replay" && !gameOver ? (
        <BombDoorway
          group={group}
          playerId={playerId}
          spot={spot}
          onMove={goTo}
          onOpenBets={() => setShowBets(true)}
          onOpenAlley={() => setShowAlley(true)}
          onStart={handleNext}
        />
      ) : (
      <>
      <View style={styles.headerRow}>
        <Text style={[styles.title, achCount === 0 && styles.titleTwoIcons]}>
          🎬 Round {gameState.roundNumber} Replay
        </Text>
        <View style={styles.iconGroup}>
          {achCount > 0 && (
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => setShowAch(true)}
            >
              <Text style={styles.iconBtnText}>🏅</Text>
              <View style={styles.achCountBadge}>
                <Text style={styles.achCountText}>{achCount}</Text>
              </View>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setShowBets(true)}
          >
            <Text style={styles.iconBtnText}>🎲</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setShowAlley(true)}
          >
            <Text style={styles.iconBtnText}>🕯️</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Animated.View style={{ opacity: fadeAnim, flex: 1 }}>
        {/* One scroll for the whole replay. The pass list used to be the only
            part allowed to shrink (flex: 1) while the bomb card, bets and lives
            took their full height, so on short phones or big groups it got a
            sliver or nothing. Now it comes first at its full height and the
            rest follows below it. */}
        <ScrollView
          ref={scrollRef}
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          showsVerticalScrollIndicator={false}
        >
        {/* Bomb personality */}
        <View style={styles.personalityCard}>
          <Text style={styles.personalityEmoji}>
            {gameState.personalityEmoji}
          </Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.personalityName}>
              {gameState.personalityName}
            </Text>
            <Text style={styles.correctWireText}>
              Safe wire was:{" "}
              {gameState.correctWire === "red" ? "🔴 RED" : "🔵 BLUE"}
            </Text>
            {gameState.personalityEffect === "liar" && (
              <Text style={styles.liarReplayText}>
                🎭 At the end the clock was lying: {lieText}
              </Text>
            )}
          </View>
        </View>

        {/* Pass journey */}
        <Text style={styles.sectionLabel}>
          BOMB'S JOURNEY · {gameState.passHistory.length} PASS
          {gameState.passHistory.length === 1 ? "" : "ES"}
        </Text>
        <View
          style={styles.journeyList}
          onLayout={(e) => {
            journeyTopRef.current = e.nativeEvent.layout.y;
          }}
        >
          {gameState.passHistory.map((event, index) => {
            const dispute = disputes.find((d) => d.passIndex === index);
            const iVoted = dispute?.voterIds.includes(playerId) ?? false;
            const iAmAccused = event.from === playerId;
            const eligibleCount = group.players.length - 1; // everyone except accused
            const majorityNeeded = Math.floor(eligibleCount / 2) + 1;
            const voteCount = dispute?.voterIds.length ?? 0;
            const guiltyVerdict = dispute?.guilty ?? false;
            const isLive = !!dispute && !dispute.resolved && voteCount > 0;

            return (
              <View
                key={index}
                style={styles.journeyStep}
                onLayout={(e) => {
                  itemOffsetsRef.current[index] = e.nativeEvent.layout.y;
                }}
              >
                <View style={styles.journeyLeft}>
                  <View style={styles.journeyDot} />
                  <View style={styles.journeyLine} />
                </View>
                <Animated.View
                  style={[
                    styles.journeyContent,
                    isLive && styles.journeyContentLive,
                    isLive && {
                      borderColor: pulseAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ["#E63946", "#FFD700"],
                      }),
                    },
                  ]}
                >
                  <Text style={styles.journeyFrom}>
                    <Text style={styles.journeyName}>
                      {getPlayerName(event.from)}
                    </Text>
                    {" → "}
                    <Text style={styles.journeyName}>
                      {getPlayerName(event.to)}
                    </Text>
                  </Text>
                  {/* ⚡ / 🐢 / 🔥 how fast it went (call out a too-quick one) */}
                  {(event.quick !== undefined || event.heat !== undefined || event.heldMs !== undefined) && (
                    <Text
                      style={[
                        styles.speedTag,
                        event.quick === true && styles.speedTagQuick,
                        event.quick === false && styles.speedTagSlow,
                      ]}
                    >
                      {event.quick === true
                        ? `⚡ ${((event.heldMs ?? 0) / 1000).toFixed(1)}s · +${event.fp ?? 0} FP · did they really do it?`
                        : event.quick === false
                          ? `🐢 ${Math.round((event.heldMs ?? 0) / 1000)}s${event.fp ? ` · ${event.fp} FP` : ""}`
                          : event.heat !== undefined
                            ? `🔥 ${((event.heldMs ?? 0) / 1000).toFixed(1)}s · heat ${event.heat}%`
                            : `⏱ ${((event.heldMs ?? 0) / 1000).toFixed(1)}s`}
                    </Text>
                  )}
                  {event.boomerang ? (
                    <>
                      <Text style={styles.journeyBoomerang}>
                        🪃 BOOMERANG — sent it straight back
                      </Text>
                      <Text
                        style={styles.journeyInstructionSkipped}
                        numberOfLines={1}
                      >
                        Instruction skipped: "{event.instruction}"
                      </Text>
                    </>
                  ) : event.usedFallback && event.fallback ? (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() =>
                        setExpandedPasses((prev) => ({
                          ...prev,
                          [index]: !prev[index],
                        }))
                      }
                    >
                      <Text
                        style={styles.journeyInstruction}
                        numberOfLines={expandedPasses[index] ? undefined : 1}
                      >
                        "{event.instruction}"
                      </Text>
                      <Text
                        style={styles.journeyFallback}
                        numberOfLines={expandedPasses[index] ? undefined : 2}
                      >
                        🪂 Fallback: "{event.fallback}"
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.journeyInstruction}>
                      "{event.instruction}"
                    </Text>
                  )}

                  {isLive && (
                    <Text style={styles.liveCalloutBanner}>
                      🔥 LIVE CALLOUT — CAST YOUR VOTE
                    </Text>
                  )}

                  {event.boomerang ? (
                    <Text style={styles.boomerangTag}>
                      🪃 Fair play — a boomerang can't be called out
                    </Text>
                  ) : isDuelPass(event) ? null : guiltyVerdict && dispute ? (
                    (() => {
                      const v = verdictInfo(dispute, nameOf);
                      return (
                        <View
                          style={[
                            styles.guiltyTag,
                            v.good && styles.verdictGoodTag,
                          ]}
                        >
                          <Text
                            style={[
                              styles.guiltyTagText,
                              v.good && styles.verdictGoodText,
                            ]}
                          >
                            {v.text}
                          </Text>
                        </View>
                      );
                    })()
                  ) : !iAmAccused ? (
                    <TouchableOpacity
                      style={[
                        styles.calloutBtn,
                        iVoted && styles.calloutBtnActive,
                      ]}
                      onPress={() => handleCallout(index)}
                    >
                      <Text
                        style={[
                          styles.calloutBtnText,
                          iVoted && styles.calloutBtnTextActive,
                        ]}
                      >
                        {iVoted ? "✓ You called this out" : "😤 Call It Out"}
                      </Text>
                      {voteCount > 0 && (
                        <Text style={styles.calloutCount}>
                          {voteCount}/{majorityNeeded} needed
                        </Text>
                      )}
                    </TouchableOpacity>
                  ) : voteCount > 0 ? (
                    <Text style={styles.underFireText}>
                      🔥 {voteCount}/{majorityNeeded} think this pass was wrong
                    </Text>
                  ) : null}
                </Animated.View>
              </View>
            );
          })}

          {/* Final instruction — the one the exploded player had but never
              completed. This was previously missing entirely: each pass
              entry above shows the PASSER's instruction (why they sent it
              onward), never the FINAL holder's own instruction, since by
              definition they never made a successful pass to trigger one
              of those entries. Shown as its own step, directly feeding
              into the explosion marker below it. */}
          {gameState.explodedPlayerId && (
            <View style={styles.journeyStep}>
              <View style={styles.journeyLeft}>
                <View style={styles.journeyDot} />
                <View style={styles.journeyLine} />
              </View>
              <View style={styles.journeyContent}>
                <Text style={styles.journeyFrom}>
                  <Text style={styles.journeyName}>
                    {getPlayerName(gameState.explodedPlayerId)}
                  </Text>
                  {" was holding when it happened"}
                </Text>
                {finalInstruction ? (
                  <Text style={styles.journeyInstruction}>
                    "{finalInstruction}"
                  </Text>
                ) : gameState.personalityEffect === "auction" ? null : (
                  <Text style={styles.journeyInstruction}>
                    (no instruction on record)
                  </Text>
                )}
              </View>
            </View>
          )}

          {/* Explosion */}
          <View style={styles.journeyStep}>
            <View style={styles.journeyLeft}>
              <View style={[styles.journeyDot, styles.journeyDotBoom]} />
            </View>
            <View style={styles.journeyContent}>
              <Text style={styles.journeyBoom}>
                {gameState.defused
                  ? `🧯 ${getPlayerName(gameState.explodedPlayerId ?? "")} DEFUSED IT!`
                  : `💥 ${getPlayerName(gameState.explodedPlayerId ?? "")} EXPLODED!`}
              </Text>
              {gameState.wireChoice && (
                <Text style={styles.journeyWire}>
                  Cut {gameState.wireChoice === "red" ? "🔴 RED" : "🔵 BLUE"}
                  {" — "}
                  {gameState.defused ? "Correct!" : "Wrong!"}
                </Text>
              )}
            </View>
          </View>
        </View>

        {(gameState.auctionLog ?? []).length > 0 && (
          <>
            <Text style={styles.sectionLabel}>🔨 AUCTIONS</Text>
            <View style={styles.betResults}>
              {(gameState.auctionLog ?? []).map((a, i) => (
                <View key={i} style={{ marginBottom: 6 }}>
                  <Text style={[styles.betResultLine, { color: "#FFD700", fontWeight: "800" }]}>
                    {getPlayerName(a.holderId)} sold it to {getPlayerName(a.loserId)}
                    {a.tied ? " 🎲 (tie roll)" : ""} · pot {a.pot} FP
                  </Text>
                  <Text style={styles.betResultLine}>
                    {Object.entries(a.bids)
                      .sort((x, y) => y[1] - x[1])
                      .map(([id, bid]) => `${getPlayerName(id)} ${bid}`)
                      .join(" · ")}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}

        {(gameState.roundQuirks ?? []).length > 0 && (
          <>
            <Text style={styles.sectionLabel}>🧬 WHAT THE BOMB TURNED INTO</Text>
            <View style={styles.betResults}>
              {(gameState.roundQuirks ?? []).map((rq, i) => {
                const info = QUIRK_INFO[rq.variant as QuirkVariant];
                if (!info) return null;
                const extra =
                  rq.detail?.fledTo
                    ? ` It fled from ${getPlayerName(rq.playerId)} to ${getPlayerName(rq.detail.fledTo)}.`
                    : rq.detail?.bite !== undefined && info.kind === "stranger"
                      ? ` It bit ${rq.detail.bite}s off the fuse when it met ${getPlayerName(rq.playerId)}${rq.detail.panic ? " (straight to panic)" : ""}.`
                      : info.kind === "crush"
                        ? ` Its crush: ${getPlayerName(rq.playerId)}.`
                        : ` ${getPlayerName(rq.playerId)} held it ${rq.detail?.heldSec ?? 8}s.`;
                return (
                  <View key={i} style={{ marginBottom: 6 }}>
                    <Text style={[styles.betResultLine, { color: "#FFD700", fontWeight: "800" }]}>
                      {info.emoji} {info.name}
                    </Text>
                    <Text style={styles.betResultLine}>
                      {info.explain}
                      {extra}
                    </Text>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {settledThisRound.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>🎲 BET RESULTS</Text>
            <View style={styles.betResults}>
              {settledThisRound.slice(0, 4).map((b) => (
                <Text
                  key={b.id}
                  style={[
                    styles.betResultLine,
                    b.status === "won" && styles.betResultWon,
                    b.status === "lost" && styles.betResultLost,
                  ]}
                >
                  {getPlayerName(b.bettorId)} ·{" "}
                  {betPickLabel(b.pick, group.players, playerId)} · {b.stake} FP{" "}
                  {b.status === "won"
                    ? `✅ +${(b.payout ?? 0) - b.stake} FP`
                    : b.status === "lost"
                      ? `❌ −${b.stake} FP`
                      : "↩️ refunded"}
                </Text>
              ))}
              {settledThisRound.length > 4 && (
                <Text style={styles.betResultMore}>
                  …and {settledThisRound.length - 4} more
                </Text>
              )}
            </View>
          </>
        )}

        {/* Lives summary */}
        <Text style={styles.sectionLabel}>LIVES AFTER THIS ROUND</Text>
        <View style={styles.livesGrid}>
          {group.players.map((player) => {
            const lives = gameState.lives[player.id] ?? 0;
            const isElim = gameState.ghosts.includes(player.id);
            return (
              <View key={player.id} style={styles.livesCard}>
                <Text style={styles.livesPlayerName} numberOfLines={1}>
                  {player.name}
                </Text>
                {isElim ? (
                  <Text style={styles.ghostTag}>👻</Text>
                ) : (
                  <View style={styles.livesRow}>
                    {[1, 2, 3].map((i) => (
                      <Text key={i} style={styles.heart}>
                        {i <= lives ? "❤️" : "🖤"}
                      </Text>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
        </ScrollView>
      </Animated.View>

      {gameOver ? (
        isHost ? (
          <TouchableOpacity
            style={[styles.nextBtn, styles.nextBtnEnd]}
            onPress={handleNext}
            disabled={loading}
          >
            <Text style={styles.nextBtnText}>
              {loading ? "Loading..." : "See Final Results 🏆"}
            </Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.waitingText}>Waiting for the host to show the results...</Text>
        )
      ) : (
        // Everyone moves on in their own time; the host opens the door.
        <TouchableOpacity style={styles.nextBtn} onPress={() => setShowMovePrompt(true)}>
          <Text style={styles.nextBtnText}>Continue →</Text>
        </TouchableOpacity>
      )}
      </>
      )}

      {/* 🛒 / 🚪 Where to next? */}
      <Modal
        visible={showMovePrompt}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMovePrompt(false)}
      >
        <View style={styles.calloutBackdrop}>
          <View style={styles.calloutCard}>
            <Text style={styles.calloutTitle}>🛒 Head to the Pit Stop?</Text>
            <Text style={styles.calloutBody}>
              Shop for wire revealers and shields, and bet on the next round. You have{" "}
              {gameState.fusePoints?.[playerId] ?? 0} FP to spend.
            </Text>
            <TouchableOpacity
              style={styles.movePrimary}
              onPress={() => {
                setShowMovePrompt(false);
                goTo("pitstop");
              }}
            >
              <Text style={styles.movePrimaryText}>🛒 Yes, Pit Stop</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.moveSecondary}
              onPress={() => {
                setShowMovePrompt(false);
                goTo("door");
              }}
            >
              <Text style={styles.moveSecondaryText}>🚪 Straight to the door</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 🏅 Everyone's achievements */}
      <Modal
        visible={showAch}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAch(false)}
      >
        <TouchableOpacity
          style={styles.achOverlay}
          activeOpacity={1}
          onPress={() => setShowAch(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.achSheet}>
            <Text style={styles.achSheetTitle}>🏅 ACHIEVEMENTS UNLOCKED</Text>
            <ScrollView style={{ maxHeight: 420 }}>
              {achByPlayer.map(({ player, ids }) => (
                <View key={player.id} style={styles.achPlayerBlock}>
                  <Text style={styles.achPlayerName}>
                    {player.id === playerId ? "You" : player.name}
                  </Text>
                  {ids.map((id) => {
                    const a = ACHIEVEMENTS[id];
                    const unlock = (gameState.achFeed ?? []).find(
                      (f) => f.playerId === player.id && f.achievement === id,
                    );
                    return (
                      <View key={id} style={styles.achItem}>
                        <Text style={styles.achItemEmoji}>{a.emoji}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.achItemName}>{a.name}</Text>
                          <Text style={styles.achItemHow}>{a.how}</Text>
                        </View>
                        <Text style={styles.achItemReward}>
                          {rewardText(a, unlock?.gotLife)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.achCloseBtn}
              onPress={() => setShowAch(false)}
            >
              <Text style={styles.achCloseText}>Close</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={showBets}
        animationType="slide"
        onRequestClose={() => setShowBets(false)}
      >
        <BombBetSheet
          group={group}
          playerId={playerId}
          onClose={() => setShowBets(false)}
          onOpenAlley={() => {
            setShowBets(false);
            setTimeout(() => setShowAlley(true), 350);
          }}
        />
      </Modal>

      {/* Alley — same independent full-screen Modal pattern as BombPlayScreen */}
      <Modal
        visible={showAlley}
        animationType="slide"
        onRequestClose={() => setShowAlley(false)}
      >
        <BombAlleyScreen
          group={group}
          playerId={playerId}
          onClose={() => setShowAlley(false)}
        />
      </Modal>
      {/* Live callout prompt — updates as votes come in, closes itself */}
      <Modal
        visible={!!activePrompt}
        transparent
        animationType="fade"
        onRequestClose={() =>
          activePrompt && dismissPrompt(activePrompt.passIndex)
        }
      >
        {activePrompt && (
          <View style={styles.calloutBackdrop}>
            <View style={styles.calloutCard}>
              <Text style={styles.calloutTitle}>🚨 Callout in progress</Text>
              <Text style={styles.calloutBody}>
                {getPlayerName(activePrompt.voterIds[0])} called out{" "}
                {getPlayerName(activePrompt.accusedId)}'s pass to{" "}
                {getPlayerName(
                  gameState.passHistory[activePrompt.passIndex]?.to ?? "",
                )}
                . {funkyLineRef.current[activePrompt.passIndex]}
              </Text>

              <Text style={styles.calloutTally}>
                {activePrompt.voterIds.length}/{majorityNeeded} votes
              </Text>
              <Text style={styles.calloutTallySub}>
                {majorityNeeded - activePrompt.voterIds.length === 1
                  ? "Your vote seals the verdict."
                  : `${majorityNeeded - activePrompt.voterIds.length} more needed for a guilty verdict.`}
              </Text>

              <View style={styles.calloutActions}>
                <TouchableOpacity
                  style={[styles.calloutActionBtn, styles.calloutSlideBtn]}
                  onPress={() => dismissPrompt(activePrompt.passIndex)}
                >
                  <Text style={styles.calloutSlideText}>😇 Let it slide</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.calloutActionBtn, styles.calloutGuiltyBtn]}
                  onPress={() => joinCallout(activePrompt.passIndex)}
                >
                  <Text style={styles.calloutGuiltyText}>😈 Guilty!</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0D0D0D",
    padding: 20,
    paddingTop: 60,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  title: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "bold",
    flex: 1,
    textAlign: "center",
    marginLeft: 118, // balances the icon buttons on the right so the title stays visually centered
  },
  titleTwoIcons: { marginLeft: 76 }, // no 🏅 button yet
  achCountBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#FFD700",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  achCountText: { color: "#000", fontSize: 10, fontWeight: "900" },
  achOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    padding: 20,
  },
  achSheet: {
    backgroundColor: "#1E1A0A",
    borderWidth: 2,
    borderColor: "#FFD700",
    borderRadius: 16,
    padding: 16,
  },
  achSheetTitle: {
    color: "#FFD700",
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center",
    marginBottom: 12,
    letterSpacing: 1,
  },
  achPlayerBlock: { marginBottom: 12 },
  achPlayerName: { color: "#fff", fontSize: 14, fontWeight: "800", marginBottom: 6 },
  achItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#2A2306",
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  achItemEmoji: { fontSize: 24 },
  achItemName: { color: "#FFD700", fontSize: 12, fontWeight: "900" },
  achItemHow: { color: "#ccc", fontSize: 11, marginTop: 2 },
  achItemReward: { color: "#4CAF50", fontSize: 12, fontWeight: "800" },
  achCloseBtn: {
    marginTop: 6,
    alignSelf: "center",
    paddingVertical: 8,
    paddingHorizontal: 28,
    borderRadius: 20,
    backgroundColor: "#FFD700",
  },
  achCloseText: { color: "#000", fontWeight: "900" },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#1A1A1A",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#333",
  },
  iconBtnText: { fontSize: 15 },
  personalityCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1A1A1A",
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: "#FF4500",
  },
  personalityEmoji: { fontSize: 22 },
  personalityName: { color: "#FF4500", fontSize: 14, fontWeight: "600" },
  correctWireText: { color: "#888", fontSize: 12, marginTop: 2 },
  sectionLabel: {
    color: "#888",
    fontSize: 11,
    letterSpacing: 2,
    marginBottom: 10,
  },
  body: { flex: 1 },
  bodyContent: { paddingBottom: 16 },
  journeyList: { marginBottom: 16 },
  journeyStep: { flexDirection: "row", gap: 12, marginBottom: 4 },
  journeyLeft: { alignItems: "center", width: 20 },
  journeyDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#FF4500",
    marginTop: 4,
  },
  journeyDotBoom: {
    backgroundColor: "#4CAF50",
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  journeyLine: { flex: 1, width: 2, backgroundColor: "#333", marginTop: 2 },
  journeyContent: { flex: 1, paddingBottom: 12 },
  journeyFrom: { color: "#888", fontSize: 13, marginBottom: 2 },
  journeyName: { color: "#fff", fontWeight: "600" },
  journeyInstruction: { color: "#555", fontSize: 11, fontStyle: "italic" },
  speedTag: { color: "#888", fontSize: 11, fontWeight: "700", marginTop: 2 },
  movePrimary: { backgroundColor: "#FF4500", borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 14 },
  movePrimaryText: { color: "#fff", fontSize: 16, fontWeight: "900" },
  moveSecondary: { borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 8, borderWidth: 1, borderColor: "#444" },
  moveSecondaryText: { color: "#ddd", fontSize: 15, fontWeight: "800" },
  speedTagQuick: { color: "#FFD60A" },
  speedTagSlow: { color: "#FF6B6B" },
  journeyBoom: { color: "#FF4500", fontSize: 14, fontWeight: "bold" },
  journeyWire: { color: "#888", fontSize: 12, marginTop: 2 },
  calloutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#1A1A1A",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 6,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#333",
  },
  calloutBtnActive: {
    borderColor: "#E63946",
    backgroundColor: "#2D0A0E",
  },
  calloutBtnText: { color: "#888", fontSize: 11, fontWeight: "600" },
  calloutBtnTextActive: { color: "#E63946" },
  calloutCount: { color: "#555", fontSize: 10 },
  underFireText: { color: "#E63946", fontSize: 11, marginTop: 6 },
  guiltyTag: {
    backgroundColor: "#2D0A0E",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 6,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#E63946",
  },
  guiltyTagText: { color: "#E63946", fontSize: 11, fontWeight: "700" },
  livesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  livesCard: {
    backgroundColor: "#1A1A1A",
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  livesPlayerName: { color: "#aaa", fontSize: 11, maxWidth: 90 },
  livesRow: { flexDirection: "row", gap: 2 },
  heart: { fontSize: 12 },
  ghostTag: { fontSize: 16 },
  nextBtn: {
    backgroundColor: "#FF4500",
    borderRadius: 14,
    padding: 18,
    alignItems: "center",
    marginTop: 8,
  },
  nextBtnEnd: { backgroundColor: "#FFD700" },
  nextBtnText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  waitingText: { color: "#888", fontSize: 14, textAlign: "center", marginTop: 10 },

  journeyContentLive: {
    borderRadius: 10,
    borderWidth: 2,
    padding: 8,
    backgroundColor: "#2A0A0A",
    marginTop: 2,
  },
  liveCalloutBanner: {
    color: "#FFD700",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 6,
    marginBottom: 2,
  },

  journeyFallback: {
    color: "#888",
    fontSize: 11,
    fontStyle: "italic",
    marginTop: 2,
  },
  iconGroup: { flexDirection: "row", gap: 8 },

  betResults: {
    backgroundColor: "#1A1A1A",
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: "#333",
  },
  betResultLine: { color: "#aaa", fontSize: 11 },
  betResultWon: { color: "#4CAF50" },
  betResultLost: { color: "#E63946" },
  betResultMore: { color: "#555", fontSize: 10 },

  journeyBoomerang: { color: "#4DD0E1", fontSize: 12, fontWeight: "700" },
  journeyInstructionSkipped: {
    color: "#555",
    fontSize: 11,
    fontStyle: "italic",
    textDecorationLine: "line-through",
    marginTop: 2,
  },
  boomerangTag: { color: "#4DD0E1", fontSize: 11, marginTop: 6 },

  liarReplayText: {
    color: "#9B59B6",
    fontSize: 11,
    marginTop: 2,
    fontStyle: "italic",
  },

  calloutBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  calloutCard: {
    width: "100%",
    backgroundColor: "#1A1A1A",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#E63946",
    padding: 20,
  },
  calloutTitle: {
    color: "#E63946",
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 10,
  },
  calloutBody: {
    color: "#ddd",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  calloutTally: {
    color: "#FFD700",
    fontSize: 28,
    fontWeight: "800",
    textAlign: "center",
  },
  calloutTallySub: {
    color: "#999",
    fontSize: 12,
    textAlign: "center",
    marginBottom: 18,
  },
  calloutActions: { flexDirection: "row", gap: 10 },
  calloutActionBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  calloutSlideBtn: { backgroundColor: "#2A2A2A" },
  calloutSlideText: { color: "#aaa", fontSize: 14, fontWeight: "600" },
  calloutGuiltyBtn: { backgroundColor: "#E63946" },
  calloutGuiltyText: { color: "#fff", fontSize: 14, fontWeight: "800" },

  verdictGoodTag: { backgroundColor: "#0A1E0A", borderColor: "#4CAF50" },
  verdictGoodText: { color: "#4CAF50" },
});
