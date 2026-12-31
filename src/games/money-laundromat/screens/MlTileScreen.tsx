// src/games/money-laundromat/screens/MlTileScreen.tsx
// One machine, start to finish: bidding, answering in line, the result.
import { useState } from "react";
import { View, Text, ScrollView, StyleSheet, Alert } from "react-native";
import { QUIZ_CATEGORIES } from "../../../shared/quiz";
import type { Group, MlGameState, MlTry } from "../../../shared/types";
import { padBottom, useBottomInset } from "../../../shared/hooks/useSafeBottom";
import { mlAnswer, mlBid, mlContinue, mlJudge, mlPass } from "../logic/game";
import { nameIn, useNow } from "../logic/useMl";
import * as R from "../logic/rules";
import { Banner, Btn, Countdown, Dot, Option, QuestionCard } from "../components";
import { ML, display, semi, rupees } from "../theme";

type Props = { group: Group; gs: MlGameState; playerId: string };

export default function MlTileScreen({ group, gs, playerId }: Props) {
  const bottomInset = useBottomInset();
  const now = useNow(250);
  const cur = gs.current;
  if (!cur) return <View style={styles.container} />;
  const category = QUIZ_CATEGORIES[gs.tiles[cur.tileIndex]?.category]?.label ?? "";
  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {gs.phase === "bidding" && <Bidding group={group} gs={gs} playerId={playerId} now={now} category={category} />}
        {gs.phase === "answering" && <Answering group={group} gs={gs} playerId={playerId} now={now} category={category} />}
        {gs.phase === "result" && <Result group={group} gs={gs} playerId={playerId} now={now} category={category} />}
      </ScrollView>
    </View>
  );
}

type Part = Props & { now: number; category: string };

// ── BIDDING ─────────────────────────────────────────────────────────
function Bidding({ group, gs, playerId, now, category }: Part) {
  const cur = gs.current!;
  const nameOf = nameIn(group);
  const wash = gs.mode === "wash";
  const lim = R.bidLimits(gs, playerId);
  const best = R.bestBid(gs.mode, cur);
  const line = R.lineOf(gs.mode, cur);
  const left = (gs.endsAt ?? now) - now;
  const [busy, setBusy] = useState(false);
  const inGame = gs.order.includes(playerId);

  const send = async (amount: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await mlBid(group.id, playerId, amount);
    } finally {
      setBusy(false);
    }
  };
  // Wash Cycle: past 2× the machine, ask first.
  const cap = R.capFor(cur.value);
  const bid = (amount: number) => {
    if (!wash || amount <= cap) return send(amount);
    Alert.alert(
      `Go over ${R.WASH_CAP_TIMES}×?`,
      `Bid ${rupees(amount)} on a ${rupees(cur.value)} machine? If you win the bid, ${rupees(amount)} of black money goes in the wash, right or wrong.`,
      [
        { text: "Not that high", style: "cancel" },
        { text: `Bid ${rupees(amount)}`, style: "destructive", onPress: () => send(amount) },
      ],
    );
  };

  // Quick bids: one step, two steps, or the biggest jump allowed / the floor.
  const one = lim.next;
  const two = wash ? Math.min(lim.limit, lim.next + lim.step) : Math.max(lim.limit, lim.next - lim.step);
  const far = lim.limit;
  const passes = R.passesOf(gs, playerId);
  const mainLabel = !best ? (wash ? `Bid ${rupees(one)}` : `Take it for ${rupees(one)}`) : wash ? `Raise to ${rupees(one)}` : `Undercut to ${rupees(one)}`;
  const passers = gs.order.filter((id) => cur.passed?.[id] && !cur.bids[id]);

  return (
    <>
      <QuestionCard gs={gs} category={category} stamp={wash ? `${R.WASH_CAP_TIMES}× ${rupees(cap)}` : "OPEN"}>
        <View style={wash ? styles.grid : { gap: 6 }}>
          {cur.options.map((o, i) =>
            gs.answerMode === "options" ? (
              <View key={i} style={wash ? styles.gridCell : undefined}>
                <Option gs={gs} index={i} text={o.text} state="idle" />
              </View>
            ) : null,
          )}
        </View>
        <Text style={semi(12, wash ? ML.usedInk : ML.paperInk)}>
          {gs.answerMode === "options" ? "Answers open once bidding closes" : "Answer out loud once bidding closes"}
        </Text>
      </QuestionCard>

      <View style={styles.panel}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Countdown left={left} total={wash ? R.BID_OPEN_MS : R.TENDER_BID_MS} size={74} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={semi(12, ML.muted)}>{wash ? "Top bid" : "Lowest bid · pays if right"}</Text>
            <Text style={display(30)}>{best ? rupees(best.amount) : "No bids yet"}</Text>
            {best && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Dot gs={gs} group={group} id={best.playerId} size={20} />
                <Text style={semi(14)}>{best.playerId === playerId ? "You" : nameOf(best.playerId)}</Text>
              </View>
            )}
          </View>
        </View>

        {!wash && (
          <View style={{ gap: 4 }}>
            <View style={styles.track}>
              <View style={[styles.trackFloor, { width: `${R.TENDER_FLOOR_SHARE * 100}%` }]} />
              {best && <View style={[styles.trackFill, { left: `${R.TENDER_FLOOR_SHARE * 100}%`, width: `${Math.max(0, (best.amount / cur.value - R.TENDER_FLOOR_SHARE) * 100)}%` }]} />}
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={semi(11, ML.muted)}>Floor {rupees(R.floorFor(cur.value))}</Text>
              <Text style={semi(11, ML.muted)}>Starts {rupees(cur.value)}</Text>
            </View>
          </View>
        )}

        {line.length > 0 && (
          <View style={{ gap: 5 }}>
            <Text style={semi(12, ML.muted)}>In line to answer (best {R.MAX_TRIES} get a go)</Text>
            {line.map((id, i) => (
              <View key={id} style={[styles.lineRow, id === playerId && styles.lineMine, i >= R.MAX_TRIES && { opacity: 0.55 }]}>
                <Text style={semi(14)}>{i + 1} · {id === playerId ? "You" : nameOf(id)}</Text>
                <Text style={display(14)}>{rupees(cur.bids[id].amount)}</Text>
              </View>
            ))}
          </View>
        )}
        {passers.length > 0 && <Text style={semi(12, ML.muted)}>Passed: {passers.map((id) => (id === playerId ? "You" : nameOf(id))).join(", ")}</Text>}

        {inGame ? (
          <View style={{ gap: 8 }}>
            <Btn label={lim.canBid ? mainLabel : lim.reason ?? "Can't bid"} onPress={() => bid(one)} disabled={!lim.canBid || busy} />
            {lim.canBid && (
              <View style={{ flexDirection: "row", gap: 8 }}>
                {two !== one && <Btn kind="plain" style={{ flex: 1 }} label={rupees(two)} onPress={() => bid(two)} disabled={busy} />}
                {far !== two && far !== one && <Btn kind="plain" style={{ flex: 1 }} label={`${wash ? (far > cap ? "⚠️ " : "Jump ") : "Floor "}${rupees(far)}`} onPress={() => bid(far)} disabled={busy} />}
                <Btn kind="ghost" style={{ flex: 1 }} label={cur.bids[playerId] ? "Stay" : "Pass"} onPress={() => mlPass(group.id, playerId)} disabled={busy} />
              </View>
            )}
            {wash && (
              <View style={styles.blackRow}>
                <Text style={semi(13, ML.machineFrame)}>Your black money</Text>
                <Text style={display(14)}>{rupees(gs.black[playerId] ?? 0)}</Text>
              </View>
            )}
            {R.usesPasses(gs) && (
              <View style={styles.blackRow}>
                <Text style={semi(13, ML.machineFrame)}>Your tender passes</Text>
                <Text style={display(14)}>{passes === 0 ? "None left" : `${"🎟️".repeat(Math.min(passes, 6))} ${passes} left`}</Text>
              </View>
            )}
            <Text style={[semi(11, ML.muted), { textAlign: "center" }]}>
              {wash
                ? `Win the bid and it goes in the wash. Right: it comes back white. Wrong: it's seized. Past ${R.WASH_CAP_TIMES}× is allowed, but think twice.`
                : R.usesPasses(gs)
                  ? "The clock doesn't stop for new bids. Lowest bid answers with a tender pass: right keeps it, wrong loses it."
                  : "The clock doesn't stop for new bids. Lowest bid gets the job; a miss passes down the line."}
            </Text>
          </View>
        ) : (
          <Text style={semi(13, ML.muted)}>You're watching this game.</Text>
        )}
      </View>
    </>
  );
}

// ── ANSWERING ───────────────────────────────────────────────────────
const missLine = (gs: MlGameState, t: MlTry, nameOf: (id: string) => string, playerId: string) => {
  const who = t.playerId === playerId ? "You" : nameOf(t.playerId);
  const said = t.timedOut ? "ran out of time" : typeof t.option === "number" ? `said ${gs.current!.options[t.option]?.text}` : "got it wrong";
  return gs.mode === "wash"
    ? { title: `Raid! ${who} ${said}`, line: `${rupees(t.amount)} of black money seized` }
    : { title: `Job botched: ${who} ${said}`, line: R.usesPasses(gs) ? "A tender pass lost, no money. It passes down the line." : "No money lost. It passes down the line." };
};

function Answering({ group, gs, playerId, now, category }: Part) {
  const cur = gs.current!;
  const nameOf = nameIn(group);
  const a = R.answeringNow(gs)!;
  const mine = a.playerId === playerId;
  const present = group.players.map((p) => p.id);
  const judge = R.judgeOf(gs, group.hostId, present);
  // the judge marks it; the host can too, as a way out if the judge goes quiet
  const iJudge = R.canJudge(gs, playerId, group.hostId, present);
  const overriding = iJudge && judge !== playerId;
  const last = cur.tries[cur.tries.length - 1];
  const [busy, setBusy] = useState(false);
  const left = (gs.endsAt ?? now) - now;
  const second = (cur.tryIndex ?? 0) > 0;

  const tap = async (i: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await mlAnswer(group.id, playerId, i);
    } finally {
      setBusy(false);
    }
  };
  const mark = async (right: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await mlJudge(group.id, playerId, right);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {last && !last.right && <Banner tone={gs.mode === "wash" ? "raid" : "botch"} {...missLine(gs, last, nameOf, playerId)} />}
      <QuestionCard gs={gs} category={category} stamp={gs.mode === "tender" ? (second ? "2ND BIDDER" : "AWARDED") : undefined}>
        {gs.answerMode === "options" ? (
          <View style={{ gap: 7 }}>
            {cur.options.map((o, i) => {
              const knocked = cur.knocked.includes(i);
              const by = knocked ? cur.tries.find((t) => t.option === i)?.playerId : undefined;
              return (
                <Option
                  key={i}
                  gs={gs}
                  index={i}
                  text={o.text}
                  state={knocked ? "knocked" : mine ? "open" : "idle"}
                  note={by ? `${by === playerId ? "Your" : `${nameOf(by)}'s`} guess` : undefined}
                  onPress={() => tap(i)}
                />
              );
            })}
          </View>
        ) : iJudge ? (
          <View style={styles.judgeBox}>
            <Text style={semi(12, ML.usedInk)}>Answer (only you can see this)</Text>
            <Text style={display(20, ML.ink)}>{cur.answer}</Text>
            {!!cur.alsoAccepted?.length && <Text style={semi(12, ML.usedInk)}>Also fine: {cur.alsoAccepted.join(", ")}</Text>}
          </View>
        ) : null}
      </QuestionCard>

      <View style={styles.panel}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={semi(12, ML.muted)}>{second ? "Next in line" : "Best bid"}</Text>
            <Text style={display(24)}>{mine ? "Your turn" : `${nameOf(a.playerId)} is answering`}</Text>
            {gs.answerMode === "spoken" && (
              <Text style={semi(13, ML.muted)}>
                {mine
                  ? "Say your answer out loud."
                  : overriding
                    ? `${judge === null ? "The judge" : nameOf(judge)} marks it. Gone quiet? You can mark it.`
                    : iJudge
                      ? "Listen, then mark it."
                      : `${judge === null ? "The judge" : nameOf(judge)} marks it.`}
              </Text>
            )}
            {gs.answerMode === "spoken" && left <= 30_000 && (
              <Text style={semi(12, ML.raid)}>Not marked in {Math.max(0, Math.ceil(left / 1000))}s: counts as a miss</Text>
            )}
          </View>
          {gs.answerMode === "options" && <Countdown left={left} total={R.ANSWER_MS} size={60} color={ML.mine} />}
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {gs.mode === "wash" ? (
            <>
              <View style={[styles.money, styles.moneyBlack]}>
                <Text style={semi(11, ML.machineFrame)}>In the wash</Text>
                <Text style={display(20)}>{rupees(a.amount)}</Text>
                <Text style={semi(11, ML.machineFrame)}>bid, black money</Text>
              </View>
              <View style={[styles.money, styles.moneyWhite]}>
                <Text style={semi(11, ML.usedInk)}>If right</Text>
                <Text style={display(20, ML.ink)}>+{rupees(a.amount)}</Text>
                <Text style={semi(11, ML.usedInk)}>comes back white</Text>
              </View>
            </>
          ) : (
            <View style={[styles.money, styles.moneyWhite]}>
              <Text style={semi(11, ML.usedInk)}>If right, pays</Text>
              <Text style={display(20, ML.ink)}>{rupees(a.amount)}</Text>
            </View>
          )}
        </View>
        {gs.answerMode === "spoken" && iJudge && (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Btn kind="plain" style={{ flex: 1, backgroundColor: ML.raid }} label="Wrong" onPress={() => mark(false)} disabled={busy} />
            <Btn style={{ flex: 1 }} label="Right" onPress={() => mark(true)} disabled={busy} />
          </View>
        )}
        <Text style={[semi(12, ML.muted), { textAlign: "center" }]}>
          {second || (cur.line?.length ?? 0) < 2 ? "Miss this and the machine goes unsold" : `Miss and ${nameOf(cur.line![1])} has a go`}
        </Text>
      </View>
    </>
  );
}

// ── RESULT ──────────────────────────────────────────────────────────
function Result({ group, gs, playerId, now, category }: Part) {
  const cur = gs.current!;
  const nameOf = nameIn(group);
  const w = cur.winnerId ?? null;
  const paid = w ? cur.bids[w]?.amount ?? 0 : 0;
  const me = w === playerId;
  const who = me ? "You" : nameOf(w);
  const right = cur.options.findIndex((o) => o.correct);
  const nextPicker = R.nextPicker(gs, group.players.map((p) => p.id));
  const canSkip = group.hostId === playerId || nextPicker === playerId;
  const left = Math.max(0, (gs.endsAt ?? now) - now);
  const noBids = Object.keys(cur.bids).length === 0;

  const title = w ? (gs.mode === "wash" ? "Rinsed clean!" : "Job done!") : "Unsold";
  const sub = w
    ? gs.mode === "wash"
      ? `${who} turned ${rupees(paid)} black into white`
      : `${who} ${me ? "get" : "gets"} paid ${rupees(paid)}`
    : noBids
      ? "Nobody bid on this machine"
      : `Nobody got it. The answer was ${cur.answer}.`;

  return (
    <>
      <View style={{ alignItems: "center", gap: 6, paddingTop: 8 }}>
        <Text style={display(38, w ? ML.soap : ML.raidText)}>{title}</Text>
        <Text style={[semi(15), { textAlign: "center" }]}>{sub}</Text>
      </View>

      {w && gs.mode === "wash" && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={[styles.money, styles.moneyBlack, { alignItems: "center" }]}>
            <Text style={semi(12, ML.machineFrame)}>Black in</Text>
            <Text style={display(22)}>{rupees(paid)}</Text>
          </View>
          <Text style={display(22, ML.soap)}>→</Text>
          <View style={[styles.money, styles.moneyWhite, { alignItems: "center" }]}>
            <Text style={semi(12, ML.usedInk)}>White out</Text>
            <Text style={display(22, ML.ink)}>{rupees(paid)}</Text>
          </View>
        </View>
      )}

      <QuestionCard gs={gs} category={category} stamp={gs.mode === "tender" ? (w ? "DONE" : "CANCELLED") : undefined}>
        {gs.answerMode === "options" ? (
          <View style={{ gap: 7 }}>
            {cur.options.map((o, i) => (
              <Option key={i} gs={gs} index={i} text={o.text} state={i === right ? "right" : cur.knocked.includes(i) ? "knocked" : "idle"} />
            ))}
          </View>
        ) : (
          <Text style={display(18, gs.mode === "tender" ? ML.paperInk : ML.ink)}>Answer: {cur.answer}</Text>
        )}
      </QuestionCard>

      <View style={styles.panel}>
        <View style={styles.lineRow}>
          <Text style={semi(14, ML.muted)}>Your {gs.mode === "wash" ? "white money" : "money"}</Text>
          <Text style={display(14)}>{rupees(gs.white[playerId] ?? 0)}</Text>
        </View>
        {gs.mode === "wash" && (
          <View style={styles.lineRow}>
            <Text style={semi(14, ML.muted)}>Black money left to bid</Text>
            <Text style={display(14)}>{rupees(gs.black[playerId] ?? 0)}</Text>
          </View>
        )}
        {canSkip ? (
          <Btn label={R.tilesLeft(gs) === 0 ? "Final scores" : "Back to the machines"} onPress={() => mlContinue(group.id, playerId)} />
        ) : (
          <Text style={[semi(13, ML.muted), { textAlign: "center" }]}>Back to the machines in {Math.ceil(left / 1000)}…</Text>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ML.bg, paddingTop: 44 },
  scroll: { padding: 14, gap: 12, paddingBottom: 24 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  gridCell: { width: "48.5%" },
  panel: { backgroundColor: ML.panel, borderRadius: 18, padding: 14, gap: 12 },
  lineRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#173F3B", borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, borderWidth: 2, borderColor: "#173F3B" },
  lineMine: { borderColor: ML.mine, backgroundColor: ML.cardMine },
  blackRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: ML.black, borderColor: ML.blackEdge, borderWidth: 1, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  track: { height: 14, borderRadius: 7, backgroundColor: ML.raised, overflow: "hidden" },
  trackFloor: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "#4a332a" },
  trackFill: { position: "absolute", top: 0, bottom: 0, backgroundColor: ML.soap },
  money: { flex: 1, borderRadius: 12, padding: 10, gap: 2 },
  moneyBlack: { backgroundColor: ML.black, borderColor: ML.blackEdge, borderWidth: 1 },
  moneyWhite: { backgroundColor: ML.machine },
  judgeBox: { backgroundColor: "#E3E8E5", borderRadius: 10, padding: 10, gap: 3 },
});
