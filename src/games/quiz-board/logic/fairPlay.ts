// src/games/quiz-board/logic/fairPlay.ts
// Two rules so sitting tight can't win the Quiz Board by itself:
//  🤐 Too quiet: 5 questions in a row without answering costs ₹2,000.
//  🎯 Tie-breaker: if the leader got nothing right all game, they and 2nd
//     place answer multiple-choice questions until one gets one right.
// Pure functions only (no Firestore), so they're easy to test.
import { generateSingleCorrectInstance, getQuestionBank } from '../../../shared/quiz';
import type { QuizBoardGameState, QuizBoardRound, QuizTiebreak, TeamSide } from '../../../shared/types';
import { teamOfPlayer } from '../../../shared/utils/teams';

export const QUIET_LIMIT = 5;
export const QUIET_FINE = 2000;

// ── 🤐 Too quiet ─────────────────────────────────────────────────────
// Who a streak belongs to: each player, or each team in team mode.
const quietKeys = (presentIds: string[], teams?: TeamSide[] | null): string[] =>
    teams?.length
        ? teams.filter((t) => t.memberIds.some((id) => presentIds.includes(id))).map((t) => t.id)
        : presentIds;

// Who pays a team's fine: its first member still in the game (team money
// is its members' money added up, so it comes off the team's total).
const payerOf = (key: string, presentIds: string[], teams?: TeamSide[] | null): string | undefined =>
    teams?.length ? teams.find((t) => t.id === key)?.memberIds.find((id) => presentIds.includes(id)) : key;

// The quiet streak key for a player (their team's, in team mode).
export const quietKeyOf = (playerId: string, teams?: TeamSide[] | null): string | undefined =>
    teams?.length ? teamOfPlayer(teams, playerId)?.id : playerId;

export type QuietStep = { quiet: Record<string, number>; fines: Record<string, number> };

// After a round: answering resets your streak, staying quiet adds one, and
// the 5th quiet question in a row costs ₹2,000 (then it starts again).
// A golden tile doesn't count (only the picker may answer), and nor does a
// question nobody answered at all (nobody dared: no one is singled out).
export const quietStep = (
    quiet: Record<string, number> | undefined,
    round: Pick<QuizBoardRound, 'buzzOrder' | 'picks' | 'golden'>,
    presentIds: string[],
    teams?: TeamSide[] | null
): QuietStep | null => {
    if (round.golden) return null;
    const answered = new Set([...(round.buzzOrder ?? []), ...Object.keys(round.picks ?? {})]);
    if (answered.size === 0) return null;
    const next: Record<string, number> = { ...(quiet ?? {}) };
    const fines: Record<string, number> = {};
    for (const key of quietKeys(presentIds, teams)) {
        const members = teams?.length ? teams.find((t) => t.id === key)?.memberIds ?? [] : [key];
        if (members.some((id) => answered.has(id))) {
            next[key] = 0;
            continue;
        }
        const n = (next[key] ?? 0) + 1;
        if (n >= QUIET_LIMIT) {
            const payer = payerOf(key, presentIds, teams);
            if (payer) fines[payer] = (fines[payer] ?? 0) - QUIET_FINE;
            next[key] = 0;
        } else next[key] = n;
    }
    return { quiet: next, fines };
};

// ── 🎯 Tie-breaker ───────────────────────────────────────────────────
// Right answers per player across the game (voided rounds don't count).
export const correctCounts = (rounds: QuizBoardRound[] | undefined): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const r of rounds ?? []) {
        if (r.voided) continue;
        const right = r.correct ?? (r.winnerId ? [r.winnerId] : []);
        for (const id of right) out[id] = (out[id] ?? 0) + 1;
    }
    return out;
};

// The two players who must play a tie-breaker, or null. Ranked by money;
// on equal money, more right answers first (so a tied leader who did
// answer doesn't trigger one). Solo games only.
export const tiebreakPair = (
    gs: Pick<QuizBoardGameState, 'money' | 'rounds' | 'teams'>,
    presentIds: string[]
): [string, string] | null => {
    if (gs.teams?.length) return null;
    if (!(gs.rounds ?? []).some((r) => !r.voided)) return null;
    if (presentIds.length < 2) return null;
    const right = correctCounts(gs.rounds);
    const order = [...presentIds].sort(
        (a, b) => (gs.money?.[b] ?? 0) - (gs.money?.[a] ?? 0) || (right[b] ?? 0) - (right[a] ?? 0)
    );
    return (right[order[0]] ?? 0) === 0 ? [order[0], order[1]] : null;
};

// A fresh multiple-choice question for the tie-breaker: one this group
// hasn't seen if possible, never one already used tonight.
export const tiebreakQuestion = (
    seenIds: string[],
    avoid: Set<string>,
    rng: () => number = Math.random
): Pick<QuizTiebreak, 'questionId' | 'prompt' | 'options' | 'answer'> | null => {
    const bank = getQuestionBank().filter((q) => !avoid.has(q.id) && q.difficulty !== 'hard');
    if (bank.length === 0) return null;
    const seen = new Set(seenIds);
    const fresh = bank.filter((q) => !seen.has(q.id));
    const pool = fresh.length ? fresh : bank;
    const q = pool[Math.floor(rng() * pool.length)];
    const inst = generateSingleCorrectInstance(q);
    return {
        questionId: q.id,
        prompt: inst.prompt,
        options: inst.options,
        answer: inst.options.find((o) => o.correct)?.text ?? '',
    };
};

export const newTiebreak = (
    players: [string, string],
    n: number,
    q: Pick<QuizTiebreak, 'questionId' | 'prompt' | 'options' | 'answer'>,
    prev?: QuizTiebreak
): QuizTiebreak => ({
    players,
    n,
    ...q,
    picks: {},
    ...(prev ? { last: { n: prev.n, answer: prev.answer, picks: prev.picks } } : {}),
    seen: [...(prev?.seen ?? []), q.questionId],
    winnerId: null,
});

// One answer. The first right answer wins at once (answers are applied
// one at a time, so "first" is whoever's tap landed first). When both
// have answered wrong, the next question is due.
export type TiebreakAfterPick =
    | { kind: 'ignored' }
    | { kind: 'won'; tb: QuizTiebreak }
    | { kind: 'wait'; tb: QuizTiebreak }
    | { kind: 'next'; tb: QuizTiebreak };

export const applyTiebreakPick = (tb: QuizTiebreak, playerId: string, option: number): TiebreakAfterPick => {
    if (tb.winnerId || !tb.players.includes(playerId) || playerId in tb.picks) return { kind: 'ignored' };
    if (!tb.options[option]) return { kind: 'ignored' };
    const picks = { ...tb.picks, [playerId]: option };
    if (tb.options[option].correct) return { kind: 'won', tb: { ...tb, picks, winnerId: playerId } };
    const bothIn = tb.players.every((id) => id in picks);
    return { kind: bothIn ? 'next' : 'wait', tb: { ...tb, picks } };
};
