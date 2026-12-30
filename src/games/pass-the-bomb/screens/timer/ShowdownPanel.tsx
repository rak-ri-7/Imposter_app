// 🤠✂️🗣️ A showdown, on every phone: the two players play, everyone else
// watches (and judges Name 3). Used by the final duel and trial by combat.
import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Vibration } from "react-native";
import type { Group } from "../../../../shared/types";
import { getServerNow } from "../../../../shared/firebase/time";
import { listenToPresence, PresenceEntry } from "../../../../shared/firebase/presence";
import { computeAway } from "../../../../shared/hooks/usePresence";
import { haptics } from "../../../../shared/haptics";
import {
  INTRO_MS,
  REFLEX_WINDOW_MS,
  RESULT_MS,
  SHOWDOWN_INFO,
  Showdown,
  Wire,
} from "../../logic/timer/showdownRules";
import {
  finishShowdown,
  settleShowdown,
  showdownPick,
  showdownTap,
  showdownVote,
} from "../../logic/timer/showdown";

type Props = { group: Group; playerId: string; showdown: Showdown; loserLine: string };

const GRACE_MS = 1500; // other phones step in this long after the host

export default function ShowdownPanel({ group, playerId, showdown: s, loserLine }: Props) {
  const isHost = group.hostId === playerId;
  const name = (id?: string) => (id === playerId ? "You" : group.players.find((p) => p.id === id)?.name ?? "Someone");
  const info = SHOWDOWN_INFO[s.kind];
  const amPlayer = playerId === s.a || playerId === s.b;
  const [now, setNow] = useState(getServerNow());
  const sentRef = useRef<string>("");

  // A fast tick: the reflex flash has to land on time.
  useEffect(() => {
    const id = setInterval(() => setNow(getServerNow()), s.kind === "reflex" && !s.resolvedAt ? 30 : 250);
    return () => clearInterval(id);
  }, [s.kind, s.resolvedAt]);

  // Settle on time (host first, everyone else as backup), then the penalty.
  const dueAt = s.resolvedAt
    ? s.resolvedAt + RESULT_MS
    : s.kind === "reflex"
      ? (s.goAt ?? 0) + REFLEX_WINDOW_MS
      : s.kind === "bluff"
        ? s.pickBy ?? 0
        : s.voteBy ?? 0;
  useEffect(() => {
    if (s.finished) return;
    const fireAt = dueAt + (isHost ? 0 : GRACE_MS);
    let last = 0;
    const id = setInterval(() => {
      const t = getServerNow();
      if (t < fireAt || t - last < 1000) return;
      last = t;
      if (s.resolvedAt) finishShowdown(group.id);
      else settleShowdown(group.id);
    }, 200);
    return () => clearInterval(id);
  }, [dueAt, isHost, s.finished, !!s.resolvedAt, group.id]);

  // 🗣️ Name 3: if a judge goes away mid-vote, don't wait out the clock
  // for them. Once every judge still here has voted, close the vote.
  const presenceRef = useRef<Record<string, PresenceEntry>>({});
  const voting = s.kind === "name3" && !s.resolvedAt;
  useEffect(() => {
    if (!voting) return;
    return listenToPresence(group.id, (e) => { presenceRef.current = e; });
  }, [voting, group.id]);
  const earlyRef = useRef({ since: 0, last: 0 });
  useEffect(() => {
    if (!voting || now < s.startedAt + INTRO_MS) return;
    const judges = s.judges ?? [];
    const away = computeAway(judges, playerId, presenceRef.current, now);
    const votes = s.votes ?? {};
    const ready = away.length > 0 && judges.every((j) => away.includes(j) || !!votes[j]);
    if (!ready) { earlyRef.current.since = 0; return; }
    if (!earlyRef.current.since) earlyRef.current.since = now;
    if (!isHost && now - earlyRef.current.since < GRACE_MS) return;
    if (now - earlyRef.current.last < 1000) return;
    earlyRef.current.last = now;
    settleShowdown(group.id, away);
  }, [now, voting]);

  const intro = now < s.startedAt + INTRO_MS;

  // ── Result ──
  if (s.resolvedAt && s.winnerId) {
    const iWon = s.winnerId === playerId;
    const iLost = s.loserId === playerId;
    return (
      <View style={styles.wrap}>
        <Text style={styles.kind}>{info.emoji} {info.name}</Text>
        <Text style={styles.resultEmoji}>{iLost ? "💥" : iWon ? "🏆" : "⚔️"}</Text>
        <Text style={styles.resultTitle}>
          {iWon ? "You win the showdown!" : iLost ? "You lose the showdown!" : `${name(s.winnerId)} wins!`}
        </Text>
        <Text style={styles.reason}>{s.reason}</Text>
        <Text style={styles.small}>{iLost ? "That costs you." : `${name(s.loserId)} ${loserLine}`}</Text>
      </View>
    );
  }

  const header = (
    <>
      <Text style={styles.kind}>{info.emoji} {info.name}</Text>
      <Text style={styles.vs}>
        {name(s.a)} <Text style={styles.vsDim}>vs</Text> {name(s.b)}
      </Text>
      <Text style={styles.how}>{info.how}</Text>
    </>
  );

  if (intro) {
    return (
      <View style={styles.wrap}>
        {header}
        <Text style={styles.ready}>Get ready… {Math.ceil((s.startedAt + INTRO_MS - now) / 1000)}</Text>
      </View>
    );
  }

  // ── 🤠 Reflex ──
  if (s.kind === "reflex") {
    const go = now >= (s.goAt ?? 0);
    const myTap = s.taps?.[playerId];
    const key = `${s.id}|${s.tries}`;
    const onTap = () => {
      if (!amPlayer || myTap !== undefined || sentRef.current === key) return;
      sentRef.current = key;
      const reaction = getServerNow() - (s.goAt ?? 0);
      if (reaction < 0) Vibration.vibrate(120);
      else haptics.press();
      showdownTap(group.id, playerId, reaction);
    };
    return (
      <View style={styles.wrap}>
        {header}
        {(s.tries ?? 1) > 1 && <Text style={styles.small}>Again! Round {s.tries}</Text>}
        <TouchableOpacity
          activeOpacity={0.8}
          onPressIn={onTap}
          disabled={!amPlayer || myTap !== undefined}
          style={[styles.reflexBtn, go ? styles.reflexGo : styles.reflexWait, !amPlayer && styles.dim]}
        >
          <Text style={styles.reflexText}>{go ? "TAP!" : "WAIT…"}</Text>
          {amPlayer && myTap !== undefined && (
            <Text style={styles.reflexSub}>{myTap < 0 ? "Too early!" : `${myTap} ms`}</Text>
          )}
        </TouchableOpacity>
        <Text style={styles.small}>
          {[s.a, s.b].map((id) => `${name(id)} ${s.taps?.[id] !== undefined ? "✓" : "…"}`).join("   ")}
        </Text>
      </View>
    );
  }

  // ── ✂️ Bluff ──
  if (s.kind === "bluff") {
    const myRole = playerId === s.hider ? "hider" : playerId === s.cutter ? "cutter" : null;
    const mine = s.picks?.[playerId];
    const left = Math.max(0, Math.ceil(((s.pickBy ?? 0) - now) / 1000));
    const pick = (w: Wire) => {
      if (!myRole || mine) return;
      haptics.press();
      showdownPick(group.id, playerId, w);
    };
    return (
      <View style={styles.wrap}>
        {header}
        <Text style={styles.roleLine}>
          {myRole === "hider"
            ? "🙈 Hide the detonator under a wire"
            : myRole === "cutter"
              ? "✂️ Cut the wire you think hides it"
              : `${name(s.hider)} hides · ${name(s.cutter)} cuts`}
        </Text>
        {myRole ? (
          <View style={styles.wireRow}>
            {(["red", "blue"] as Wire[]).map((w) => (
              <TouchableOpacity
                key={w}
                onPress={() => pick(w)}
                disabled={!!mine}
                style={[styles.wireBtn, { backgroundColor: w === "red" ? "#C62828" : "#1565C0" }, mine && mine !== w && styles.dim, mine === w && styles.wireMine]}
              >
                <Text style={styles.wireText}>{w.toUpperCase()}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        <Text style={styles.small}>
          {mine ? "Locked in. " : ""}
          {[s.hider!, s.cutter!].map((id) => `${name(id)} ${s.picks?.[id] ? "✓" : "…"}`).join("   ")} · {left}s
        </Text>
      </View>
    );
  }

  // ── 🗣️ Name 3 ──
  const amJudge = (s.judges ?? []).includes(playerId);
  const myVote = s.votes?.[playerId];
  const left = Math.max(0, Math.ceil(((s.voteBy ?? 0) - now) / 1000));
  const votes = Object.keys(s.votes ?? {}).length;
  return (
    <View style={styles.wrap}>
      {header}
      <View style={styles.promptCard}>
        <Text style={styles.prompt}>{s.prompt}</Text>
      </View>
      {amPlayer ? (
        <Text style={styles.roleLine}>🗣️ Shout your 3 answers NOW!</Text>
      ) : amJudge ? (
        <>
          <Text style={styles.roleLine}>Who did it better (and faster)?</Text>
          <View style={styles.wireRow}>
            {[s.a, s.b].map((id) => (
              <TouchableOpacity
                key={id}
                onPress={() => {
                  haptics.press();
                  showdownVote(group.id, playerId, id);
                }}
                style={[styles.voteBtn, myVote === id && styles.voteMine]}
              >
                <Text style={styles.voteText}>{name(id)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      ) : null}
      <Text style={styles.small}>
        {votes}/{(s.judges ?? []).length} judges voted · {left}s
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 16 },
  kind: { color: "#FFD60A", fontSize: 13, fontWeight: "900", letterSpacing: 2 },
  vs: { color: "#fff", fontSize: 22, fontWeight: "900", textAlign: "center" },
  vsDim: { color: "#777", fontSize: 16 },
  how: { color: "#999", fontSize: 13, textAlign: "center", lineHeight: 18 },
  ready: { color: "#FF4500", fontSize: 28, fontWeight: "900", marginTop: 20 },
  small: { color: "#888", fontSize: 12, textAlign: "center" },
  reflexBtn: { width: 220, height: 220, borderRadius: 110, alignItems: "center", justifyContent: "center", marginVertical: 10 },
  reflexWait: { backgroundColor: "#5A1010", borderWidth: 4, borderColor: "#8E1B24" },
  reflexGo: { backgroundColor: "#1B8E3E", borderWidth: 4, borderColor: "#7CFF9B" },
  reflexText: { color: "#fff", fontSize: 40, fontWeight: "900" },
  reflexSub: { color: "#fff", fontSize: 14, marginTop: 4 },
  dim: { opacity: 0.45 },
  roleLine: { color: "#fff", fontSize: 16, fontWeight: "800", textAlign: "center" },
  wireRow: { flexDirection: "row", gap: 12, marginTop: 4 },
  wireBtn: { width: 130, paddingVertical: 26, borderRadius: 14, alignItems: "center" },
  wireMine: { borderWidth: 4, borderColor: "#FFD60A" },
  wireText: { color: "#fff", fontSize: 20, fontWeight: "900", letterSpacing: 2 },
  promptCard: { backgroundColor: "#1A1A1A", borderRadius: 14, borderWidth: 1, borderColor: "#FF4500", padding: 18, alignSelf: "stretch" },
  prompt: { color: "#fff", fontSize: 22, fontWeight: "900", textAlign: "center" },
  voteBtn: { minWidth: 130, paddingVertical: 18, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "#222", borderWidth: 1, borderColor: "#444", alignItems: "center" },
  voteMine: { borderColor: "#FFD60A", backgroundColor: "#2A2306" },
  voteText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  resultEmoji: { fontSize: 64, marginTop: 10 },
  resultTitle: { color: "#fff", fontSize: 22, fontWeight: "900", textAlign: "center" },
  reason: { color: "#FFD60A", fontSize: 14, textAlign: "center" },
});
