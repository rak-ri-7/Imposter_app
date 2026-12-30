// ── SHOWDOWNS (Firestore) ─────────────────────────────────────────────
// Rules live in showdownRules.ts. Here: starting one, the players' moves,
// settling it, and what losing costs:
//   • the final duel: the loser's bomb goes off (a life, unless a
//     Barely-Used Shield holds), same as a duel fuse running out;
//   • trial by combat: the loser takes the life hit (tbcLoserId), and the
//     host goes back to the replay as before.
import { doc, runTransaction, deleteField } from 'firebase/firestore';
import { db } from '../../../../shared/firebase/config';
import { getServerNow } from '../../../../shared/firebase/time';
import { Group, BombGameState } from '../../../../shared/types';
import { FUSE_POINTS, applyFusePoints, markDisputeOutcome } from './bombHelpers';
import { applySuperShield } from './superShield';
import { RESULT_MS, Showdown, Wire, newShowdown, settle, withPick, withTap, withVote } from './showdownRules';

const showdownOf = (gs: BombGameState): Showdown | undefined => gs.showdown as Showdown | undefined;
const nameIn = (players: { id: string; name: string }[]) => (id: string) =>
    players.find((p) => p.id === id)?.name ?? 'Someone';

// Everyone not in the showdown judges Name 3 (ghosts included), except
// phones the starting phone sees as away.
const judgesFor = (players: { id: string }[], a: string, b: string, away: string[] = []): string[] =>
    players.map((p) => p.id).filter((id) => id !== a && id !== b && !away.includes(id));

// Judges who've left the group since the showdown started.
const leftGroup = (s: Showdown, players: { id: string }[]): string[] =>
    (s.judges ?? []).filter((j) => !players.some((p) => p.id === j));

// Fields to start a final-duel showdown (used inside startDuel's transaction).
export const duelShowdownFields = (
    gs: BombGameState,
    players: { id: string }[],
    duellists: string[],
    away: string[] = []
): Record<string, unknown> => ({
    'gameState.phase': 'duel',
    'gameState.showdown': newShowdown({
        context: 'duel',
        a: duellists[0],
        b: duellists[1],
        judges: judgesFor(players, duellists[0], duellists[1], away),
        now: getServerNow(),
        profile: gs.profile,
    }),
});

// Trial by combat: the host starts it once the accused picks an accuser.
export const startTbcShowdown = async (groupId: string, away: string[] = []): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(groupRef);
        if (!snap.exists()) return;
        const data = snap.data() as Group;
        const gs = data.gameState as BombGameState;
        const c = gs.tbcChallenge;
        if (gs.phase !== 'penalty' || !c || showdownOf(gs) || gs.tbcLoserId) return;
        tx.update(groupRef, {
            'gameState.showdown': newShowdown({
                context: 'tbc',
                a: c.accusedId,
                b: c.opponentId,
                judges: judgesFor(data.players, c.accusedId, c.opponentId, away),
                now: getServerNow(),
                profile: gs.profile,
            }),
        });
    });
};

// One move, then settle if that decides it.
const move = async (groupId: string, apply: (s: Showdown) => Showdown | null): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    try {
        await runTransaction(db, async (tx) => {
            const snap = await tx.get(groupRef);
            if (!snap.exists()) return;
            const data = snap.data() as Group;
            const gs = data.gameState as BombGameState;
            const s = showdownOf(gs);
            if (!s) return;
            const next = apply(s);
            if (!next) return;
            const settled = settle(next, getServerNow(), nameIn(data.players), Math.random, leftGroup(next, data.players)) ?? next;
            tx.update(groupRef, { 'gameState.showdown': settled });
        });
    } catch (e) {
        if (__DEV__) console.warn('[showdown] move failed', e);
    }
};

// 🤠 reactionMs = (server-synced tap time) − goAt, measured on the tapping phone.
export const showdownTap = (groupId: string, playerId: string, reactionMs: number) =>
    move(groupId, (s) => withTap(s, playerId, reactionMs));
export const showdownPick = (groupId: string, playerId: string, wire: Wire) =>
    move(groupId, (s) => withPick(s, playerId, wire));
export const showdownVote = (groupId: string, judgeId: string, pickId: string) =>
    move(groupId, (s) => withVote(s, judgeId, pickId));

// Time's up, or every judge still around has voted (any phone may call:
// guarded). `away`: judges this phone sees as away, not to wait for.
export const settleShowdown = async (groupId: string, away: string[] = []): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    try {
        await runTransaction(db, async (tx) => {
            const snap = await tx.get(groupRef);
            if (!snap.exists()) return;
            const data = snap.data() as Group;
            const s = showdownOf(data.gameState as BombGameState);
            if (!s || s.resolvedAt) return;
            const gone = Array.from(new Set([...leftGroup(s, data.players), ...away]));
            const settled = settle(s, getServerNow(), nameIn(data.players), Math.random, gone);
            if (settled) tx.update(groupRef, { 'gameState.showdown': settled });
        });
    } catch (e) {
        if (__DEV__) console.warn('[showdown] settle failed', e);
    }
};

// After the result card: the loser pays (any phone may call: guarded).
export const finishShowdown = async (groupId: string): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    try {
        await runTransaction(db, async (tx) => {
            const snap = await tx.get(groupRef);
            if (!snap.exists()) return;
            const data = snap.data() as Group;
            const gs = data.gameState as BombGameState;
            const s = showdownOf(gs);
            if (!s || !s.resolvedAt || s.finished || !s.loserId || !s.winnerId) return;
            if (getServerNow() < s.resolvedAt + RESULT_MS - 500) return;
            const updates: Record<string, unknown> = { 'gameState.showdown': { ...s, finished: true } };
            if (s.context === 'duel') {
                if (gs.phase !== 'duel') return;
                Object.assign(updates, duelLoss(gs, s.loserId, s.winnerId));
            } else {
                if (gs.phase !== 'penalty' || gs.tbcLoserId) return;
                Object.assign(updates, tbcLoss(gs, s.loserId));
            }
            tx.update(groupRef, updates);
        });
    } catch (e) {
        if (__DEV__) console.warn('[showdown] finish failed', e);
    }
};

const loseLife = (updates: Record<string, unknown>, gs: BombGameState, victim: string) => {
    const newLives = Math.max(0, (gs.lives[victim] ?? 0) - 1);
    updates['gameState.lives'] = { ...gs.lives, [victim]: newLives };
    updates['gameState.lastLifeLostPlayerId'] = victim;
    if (newLives === 0 && !gs.ghosts.includes(victim)) {
        updates['gameState.ghosts'] = [...gs.ghosts, victim];
        updates['gameState.ghostEvents'] = [...(gs.ghostEvents ?? []), victim];
        if (!(gs.everGhosted ?? []).includes(victim)) {
            updates['gameState.everGhosted'] = [...(gs.everGhosted ?? []), victim];
        }
    }
};

// Final duel: same ending as a duel fuse going off on the loser.
const duelLoss = (gs: BombGameState, victim: string, survivor: string): Record<string, unknown> => {
    const updates: Record<string, unknown> = {
        'gameState.phase': 'exploded',
        'gameState.defused': false,
        'gameState.currentHolderId': victim,
        'gameState.explodedPlayerId': victim,
        'gameState.wireChoice': deleteField(),
    };
    if (!applySuperShield(updates, gs, victim)) loseLife(updates, gs, victim);
    applyFusePoints(updates, gs, survivor, FUSE_POINTS.WIRE_DEFUSED, 'Won the showdown!');
    return updates;
};

// Trial by combat: the loser takes the hit; the screen shows the result.
const tbcLoss = (gs: BombGameState, loserId: string): Record<string, unknown> => {
    const updates: Record<string, unknown> = { 'gameState.tbcLoserId': loserId };
    loseLife(updates, gs, loserId);
    const c = gs.tbcChallenge;
    if (c) {
        markDisputeOutcome(updates, gs, c.accusedId, loserId === c.accusedId ? 'tbc-lost' : 'tbc-won', {
            tbcOpponentId: c.opponentId,
        });
    }
    return updates;
};
