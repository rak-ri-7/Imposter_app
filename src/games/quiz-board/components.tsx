// src/games/quiz-board/components.tsx
// Small building blocks shared by the Quiz Board screens.
import { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  Alert,
  ViewStyle,
} from "react-native";
import { formatRupees } from "../../shared/quiz";
import type { Group, QuizBoardRound } from "../../shared/types";
import type { QuizBoardCtx } from "./logic/useQuizBoard";
import {
  correctRound,
  dismissReview,
  requestReview,
  voidRound,
} from "./logic/game";
import { QB, bevel, digitText, displayText } from "./theme";

// ── Buttons ───────────────────────────────────────────────────────
export function RetroButton({
  label,
  onPress,
  variant = "gold",
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: "gold" | "blue" | "red" | "ghost";
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const bg =
    variant === "gold"
      ? QB.gold
      : variant === "red"
        ? QB.red
        : variant === "blue"
          ? QB.tile
          : "transparent";
  const fg = variant === "gold" ? QB.ink : QB.white;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[
        styles.btn,
        { backgroundColor: bg },
        variant === "ghost" && styles.btnGhost,
        variant === "blue" && bevel,
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text
        style={displayText(16, fg, variant !== "gold")}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// ── Money strip ───────────────────────────────────────────────────
// Every player (or team) is always on screen, never scrolled off to the
// side: the purses wrap into a grid of up to three rows, and get smaller
// (shorter money like ₹12.5K) as more people play. Tap the strip to see
// everyone's full standings.
const compactRupees = (amount: number): string => {
  const sign = amount < 0 ? "-" : "";
  const a = Math.abs(Math.round(amount));
  const trim = (n: number) => (n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, ""));
  if (a < 1000) return `${sign}₹${a}`;
  if (a < 100000) return `${sign}₹${trim(a / 1000)}K`;
  if (a < 10000000) return `${sign}₹${trim(a / 100000)}L`;
  return `${sign}₹${trim(a / 10000000)}Cr`;
};

export type Purse = { key: string; name: string; money: number; mine: boolean; picking: boolean; color?: string };

export function MoneyStrip({
  group,
  ctx,
  playerId,
}: {
  group: Group;
  ctx: QuizBoardCtx;
  playerId: string;
}) {
  const money = ctx.gs?.money ?? {};
  const purses: Purse[] = ctx.teams
    ? ctx.teams.map((t) => ({
        key: t.id,
        name: t.name,
        money: t.memberIds.reduce((s, id) => s + (money[id] ?? 0), 0),
        mine: ctx.myTeam?.id === t.id,
        picking: !!ctx.gs && t.memberIds.includes(ctx.gs.pickerId),
        color: t.color,
      }))
    : group.players.map((p) => ({
        key: p.id,
        name: p.name,
        money: money[p.id] ?? 0,
        mine: p.id === playerId,
        picking: ctx.gs?.pickerId === p.id,
      }));
  return <PurseStrip purses={purses} teams={!!ctx.teams} />;
}

export function PurseStrip({ purses: input, teams }: { purses: Purse[]; teams?: boolean }) {
  const [open, setOpen] = useState(false);
  const purses = [...input].sort((a, b) => b.money - a.money);

  const n = purses.length;
  // 1–4 on one line; more wrap onto up to three lines.
  const cols = n <= 4 ? Math.max(n, 1) : Math.max(4, Math.ceil(n / 3));
  const tight = cols >= 4;
  const tiny = cols >= 6;

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setOpen(true)}
        accessibilityLabel="Show everyone's money"
        style={styles.strip}
      >
        {purses.map((p) => (
          <View key={p.key} style={{ width: `${100 / cols}%`, padding: 3 }}>
            <View
              style={[
                styles.podium,
                tight && styles.podiumTight,
                p.color ? { borderLeftWidth: 4, borderLeftColor: p.color } : null,
                p.mine && styles.podiumMe,
              ]}
            >
              <Text numberOfLines={1} style={displayText(tiny ? 9 : tight ? 10 : 11, QB.dim)}>
                {p.picking ? "▶ " : ""}
                {p.name}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={digitText(tiny ? 12 : tight ? 13 : 15, p.money < 0 ? QB.red : QB.gold)}
              >
                {tight ? compactRupees(p.money) : formatRupees(p.money)}
              </Text>
            </View>
          </View>
        ))}
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity activeOpacity={1} style={styles.standingsBackdrop} onPress={() => setOpen(false)}>
          <View style={styles.standingsCard}>
            <Text style={[displayText(18, QB.gold), { textAlign: "center" }]}>Standings</Text>
            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 6 }}>
              {purses.map((p, i) => (
                <View
                  key={p.key}
                  style={[
                    styles.standingsRow,
                    p.color ? { borderLeftWidth: 4, borderLeftColor: p.color } : null,
                    p.mine && styles.podiumMe,
                  ]}
                >
                  <Text style={[displayText(14, QB.dim), { width: 28 }]}>{i + 1}.</Text>
                  <Text numberOfLines={1} style={[displayText(15), styles.flex]}>
                    {p.picking ? "▶ " : ""}
                    {p.name}
                    {p.mine ? (teams ? " (your team)" : " (you)") : ""}
                  </Text>
                  <Text style={digitText(16, p.money < 0 ? QB.red : QB.gold)}>{formatRupees(p.money)}</Text>
                </View>
              ))}
            </ScrollView>
            <RetroButton label="Close" variant="blue" onPress={() => setOpen(false)} />
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

// ── Round outcome: who won, who lost, and the after-round actions ─
export function RoundOutcome({
  round,
  ctx,
  playerId,
  compact,
}: {
  round: QuizBoardRound;
  ctx: QuizBoardCtx;
  playerId: string;
  compact?: boolean;
}) {
  const { isHost, nameOf, gs } = ctx;
  const [changing, setChanging] = useState(false);
  const { groupId } = ctx;
  const reviewBy = round.reviewBy ?? [];
  const iReviewed = reviewBy.includes(playerId);
  const openReview = reviewBy.length > 0 && !round.reviewSeen;

  const goldenName = nameOf(round.pickerBefore);
  const headline = round.voided
    ? "ROUND VOIDED"
    : round.golden
      ? round.winnerId
        ? `🌟 ${goldenName} won the golden bet: +${formatRupees(round.value)}`
        : `🌟 ${goldenName} lost the golden bet: −${formatRupees(round.value)}`
      : round.winnerId
        ? `${nameOf(round.winnerId)} wins ${formatRupees(round.value)}${
            ctx.teams ? ` for ${ctx.teams.find((t) => t.memberIds.includes(round.winnerId!))?.name ?? "their team"}` : ""
          }${round.double ? " (double money)" : ""}`
        : "Nobody got it";

  const deltas = Object.entries(round.deltas ?? {}).filter(([, d]) => d !== 0);

  const confirmVoid = () =>
    Alert.alert(
      "Void this round?",
      "All money from this round is undone and the tile goes back on the board with a new question.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Void Round",
          style: "destructive",
          onPress: () => voidRound(groupId),
        },
      ],
    );

  return (
    <View style={[styles.outcome, compact && styles.outcomeCompact]}>
      {compact && <Text style={displayText(10, QB.dim)}>LAST ROUND</Text>}
      <Text
        style={displayText(
          compact ? 15 : 22,
          round.voided
            ? QB.dim
            : round.winnerId
              ? QB.green
              : round.golden
                ? QB.red
                : QB.white,
        )}
      >
        {headline}
      </Text>
      {round.changed && !round.voided && (
        <Text style={styles.note}>Host corrected this call</Text>
      )}
      {round.forceEnded && !compact && (
        <Text style={styles.note}>Host ended this round early</Text>
      )}

      {/* 🤐 5 questions in a row without answering */}
      {!compact && !round.voided && Object.keys(round.quietFines ?? {}).length > 0 && (
        <View style={styles.deltaList}>
          {Object.entries(round.quietFines ?? {}).map(([id, d]) => (
            <View key={id} style={styles.deltaRow}>
              <Text style={displayText(14, QB.dim)}>
                🤐 {ctx.teams ? ctx.teams.find((t) => t.memberIds.includes(id))?.name ?? nameOf(id) : nameOf(id)}
                {id === playerId ? " (you)" : ""}: 5 quiet in a row
              </Text>
              <Text style={digitText(15, QB.red)}>−{formatRupees(Math.abs(d))}</Text>
            </View>
          ))}
        </View>
      )}

      {!compact && deltas.length > 0 && !round.voided && (
        <View style={styles.deltaList}>
          {deltas.map(([id, d]) => (
            <View key={id} style={styles.deltaRow}>
              <Text style={displayText(15)}>
                {nameOf(id)}
                {id === playerId ? " (you)" : ""}
              </Text>
              <Text style={digitText(16, d > 0 ? QB.green : QB.red)}>
                {d > 0 ? "+" : "−"}
                {formatRupees(Math.abs(d))}
              </Text>
            </View>
          ))}
        </View>
      )}

      {!round.voided && round.mode === "buzzer" && (
        <>
          {/* Review: a nudge to the host, nothing more */}
          {!isHost &&
            (iReviewed ? (
              <Text style={styles.note}>You asked the host to review</Text>
            ) : (
              <RetroButton
                label="⚑ Review"
                variant="ghost"
                onPress={() => requestReview(groupId, playerId)}
                style={styles.smallBtn}
              />
            ))}
          {!isHost && openReview && !iReviewed && (
            <Text style={styles.note}>Review requested</Text>
          )}

          {isHost && openReview && (
            <View style={styles.reviewBox}>
              <Text style={displayText(14, QB.gold)}>
                ⚑ {reviewBy.map(nameOf).join(", ")} flagged this call
              </Text>
              <View style={styles.row}>
                <RetroButton
                  label="Keep"
                  variant="blue"
                  onPress={() => dismissReview(groupId)}
                  style={styles.flex}
                />
                <RetroButton
                  label="Change"
                  onPress={() => setChanging(true)}
                  style={styles.flex}
                />
              </View>
            </View>
          )}
        </>
      )}

      {isHost && !round.voided && (
        <View style={styles.row}>
          {round.mode === "buzzer" && !openReview && (
            <RetroButton
              label="Change call"
              variant="ghost"
              onPress={() => setChanging(true)}
              style={styles.flex}
            />
          )}
          <RetroButton
            label="Void round"
            variant="ghost"
            onPress={confirmVoid}
            style={styles.flex}
          />
        </View>
      )}

      <WinnerPicker
        visible={changing}
        title={round.golden ? `Was ${goldenName} right?` : "Who was actually right?"}
        candidates={round.buzzOrder}
        nobodyLabel={round.golden ? `${goldenName} was wrong` : undefined}
        current={round.winnerId}
        nameOf={nameOf}
        onCancel={() => setChanging(false)}
        onPick={async (id) => {
          setChanging(false);
          if (gs) await correctRound(groupId, id);
        }}
      />
    </View>
  );
}

// ── Winner picker (judging and corrections) ───────────────────────
export function WinnerPicker({
  visible,
  title,
  candidates,
  current,
  nameOf,
  onPick,
  onCancel,
  nobodyLabel = "Nobody was right",
}: {
  visible: boolean;
  title: string;
  candidates: string[];
  current?: string | null;
  nameOf: (id: string) => string;
  onPick: (id: string | null) => void;
  onCancel: () => void;
  nobodyLabel?: string;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <Text style={[displayText(20, QB.gold), styles.center]}>{title}</Text>
          {candidates.map((id, i) => (
            <RetroButton
              key={id}
              label={`${i + 1}. ${nameOf(id)}${current === id ? "  (current)" : ""}`}
              variant="blue"
              onPress={() => onPick(id)}
              style={styles.pickRow}
            />
          ))}
          <RetroButton
            label={`${nobodyLabel}${current === null ? "  (current)" : ""}`}
            variant="red"
            onPress={() => onPick(null)}
            style={styles.pickRow}
          />
          <RetroButton label="Cancel" variant="ghost" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  btnGhost: { borderWidth: 2, borderColor: QB.dim },
  strip: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  podium: {
    backgroundColor: QB.panel,
    paddingHorizontal: 6,
    paddingVertical: 6,
    alignItems: "center",
    ...bevel,
  },
  podiumTight: { paddingHorizontal: 3, paddingVertical: 4 },
  standingsBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    padding: 20,
  },
  standingsCard: { backgroundColor: QB.frame, padding: 16, gap: 12, borderWidth: 3, borderColor: QB.gold },
  standingsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: QB.panel,
  },
  podiumMe: { borderTopColor: QB.gold, borderLeftColor: QB.gold },
  outcome: { gap: 10, alignItems: "stretch" },
  outcomeCompact: {
    backgroundColor: QB.panel,
    padding: 10,
    gap: 6,
    marginHorizontal: 12,
    ...bevel,
  },
  note: { color: QB.dim, fontSize: 12, textAlign: "center" },
  deltaList: { gap: 6 },
  deltaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: QB.tileDark,
  },
  reviewBox: {
    borderWidth: 2,
    borderColor: QB.gold,
    padding: 10,
    gap: 8,
  },
  row: { flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  smallBtn: { paddingVertical: 8 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    padding: 20,
  },
  sheet: {
    backgroundColor: QB.bg,
    borderWidth: 3,
    borderColor: QB.gold,
    padding: 18,
    gap: 10,
  },
  center: { textAlign: "center", marginBottom: 6 },
  pickRow: { alignItems: "flex-start" },
});
