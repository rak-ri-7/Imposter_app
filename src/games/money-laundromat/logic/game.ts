// src/games/money-laundromat/logic/game.ts
// 🧺 Money Laundromat: Firestore side. Every move runs the pure rules
// (rules.ts) inside a transaction on the shared server clock, so two phones
// bidding at the same moment can't both win, and a bid that lands after the
// clock is refused.
//
// Timed steps (bidding closing, answer time running out, the result moving
// on) are done by `mlTick`: the host's phone calls it the moment something is
// due, every other phone a moment later as backup (see useMlTicker).
import { doc, runTransaction } from 'firebase/firestore';
import { db } from '../../../shared/firebase/config';
import { getServerNow } from '../../../shared/firebase/time';
import { returnToMenu, scoreFields } from '../../../shared/firebase/groups';
import { resultFields } from '../../../shared/records/store';
import { placePoints } from '../../../shared/utils/leaderboard';
import { appendSeen } from '../../quiz-board/logic/board';
import type { Group, MlAnswerMode, MlGameState, MlMode, QuizBoardSize } from '../../../shared/types';
import type { QuizCategory } from '../../../shared/quiz';
import { bumpQuizTurns } from '../../../shared/quiz';
import * as R from './rules';
import { buildBoard, questionForTile } from './board';

export const isMlState = (gs: unknown): gs is MlGameState => !!gs && (gs as { game?: string }).game === 'money-laundromat';

const groupRef = (groupId: string) => doc(db, 'groups', groupId);
// Firestore refuses undefined values anywhere in a document.
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

// Run `fn` on the current game in a transaction. `fn` returns the new state,
// or null to change nothing. Extra fields (outside gameState) can ride along.
const step = async (
    groupId: string,
    fn: (gs: MlGameState, data: Group, now: number) => MlGameState | { gs: MlGameState; extra: Record<string, unknown> } | null,
): Promise<boolean> => {
    try {
        return await runTransaction(db, async (tx) => {
            const snap = await tx.get(groupRef(groupId));
            if (!snap.exists()) return false;
            const data = snap.data() as Group;
            if (data.currentGame !== 'money-laundromat' || !isMlState(data.gameState)) return false;
            const out = fn(data.gameState, data, getServerNow());
            if (!out) return false;
            const next = 'extra' in out ? out.gs : out;
            const extra = 'extra' in out ? out.extra : {};
            tx.update(groupRef(groupId), { gameState: clean(next), ...extra });
            return true;
        });
    } catch (e) {
        if (__DEV__) console.warn('[money-laundromat] move failed', e);
        return false;
    }
};

// ── START ───────────────────────────────────────────────────────────
export const startMl = async (
    group: Group,
    settings: { mode: MlMode; answerMode: MlAnswerMode; size: QuizBoardSize; categories: QuizCategory[] },
): Promise<void> => {
    const tiles = buildBoard(settings.categories, group.quizSeenIds ?? [], settings.size, settings.answerMode);
    const order = group.players.map((p) => p.id);
    const firstPicker = order[Math.floor(Math.random() * order.length)];
    const gameState = R.newGame({ ...settings, tiles, order, firstPicker });
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(groupRef(group.id));
        if (!snap.exists()) return;
        const data = snap.data() as Group;
        if (data.currentGame !== 'money-laundromat' || isMlState(data.gameState)) return;
        tx.update(groupRef(group.id), { status: 'running', gameState: clean(gameState) });
    });
};

// ── MOVES ───────────────────────────────────────────────────────────
export const mlPick = (groupId: string, playerId: string, tileIndex: number) =>
    step(groupId, (gs, data, now) => {
        if (gs.phase !== 'board') return null;
        const question = questionForTile(gs.tiles, tileIndex, data.quizSeenIds ?? [], gs.boardSize, gs.answerMode, data.quizTurns);
        if (!question) return null;
        const next = R.pickTile(gs, playerId, data.hostId === playerId, tileIndex, question, now);
        if (!next) return null;
        const seen = appendSeen(data.quizSeenIds, [question.questionId]);
        return { gs: next, extra: { quizSeenIds: seen, quizTurns: bumpQuizTurns(data.quizTurns, [question.questionId], seen) } };
    });

export const mlBid = (groupId: string, playerId: string, amount: number) =>
    step(groupId, (gs, _d, now) => R.placeBid(gs, playerId, amount, now));

export const mlPass = (groupId: string, playerId: string) =>
    step(groupId, (gs, _d, now) => R.passBid(gs, playerId, now));

export const mlAnswer = (groupId: string, playerId: string, option: number) =>
    step(groupId, (gs, _d, now) => R.answerOption(gs, playerId, option, now));

const presentIds = (data: Group) => data.players.map((p) => p.id);

export const mlJudge = (groupId: string, playerId: string, right: boolean) =>
    step(groupId, (gs, data, now) => R.judgeAnswer(gs, playerId, data.hostId, right, now, presentIds(data)));

// Whatever is due now: close bidding, time out an answer, or move on from a result.
export const mlTick = (groupId: string) =>
    step(groupId, (gs, data, now) => {
        if (gs.phase === 'bidding') return R.closeBidding(gs, now, presentIds(data));
        if (gs.phase === 'answering') return R.answerTimedOut(gs, now);
        if (gs.phase === 'result') return R.toBoard(gs, now, data.players.map((p) => p.id));
        return null;
    });

// The picker (or host) moves on from the result without waiting.
export const mlContinue = (groupId: string, playerId: string) =>
    step(groupId, (gs, data, now) => {
        if (gs.phase !== 'result') return null;
        if (playerId !== data.hostId && playerId !== R.nextPicker(gs, data.players.map((p) => p.id))) return null;
        return R.toBoard({ ...gs, endsAt: now }, now, data.players.map((p) => p.id));
    });

// Host: the picker has gone quiet. Pick on their behalf by passing the turn on.
export const mlSkipPicker = (groupId: string, playerId: string) =>
    step(groupId, (gs, data) =>
        gs.phase === 'board' && data.hostId === playerId
            ? { ...gs, pickerId: R.nextPicker(gs, data.players.map((p) => p.id).filter((id) => id !== gs.pickerId)) }
            : null,
    );

export const mlEndEarly = (groupId: string, playerId: string) =>
    step(groupId, (gs, data) => (data.hostId === playerId ? R.endEarly(gs) : null));

// ── Leaderboard points, once, then back to the menu ──────────────────
export const finishMl = async (group: Group): Promise<void> => {
    try {
        await runTransaction(db, async (tx) => {
            const snap = await tx.get(groupRef(group.id));
            if (!snap.exists()) return;
            const data = snap.data() as Group;
            const gs = data.gameState;
            if (!isMlState(gs) || gs.pointsAwarded) return;
            const updates: Record<string, unknown> = { 'gameState.pointsAwarded': true };
            // Only a game where at least one machine was played counts.
            if (gs.phase === 'final' && gs.rounds.length > 0) {
                const rows = R.standings(gs, presentIds(data));
                for (const r of rows) {
                    const pts = placePoints(r.rank, { sides: rows.length, full: !gs.endedEarly });
                    if (pts > 0) Object.assign(updates, scoreFields('money-laundromat', r.playerId, pts));
                }
                Object.assign(updates, resultFields('money-laundromat', rows.map((r) => ({ id: r.playerId, score: r.white, rank: r.rank })), data.players));
            }
            tx.update(groupRef(group.id), updates);
        });
    } catch (e) {
        if (__DEV__) console.warn('[money-laundromat] finish failed', e);
    }
    await returnToMenu(group.id);
};
