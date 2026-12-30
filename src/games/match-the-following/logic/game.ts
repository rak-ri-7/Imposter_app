// ✏️ Match the Following: Firestore side. Every move runs the pure engine
// (engine.ts) inside a transaction. Timed steps re-check, inside the
// transaction, that their time is really up on the server clock (or that
// everyone still here is done), so a fast phone can't cut a phase short.
import { doc, runTransaction, Transaction, updateDoc } from 'firebase/firestore';
import { db } from '../../../shared/firebase/config';
import { getServerNow, isTimeSynced, syncServerTimeOffset } from '../../../shared/firebase/time';
import { returnToMenu, scoreFields } from '../../../shared/firebase/groups';
import { resultFields } from '../../../shared/records/store';
import type { Group, MtfDeck, MtfGameState, MtfMode } from '../../../shared/types';
import * as E from './engine';

export const isMtfState = (gs: unknown): gs is MtfGameState =>
    !!gs && (gs as { game?: string }).game === 'match-the-following';

// Firestore refuses undefined values anywhere in a document.
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

const read = async (tx: Transaction, groupId: string) => {
    const groupRef = doc(db, 'groups', groupId);
    const snap = await tx.get(groupRef);
    if (!snap.exists()) return null;
    const data = snap.data() as Group;
    if (!isMtfState(data.gameState)) return null;
    return { groupRef, data, gs: data.gameState };
};

type Result = { success: boolean; reason?: string };

const step = async (
    groupId: string,
    fn: (gs: MtfGameState, data: Group) => { ok: true; gs: MtfGameState } | { ok: false; reason: string } | null
): Promise<Result> => {
    let result: Result = { success: false, reason: 'stale' };
    try {
        await runTransaction(db, async (tx) => {
            result = { success: false, reason: 'stale' };
            const cur = await read(tx, groupId);
            if (!cur) return;
            const r = fn(cur.gs, cur.data);
            if (!r) return;
            if (!r.ok) {
                result = { success: false, reason: r.reason };
                return;
            }
            const update: Record<string, unknown> = { gameState: clean(r.gs) };
            // A new situation came up: remember that this group has played it.
            if (r.gs.questionId && r.gs.questionId !== cur.gs.questionId)
                update.mtfSeenIds = appendSeen(cur.data.mtfSeenIds, r.gs.questionId);
            tx.update(cur.groupRef, update);
            result = { success: true };
        });
    } catch (e) {
        if (__DEV__) console.warn('[match-the-following] transaction failed', e);
        result = { success: false, reason: 'Network trouble. Try again.' };
    }
    return result;
};

// The group's played situations, oldest first (enough to cover the bank).
const SEEN_LIMIT = 1500;
const appendSeen = (seen: string[] | undefined, id: string): string[] =>
    [...(seen ?? []).filter((x) => x !== id), id].slice(-SEEN_LIMIT);

const present = (data: Group) => data.players.map((p) => p.id);
const due = (gs: MtfGameState, data: Group) => E.isDue(gs, getServerNow(), present(data));

// ── Start ────────────────────────────────────────────────────────────
export const startMtf = async (group: Group, roundsTotal: number, deck: MtfDeck, mode: MtfMode = 'type'): Promise<void> => {
    // Deadlines are set from this phone's clock: check it against the server's first.
    if (!isTimeSynced()) await syncServerTimeOffset(group.id);
    await runTransaction(db, async (tx) => {
        const groupRef = doc(db, 'groups', group.id);
        const snap = await tx.get(groupRef);
        if (!snap.exists()) return;
        const data = snap.data() as Group;
        if (isMtfState(data.gameState) && data.gameState.phase !== 'over') return; // already running
        if (data.players.length < E.MIN_PLAYERS) return;
        const gs = E.newGame(data.players.map((p) => p.id), roundsTotal, deck, getServerNow(), Math.random, undefined, mode, data.mtfSeenIds ?? []);
        tx.update(groupRef, { gameState: clean(gs), status: 'playing', mtfSeenIds: appendSeen(data.mtfSeenIds, gs.questionId) });
    });
};

// ── Players ──────────────────────────────────────────────────────────
export const mtfAnswer = (groupId: string, playerId: string, input: E.AnswerInput) =>
    step(groupId, (gs) => E.submitAnswer(gs, playerId, input, getServerNow()));

// A board is saved as a plain write to this player's own slots, not a
// transaction that rewrites the whole game. With everyone drawing lines at
// once, whole-game transactions collided and retried, and a save that ran
// out of retries was dropped: the board that got scored was an older one
// than the player could see. A plain write lands on this phone at once,
// waits out a network blip, never collides with other players' boards, and
// one phone's writes reach the server in order, so the newest board wins.
// The checks use the latest state this phone has.
export const mtfSaveBoard = async (
    groupId: string,
    playerId: string,
    gs: MtfGameState,
    lines: Record<string, string>,
    lock: boolean,
    rev: number
): Promise<Result> => {
    const r = E.submitBoard(gs, playerId, lines, lock, rev);
    if (!r.ok) return { success: false, reason: r.reason };
    const update: Record<string, unknown> = {
        [`gameState.lines.${playerId}`]: r.gs.lines[playerId] ?? {},
        [`gameState.boardRev.${playerId}`]: rev,
        // the round this board is for: a save that arrives late, after the
        // next round has begun, is then ignored instead of locking them in
        [`gameState.boardRound.${playerId}`]: gs.round,
        [`gameState.locked.${playerId}`]: lock,
    };
    try {
        await updateDoc(doc(db, 'groups', groupId), update);
        return { success: true };
    } catch (e) {
        if (__DEV__) console.warn('[match-the-following] board save failed', e);
        return { success: false, reason: 'Network trouble. Try again.' };
    }
};

// ── Timed steps (host first, everyone else as backup) ────────────────
export const mtfToMatch = (groupId: string, seq: number) =>
    step(groupId, (gs, data) => (gs.phase === 'answer' && gs.seq === seq && due(gs, data) ? { ok: true, gs: E.toMatch(gs, getServerNow(), Math.random, present(data)) } : null));

export const mtfToReveal = (groupId: string, seq: number) =>
    step(groupId, (gs, data) => (gs.phase === 'match' && gs.seq === seq && due(gs, data) ? { ok: true, gs: E.toReveal(gs, getServerNow()) } : null));

// The reveal ran its course, or the host tapped "Skip" (`playerId`).
export const mtfToRoundEnd = (groupId: string, seq: number, playerId?: string) =>
    step(groupId, (gs, data) => {
        if (gs.phase !== 'reveal' || gs.seq !== seq) return null;
        if (playerId ? data.hostId !== playerId : !due(gs, data)) return null;
        return { ok: true, gs: E.toRoundEnd(gs, getServerNow()) };
    });

// The summary's timer ran out, or the host tapped "Next round" (`playerId`).
export const mtfNextRound = (groupId: string, round: number, playerId?: string) =>
    step(groupId, (gs, data) => {
        if (gs.phase !== 'roundEnd' || gs.round !== round) return null;
        if (playerId ? data.hostId !== playerId : !due(gs, data)) return null;
        return { ok: true, gs: E.nextRound(gs, present(data), getServerNow()) };
    });

// ── Host: move on without players who've dropped out ────────────────
// Everyone still playing has answered (or locked in), and the only ones
// left are players whose phones have dropped out: the host can move on
// instead of waiting out the timer. `skipIds` are the dropped players, as
// the host's phone sees them; everyone else must really be done. In the
// answer phase they're taken off this round's boards (as if they'd left);
// in the match phase their board counts as it is. They're back in from the
// next round if they return.
export const mtfMoveOnWithout = (groupId: string, hostId: string, seq: number, skipIds: string[]) =>
    step(groupId, (gs, data) => {
        if (data.hostId !== hostId || gs.seq !== seq || !skipIds.length) return null;
        const rest = present(data).filter((id) => !skipIds.includes(id));
        if (!rest.some((id) => gs.seats.includes(id))) return null;
        if (gs.phase === 'answer' && E.allAnswered(gs, rest))
            return { ok: true, gs: E.toMatch(gs, getServerNow(), Math.random, rest) };
        if (gs.phase === 'match' && E.allLocked(gs, rest)) return { ok: true, gs: E.toReveal(gs, getServerNow()) };
        return null;
    });

// ── Host: stop now ───────────────────────────────────────────────────
export const endMtfEarly = async (groupId: string): Promise<void> => {
    await step(groupId, (gs) => (gs.phase === 'over' ? null : { ok: true, gs: E.endEarly(gs) }));
};

// ── Leaderboard points, once, then back to the menu ────────────────────
export const finishMtf = async (group: Group): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, group.id);
        if (!cur) return;
        const { gs, groupRef, data } = cur;
        if (gs.pointsAwarded) return;
        const updates: Record<string, unknown> = { 'gameState.pointsAwarded': true };
        if (gs.phase === 'over') {
            const rows = E.standings(gs, present(data));
            for (const s of rows) {
                if (s.points > 0) Object.assign(updates, scoreFields('match-the-following', s.playerId, s.points));
            }
            // 🏆 For records (bests, wins, trophies, the crew's Hall of Fame)
            if (rows.some((s) => s.points > 0))
                Object.assign(updates, resultFields('match-the-following', rows.map((s) => ({ id: s.playerId, score: s.score, rank: s.rank })), data.players, E.awards(gs, present(data))));
        }
        tx.update(groupRef, updates);
    });
    await returnToMenu(group.id);
};
