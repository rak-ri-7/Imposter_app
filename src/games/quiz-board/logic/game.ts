// src/games/quiz-board/logic/game.ts
// Every write except an answer goes through a transaction that re-checks the
// phase first, so a late tap or a second device acting at once is a no-op.
// Answers are plain writes (see pickOption).
import {
    doc,
    runTransaction,
    updateDoc,
    serverTimestamp,
    increment,
    Timestamp,
    Transaction,
} from 'firebase/firestore';
import { db } from '../../../shared/firebase/config';
import { returnToMenu, scoreFields } from '../../../shared/firebase/groups';
import { resultFields } from '../../../shared/records/store';
import type {
    Group,
    QuizBoardGameState,
    QuizBoardMode,
    QuizBoardSize,
    QuizBoardRound,
    TeamSide,
} from '../../../shared/types';
import { rankTeams, sessionTeamSides, teamOfPlayer } from '../../../shared/utils/teams';
import { placePoints } from '../../../shared/utils/leaderboard';
import type { QuizCategory } from '../../../shared/quiz';
import { bumpQuizTurns, quizTurnOf } from '../../../shared/quiz';
import {
    appendSeen,
    buildBoard,
    clampWager,
    currentPicks,
    findQuestion,
    doubleMoneyActive,
    goldenMaxWager,
    instanceForTile,
    replacementQuestionId,
    DEFAULT_WINDOW_MS,
    LOCK_MS,
} from './board';
export { currentPicks } from './board';
import { applyTiebreakPick, newTiebreak, quietStep, tiebreakPair, tiebreakQuestion } from './fairPlay';

export const toMillis = (ts: Timestamp | number | null | undefined): number | null => {
    if (!ts) return null;
    if (typeof ts === 'number') return ts;
    return typeof ts.toMillis === 'function' ? ts.toMillis() : null;
};

// Buzz queue in server-time order. Buzzes the server hasn't stamped yet
// (null for a moment after tapping) go last until they resolve.
export const buzzOrder = (buzzes: QuizBoardGameState['buzzes']): string[] =>
    Object.entries(buzzes ?? {})
        .map(([id, ts]) => ({ id, ms: toMillis(ts) }))
        .sort((a, b) => (a.ms ?? Infinity) - (b.ms ?? Infinity))
        .map((b) => b.id);

export const isQuizBoardState = (gs: unknown): gs is QuizBoardGameState =>
    !!gs && (gs as { game?: string }).game === 'quiz-board';

// ── CLOCKS ──────────────────────────────────────────────────────────
// Deadlines are written using the writing phone's idea of server time. If
// that phone's clock is off, the deadline is off too (a phone running
// behind would make every question expire the moment it opens). So each
// timer write also stores Firestore's own timestamp and what the writer
// believed the time was; the difference is that phone's error, removed here.
// `forMs` is the deadline being written: the correction applies to that
// deadline only, never to one written later by a phone without the stamp.
const stampClock = (serverNow: number, forMs: number | null) => ({
    'gameState.clockAt': serverTimestamp(),
    'gameState.clockWriterNow': serverNow,
    'gameState.clockFor': forMs,
});

export const clockSkew = (gs: QuizBoardGameState, forMs: number): number => {
    const at = toMillis(gs.clockAt);
    return at !== null && typeof gs.clockWriterNow === 'number' && gs.clockFor === forMs
        ? at - gs.clockWriterNow
        : 0;
};

// Was this deadline written with a clock stamp? (No = an older app version.)
export const isStamped = (gs: QuizBoardGameState, ms: number | null | undefined): boolean =>
    typeof ms === 'number' && gs.clockFor === ms;

// endsAt / lockEndsAt corrected for the writer's clock error.
export const deadlineOf = (
    gs: QuizBoardGameState,
    ms: number | null | undefined
): number | null => (typeof ms === 'number' ? ms + clockSkew(gs, ms) : null);

const read = async (tx: Transaction, groupId: string) => {
    const groupRef = doc(db, 'groups', groupId);
    const snap = await tx.get(groupRef);
    if (!snap.exists()) return null;
    const data = snap.data() as Group;
    if (!isQuizBoardState(data.gameState)) return null;
    return { groupRef, data, gs: data.gameState };
};

// ── START ───────────────────────────────────────────────────────────

export const startQuizBoard = async (
    group: Group,
    settings: { mode: QuizBoardMode; categories: QuizCategory[]; size: QuizBoardSize; asTeams?: boolean }
): Promise<void> => {
    const tiles = buildBoard(
        settings.categories,
        group.quizSeenIds ?? [],
        settings.size,
        settings.mode
    );
    const players = group.players;
    // Team mode: one answer per team, money adds up per team.
    const teams = settings.asTeams ? sessionTeamSides(group) : null;
    const pickable = teams ? players.filter((p) => teamOfPlayer(teams, p.id)) : players;
    const picker = pickable[Math.floor(Math.random() * pickable.length)];

    const gameState: QuizBoardGameState = {
        game: 'quiz-board',
        mode: settings.mode,
        boardSize: settings.size,
        phase: 'board',
        categories: settings.categories,
        tiles,
        pickerId: picker.id,
        current: null,
        windowMs: DEFAULT_WINDOW_MS,
        endsAt: null,
        isPaused: false,
        pausedRemainingMs: null,
        lockEndsAt: null,
        forceEnded: false,
        buzzes: {},
        picks: {},
        money: Object.fromEntries(players.map((p) => [p.id, 0])),
        rounds: [],
        pointsAwarded: false,
        teams,
    };

    await runTransaction(db, async (tx) => {
        const groupRef = doc(db, 'groups', group.id);
        const snap = await tx.get(groupRef);
        if (!snap.exists()) return;
        const data = snap.data() as Group;
        if (data.currentGame !== 'quiz-board' || isQuizBoardState(data.gameState)) return;
        tx.update(groupRef, { status: 'running', gameState });
    });
};

// ── PICK A TILE ─────────────────────────────────────────────────────

export const pickTile = async (
    groupId: string,
    playerId: string,
    tileIndex: number,
    serverNow: number
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, data, groupRef } = cur;
        if (gs.phase !== 'board') return;
        if (playerId !== gs.pickerId && playerId !== data.hostId) return;
        const boardTile = gs.tiles[tileIndex];
        if (!boardTile || boardTile.used) return;
        // 🌐 The board was built on the host's phone, which may have a newer
        // online pack than this one. If this phone doesn't have the tile's
        // question, it plays an equivalent one it does have (same category
        // and row) instead of getting stuck.
        let tile = boardTile;
        if (!findQuestion(tile.questionId)) {
            const swap = replacementQuestionId(gs.tiles, tileIndex, data.quizSeenIds ?? [], gs.boardSize, gs.mode);
            if (!swap) return;
            tile = { ...tile, questionId: swap };
        }

        // Double Money: the last few tiles are worth twice their value.
        const double = doubleMoneyActive(gs.tiles, gs.boardSize);
        const current = {
            ...instanceForTile(tile, tileIndex, quizTurnOf(data.quizTurns, tile.questionId)),
            value: tile.value * (double ? 2 : 1),
            ...(double ? { double: true } : {}),
            // Golden tile: the picker bets first, then only they answer.
            ...(tile.golden ? { golden: { playerId: gs.pickerId, at: serverNow } } : {}),
        };
        tx.update(groupRef, {
            'gameState.phase': tile.golden ? 'golden-wager' : 'question',
            'gameState.current': current,
            'gameState.endsAt': tile.golden ? null : serverNow + gs.windowMs,
            ...stampClock(serverNow, tile.golden ? null : serverNow + gs.windowMs),
            'gameState.isPaused': false,
            'gameState.pauseReason': null,
            'gameState.pausedRemainingMs': null,
            'gameState.lockEndsAt': null,
            'gameState.forceEnded': false,
            'gameState.buzzes': {},
            'gameState.picks': {},
            quizSeenIds: appendSeen(data.quizSeenIds, [tile.questionId]),
            quizTurns: bumpQuizTurns(data.quizTurns, [tile.questionId], appendSeen(data.quizSeenIds, [tile.questionId])),
        });
    });
};

// ── GOLDEN TILE BET ─────────────────────────────────────────────────
// Placed before the question is shown, by the picker alone: nobody else,
// not even the host, can choose or change their bet. Then the question starts.
export const placeGoldenWager = async (
    groupId: string,
    playerId: string,
    wager: number,
    serverNow: number
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, groupRef } = cur;
        const golden = gs.current?.golden;
        if (gs.phase !== 'golden-wager' || !golden) return;
        if (playerId !== golden.playerId) return;
        const max = goldenMaxWager(gs.boardSize, !!gs.current?.double);
        const bet = clampWager(wager, max);
        tx.update(groupRef, {
            'gameState.phase': 'question',
            'gameState.current.golden.wager': bet,
            'gameState.current.value': bet,
            'gameState.endsAt': serverNow + gs.windowMs,
            ...stampClock(serverNow, serverNow + gs.windowMs),
            'gameState.buzzes': {},
            'gameState.picks': {},
        });
    });
};

// The picker passes on the bet: the tile plays as a normal tile at its
// value, open to everyone. If the picker has gone quiet for a whole
// GOLDEN_HOST_WAIT_MS, the host can pass for them so the game isn't stuck
// (but never bet for them).
export const GOLDEN_HOST_WAIT_MS = 60_000;
export const hostMayPassGolden = (golden: { at?: number } | undefined, serverNow: number): boolean =>
    !!golden && (golden.at === undefined || serverNow - golden.at >= GOLDEN_HOST_WAIT_MS);
export const passGoldenTile = async (
    groupId: string,
    playerId: string,
    serverNow: number
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, data, groupRef } = cur;
        const current = gs.current;
        const golden = current?.golden;
        if (gs.phase !== 'golden-wager' || !current || !golden) return;
        if (playerId !== golden.playerId && !(playerId === data.hostId && hostMayPassGolden(golden, serverNow))) return;
        const { golden: _drop, ...normal } = current;
        tx.update(groupRef, {
            'gameState.phase': 'question',
            'gameState.current': { ...normal, goldenPassedBy: golden.playerId },
            'gameState.endsAt': serverNow + gs.windowMs,
            ...stampClock(serverNow, serverNow + gs.windowMs),
            'gameState.buzzes': {},
            'gameState.picks': {},
        });
    });
};

// ── DURING THE QUESTION ─────────────────────────────────────────────

export const buzzIn = async (groupId: string, playerId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, groupRef } = cur;
        if (gs.phase !== 'question' || gs.isPaused || gs.mode !== 'buzzer') return;
        if (gs.current?.golden) return; // golden tile: only the picker answers, aloud
        if (gs.buzzes && playerId in gs.buzzes) return;
        if (gs.teams?.length) {
            // Team mode: one buzz per team, and players not on a team watch.
            const team = teamOfPlayer(gs.teams, playerId);
            if (!team || team.memberIds.some((id) => id in (gs.buzzes ?? {}))) return;
        }
        tx.update(groupRef, { [`gameState.buzzes.${playerId}`]: serverTimestamp() });
    });
};

// An answer is a plain write to this player's own slot, not a transaction.
// When everyone taps at once, transactions on the one group document collide
// and retry, and on a weak connection they fail outright, so a tap could be
// lost. A plain write lands on this phone at once (the option lights up),
// waits out a network blip, and never collides with other players' answers.
// The checks below use the latest state this phone has; scoring (endRound)
// re-checks the tile, the team rule and the golden picker.
export const pickOption = async (
    groupId: string,
    playerId: string,
    option: number,
    gs: QuizBoardGameState
): Promise<void> => {
    if (gs.phase !== 'question' || gs.isPaused || gs.mode !== 'options' || !gs.current) return;
    if (gs.current.golden && gs.current.golden.playerId !== playerId) return;
    const picks = currentPicks(gs);
    if (playerId in picks) return;
    if (gs.teams?.length && !gs.current.golden) {
        const team = teamOfPlayer(gs.teams, playerId);
        if (!team || team.memberIds.some((id) => id in picks)) return;
    }
    await updateDoc(doc(db, 'groups', groupId), {
        [`gameState.picks.${playerId}`]: { option, at: serverTimestamp(), q: gs.current.tileIndex },
    });
};

// reason 'host' = the host's Pause button; 'away' = a player dropped out.
export const pauseQuestion = async (
    groupId: string,
    serverNow: number,
    reason: 'host' | 'away' = 'host'
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, groupRef } = cur;
        const endsAt = deadlineOf(gs, gs.endsAt);
        if (gs.phase !== 'question' || gs.isPaused || endsAt === null) return;
        tx.update(groupRef, {
            'gameState.isPaused': true,
            'gameState.pauseReason': reason,
            // clamped: a pausing phone with a bad clock can't zero or inflate it
            'gameState.pausedRemainingMs': Math.min(gs.windowMs, Math.max(0, endsAt - serverNow)),
        });
    });
};

// The host's Resume button resumes any pause. The automatic resume
// (reason 'away') only undoes a pause that a drop-out caused, never one
// the host chose.
export const resumeQuestion = async (
    groupId: string,
    serverNow: number,
    reason: 'host' | 'away' = 'host'
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, groupRef } = cur;
        if (gs.phase !== 'question' || !gs.isPaused) return;
        if (reason === 'away' && gs.pauseReason !== 'away') return;
        tx.update(groupRef, {
            'gameState.isPaused': false,
            'gameState.pauseReason': null,
            'gameState.endsAt': serverNow + (gs.pausedRemainingMs ?? 0),
            'gameState.pausedRemainingMs': null,
            ...stampClock(serverNow, serverNow + (gs.pausedRemainingMs ?? 0)),
        });
    });
};

// Host carries on without players who dropped out. `lastSeen` is each
// one's last check-in, so the choice lapses once they check in again.
export const continueWithoutAwayQuiz = async (
    groupId: string,
    requesterId: string,
    lastSeen: Record<string, number>
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur || cur.data.hostId !== requesterId) return;
        const updates: Record<string, unknown> = {};
        for (const [id, ms] of Object.entries(lastSeen)) {
            updates[`gameState.awayIgnored.${id}`] = ms;
        }
        if (Object.keys(updates).length > 0) tx.update(cur.groupRef, updates);
    });
};

// A question timer written without a clock stamp (a phone on an older app
// version) can't be trusted: its writer's clock may be way off. The host
// restarts that timer from its own clock, for that exact question only.
export const restampQuestion = async (
    groupId: string,
    serverNow: number,
    expectedEndsAt: number
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, groupRef } = cur;
        if (gs.phase !== 'question' || gs.isPaused) return;
        if (gs.endsAt !== expectedEndsAt || gs.clockFor === gs.endsAt) return;
        const endsAt = serverNow + gs.windowMs;
        tx.update(groupRef, { 'gameState.endsAt': endsAt, ...stampClock(serverNow, endsAt) });
    });
};

// Timer ran out, everyone answered, or the host ended it early.
// `expectedEndsAt` (the raw endsAt the caller saw) makes an automatic close
// apply only to that exact question: a slow phone acting on an old
// snapshot can't close the next question the moment it opens.
export const closeQuestion = async (
    groupId: string,
    serverNow: number,
    forced: boolean,
    expectedEndsAt?: number | null
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, groupRef } = cur;
        if (gs.phase !== 'question') return;
        if (expectedEndsAt !== undefined && (gs.endsAt ?? null) !== expectedEndsAt) return;
        if (!forced && gs.isPaused) return;
        tx.update(groupRef, {
            ...stampClock(serverNow, serverNow + LOCK_MS),
            'gameState.phase': 'locking',
            'gameState.lockEndsAt': serverNow + LOCK_MS,
            'gameState.isPaused': false,
            'gameState.forceEnded': forced,
        });
    });
};

// ── SCORING ─────────────────────────────────────────────────────────

const buzzerDeltas = (order: string[], winnerId: string | null, value: number) => {
    const deltas: Record<string, number> = {};
    for (const id of order) deltas[id] = id === winnerId ? value : -value;
    return deltas;
};

// Writes a finished round: money, tile, next picker, phase 'result'.
const finishRound = (
    tx: Transaction,
    cur: NonNullable<Awaited<ReturnType<typeof read>>>,
    round: QuizBoardRound
) => {
    const { gs, groupRef, data } = cur;
    const tiles = gs.tiles.map((t, i) => (i === round.tileIndex ? { ...t, used: true } : t));
    // 🤐 Quiet streaks: answering resets yours; the 5th quiet question in a
    // row costs ₹2,000. Kept apart from `deltas` so a host correction
    // (which rewrites deltas) never touches it; a void undoes both.
    const quiet = quietStep(gs.quiet, round, data.players.map((p) => p.id), gs.teams);
    const fines = quiet?.fines ?? {};
    const scored: QuizBoardRound = quiet
        ? {
              ...round,
              quietBefore: { ...(gs.quiet ?? {}) },
              ...(Object.keys(fines).length ? { quietFines: fines } : {}),
          }
        : round;
    const updates: Record<string, unknown> = {
        'gameState.phase': 'result',
        'gameState.tiles': tiles,
        'gameState.rounds': [...(gs.rounds ?? []), scored],
        'gameState.pickerId': round.winnerId ?? gs.pickerId,
    };
    if (quiet) updates['gameState.quiet'] = quiet.quiet;
    const money: Record<string, number> = {};
    for (const [id, d] of [...Object.entries(round.deltas), ...Object.entries(fines)]) money[id] = (money[id] ?? 0) + d;
    for (const [id, d] of Object.entries(money)) {
        if (d !== 0) updates[`gameState.money.${id}`] = increment(d);
    }
    tx.update(groupRef, updates);
};

// After the silent pause: options mode scores itself; buzzer mode goes to
// the host's judging screen (or straight to the result if nobody buzzed).
export const revealAnswer = async (
    groupId: string,
    expectedLockEndsAt?: number | null // same idea as closeQuestion's guard
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, groupRef } = cur;
        if (gs.phase !== 'locking' || !gs.current) return;
        if (expectedLockEndsAt !== undefined && (gs.lockEndsAt ?? null) !== expectedLockEndsAt) return;
        const tile = gs.tiles[gs.current.tileIndex];
        const value = gs.current.value ?? tile.value;
        const golden = gs.current.golden;

        const base = {
            tileIndex: gs.current.tileIndex,
            questionId: gs.current.questionId,
            value,
            answer: gs.current.answer,
            mode: gs.mode,
            forceEnded: !!gs.forceEnded,
            pickerBefore: gs.pickerId,
            ...(golden ? { golden: true } : {}),
            ...(gs.current.double ? { double: true } : {}),
        };

        // Golden tile, buzzer mode: the picker answered aloud; host marks it.
        if (golden && gs.mode === 'buzzer') {
            tx.update(groupRef, { 'gameState.phase': 'judging' });
            return;
        }
        // Golden tile, options mode: right wins the bet, wrong or no answer loses it.
        if (golden) {
            const correctIndex = gs.current.options.findIndex((o) => o.correct);
            const pick = currentPicks(gs)[golden.playerId]?.option;
            const right = pick === correctIndex;
            finishRound(tx, cur, {
                ...base,
                winnerId: right ? golden.playerId : null,
                deltas: { [golden.playerId]: right ? value : -value },
                correct: right ? [golden.playerId] : [],
                buzzOrder: [golden.playerId],
                picks: pick === undefined ? {} : { [golden.playerId]: pick },
            });
            return;
        }

        if (gs.mode === 'buzzer') {
            const order = buzzOrder(gs.buzzes);
            if (order.length > 0) {
                tx.update(groupRef, { 'gameState.phase': 'judging' });
                return;
            }
            finishRound(tx, cur, { ...base, winnerId: null, deltas: {}, correct: [], buzzOrder: [] });
            return;
        }

        // Options: fastest correct wins the tile value, every wrong pick
        // loses it, slower correct picks and non-answers are 0.
        const correctIndex = gs.current.options.findIndex((o) => o.correct);
        let entries = Object.entries(currentPicks(gs))
            .map(([id, p]) => ({
                id,
                option: p.option,
                ms: toMillis(p.at) ?? Infinity,
            }));
        if (gs.teams?.length) {
            // Team mode: only each team's first answer counts (two teammates
            // can both get a tap in when they press at the same moment).
            const firstOfTeam = new Map<string, (typeof entries)[number]>();
            for (const e of [...entries].sort((a, b) => a.ms - b.ms)) {
                const team = teamOfPlayer(gs.teams, e.id);
                if (team && !firstOfTeam.has(team.id)) firstOfTeam.set(team.id, e);
            }
            entries = [...firstOfTeam.values()];
        }
        const winner =
            entries
                .filter((e) => e.option === correctIndex)
                .sort((a, b) => a.ms - b.ms)[0]?.id ?? null;
        const deltas: Record<string, number> = {};
        for (const e of entries) {
            if (e.option !== correctIndex) deltas[e.id] = -value;
            else if (e.id === winner) deltas[e.id] = value;
        }
        finishRound(tx, cur, {
            ...base,
            winnerId: winner,
            deltas,
            correct: entries.filter((e) => e.option === correctIndex).map((e) => e.id),
            buzzOrder: [],
            picks: Object.fromEntries(entries.map((e) => [e.id, e.option])),
        });
    });
};

// Buzzer mode: the host names the one player who was right (or nobody).
export const judgeRound = async (groupId: string, winnerId: string | null): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs } = cur;
        if (gs.phase !== 'judging' || !gs.current) return;
        const golden = gs.current.golden;
        // Golden tile: only the picker answered, so they're the whole "queue".
        const order = golden ? [golden.playerId] : buzzOrder(gs.buzzes);
        if (winnerId && !order.includes(winnerId)) return;
        const tile = gs.tiles[gs.current.tileIndex];
        const value = gs.current.value ?? tile.value;
        finishRound(tx, cur, {
            tileIndex: gs.current.tileIndex,
            questionId: gs.current.questionId,
            value,
            answer: gs.current.answer,
            mode: 'buzzer',
            winnerId,
            deltas: buzzerDeltas(order, winnerId, value),
            correct: winnerId ? [winnerId] : [],
            buzzOrder: order,
            forceEnded: !!gs.forceEnded,
            pickerBefore: gs.pickerId,
            ...(golden ? { golden: true } : {}),
            ...(gs.current.double ? { double: true } : {}),
        });
    });
};

// ── AFTER THE ROUND: review, correct, void ──────────────────────────
// All of these act on the latest round, and only until the next tile is
// picked (phase 'result' or 'board').

const lastRoundCtx = async (tx: Transaction, groupId: string) => {
    const cur = await read(tx, groupId);
    if (!cur) return null;
    const { gs } = cur;
    if (gs.phase !== 'result' && gs.phase !== 'board') return null;
    const rounds = gs.rounds ?? [];
    const round = rounds[rounds.length - 1];
    if (!round || round.voided) return null;
    return { ...cur, rounds, round, index: rounds.length - 1 };
};

const withRound = (rounds: QuizBoardRound[], index: number, round: QuizBoardRound) =>
    rounds.map((r, i) => (i === index ? round : r));

// "Review" is only a nudge to the host — it changes nothing by itself.
export const requestReview = async (groupId: string, playerId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const ctx = await lastRoundCtx(tx, groupId);
        if (!ctx || ctx.round.mode !== 'buzzer' || playerId === ctx.data.hostId) return;
        const reviewBy = ctx.round.reviewBy ?? [];
        if (reviewBy.includes(playerId)) return;
        tx.update(ctx.groupRef, {
            'gameState.rounds': withRound(ctx.rounds, ctx.index, {
                ...ctx.round,
                reviewBy: [...reviewBy, playerId],
                reviewSeen: false,
            }),
        });
    });
};

export const dismissReview = async (groupId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const ctx = await lastRoundCtx(tx, groupId);
        if (!ctx) return;
        tx.update(ctx.groupRef, {
            'gameState.rounds': withRound(ctx.rounds, ctx.index, {
                ...ctx.round,
                reviewSeen: true,
            }),
        });
    });
};

// Host corrects a buzzer-mode call. Money moves by the difference between
// the new and old result, so nothing is applied twice.
export const correctRound = async (groupId: string, winnerId: string | null): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const ctx = await lastRoundCtx(tx, groupId);
        if (!ctx || ctx.round.mode !== 'buzzer') return;
        const { round, gs } = ctx;
        if (winnerId === round.winnerId) return;
        if (winnerId && !round.buzzOrder.includes(winnerId)) return;

        const deltas = buzzerDeltas(round.buzzOrder, winnerId, round.value);
        const updates: Record<string, unknown> = {
            'gameState.rounds': withRound(ctx.rounds, ctx.index, {
                ...round,
                winnerId,
                deltas,
                correct: winnerId ? [winnerId] : [],
                changed: true,
                reviewSeen: true,
            }),
            // whoever is now right picks next; nobody right → back to the
            // player who picked this tile
            'gameState.pickerId': winnerId ?? round.pickerBefore ?? gs.pickerId,
        };
        const ids = new Set([...Object.keys(deltas), ...Object.keys(round.deltas)]);
        for (const id of ids) {
            const diff = (deltas[id] ?? 0) - (round.deltas[id] ?? 0);
            if (diff !== 0) updates[`gameState.money.${id}`] = increment(diff);
        }
        tx.update(ctx.groupRef, updates);
    });
};

// Undo the round completely. Everyone has seen the answer, so the tile
// reopens with a different question from the same category and row.
export const voidRound = async (groupId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const ctx = await lastRoundCtx(tx, groupId);
        if (!ctx) return;
        const { round, gs, data } = ctx;

        const newId = replacementQuestionId(
            gs.tiles,
            round.tileIndex,
            data.quizSeenIds ?? [],
            gs.boardSize,
            gs.mode
        );
        const tiles = gs.tiles.map((t, i) =>
            i === round.tileIndex
                ? { ...t, used: false, questionId: newId ?? t.questionId }
                : t
        );
        const updates: Record<string, unknown> = {
            'gameState.tiles': tiles,
            'gameState.rounds': withRound(ctx.rounds, ctx.index, {
                ...round,
                voided: true,
                reviewSeen: true,
            }),
            'gameState.pickerId': round.pickerBefore ?? gs.pickerId,
        };
        const undo: Record<string, number> = {};
        for (const [id, d] of [...Object.entries(round.deltas), ...Object.entries(round.quietFines ?? {})])
            undo[id] = (undo[id] ?? 0) - d;
        for (const [id, d] of Object.entries(undo)) {
            if (d !== 0) updates[`gameState.money.${id}`] = increment(d);
        }
        // 🤐 Put the quiet streaks back as they were before this round.
        if (round.quietBefore) updates['gameState.quiet'] = round.quietBefore;
        tx.update(ctx.groupRef, updates);
    });
};

// ── MOVING ON ───────────────────────────────────────────────────────

export const continueToBoard = async (groupId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, data, groupRef } = cur;
        if (gs.phase !== 'result') return;
        const done = gs.tiles.every((t) => t.used);
        const pickerHere = data.players.some((p) => p.id === gs.pickerId);
        tx.update(groupRef, {
            ...(done ? toFinal(gs, data) : { 'gameState.phase': 'board' }),
            'gameState.current': null,
            'gameState.endsAt': null,
            'gameState.lockEndsAt': null,
            'gameState.buzzes': {},
            'gameState.picks': {},
            'gameState.pickerId': pickerHere ? gs.pickerId : data.hostId,
        });
    });
};

export const endBoardEarly = async (groupId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, data, groupRef } = cur;
        if (gs.phase !== 'board' && gs.phase !== 'result') return;
        tx.update(groupRef, {
            ...toFinal(gs, data),
            'gameState.current': null,
            // 🏆 Tiles left = not played in full: the leaderboard pays the leader only.
            ...((gs.tiles ?? []).some((t) => !t.used) ? { 'gameState.endedEarly': true } : {}),
        });
    });
};

// ── 🎯 TIE-BREAKER ──────────────────────────────────────────────────
// The board is done. If the leader got nothing right all game, they and
// 2nd place play a tie-breaker first; otherwise straight to the final.
const toFinal = (gs: QuizBoardGameState, data: Group): Record<string, unknown> => {
    const pair = tiebreakPair(gs, data.players.map((p) => p.id));
    const avoid = new Set(gs.tiles.map((t) => t.questionId));
    const q = pair ? tiebreakQuestion(data.quizSeenIds ?? [], avoid) : null;
    if (!pair || !q) return { 'gameState.phase': 'final', 'gameState.tiebreak': null };
    return {
        'gameState.phase': 'tiebreak',
        'gameState.tiebreak': newTiebreak(pair, 1, q),
        quizSeenIds: appendSeen(data.quizSeenIds, [q.questionId]),
    };
};

// The next tie-breaker question (#n+1), carrying the last one's answer.
const nextTiebreakFields = (gs: QuizBoardGameState, data: Group, tb: NonNullable<QuizBoardGameState['tiebreak']>) => {
    const avoid = new Set([...gs.tiles.map((t) => t.questionId), ...(tb.seen ?? [])]);
    const q = tiebreakQuestion(data.quizSeenIds ?? [], avoid);
    // Out of questions (practically impossible): the money leader keeps 1st.
    if (!q) return { 'gameState.phase': 'final', 'gameState.tiebreak': { ...tb, winnerId: tb.players[0] } };
    return {
        'gameState.tiebreak': newTiebreak(tb.players, tb.n + 1, q, tb),
        quizSeenIds: appendSeen(data.quizSeenIds, [q.questionId]),
    };
};

// One of the two answers. First right answer wins; both wrong = next question.
export const tiebreakPick = async (groupId: string, playerId: string, option: number): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, data, groupRef } = cur;
        const tb = gs.tiebreak;
        if (gs.phase !== 'tiebreak' || !tb) return;
        const r = applyTiebreakPick(tb, playerId, option);
        if (r.kind === 'ignored') return;
        if (r.kind === 'won') tx.update(groupRef, { 'gameState.phase': 'final', 'gameState.tiebreak': r.tb });
        else if (r.kind === 'wait') tx.update(groupRef, { 'gameState.tiebreak': r.tb });
        else tx.update(groupRef, nextTiebreakFields(gs, data, r.tb));
    });
};

// Host: someone isn't answering. Move to the next question; if one of the
// two has left the game, the one still here wins.
export const tiebreakSkip = async (groupId: string, hostId: string, n: number): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, groupId);
        if (!cur) return;
        const { gs, data, groupRef } = cur;
        const tb = gs.tiebreak;
        if (gs.phase !== 'tiebreak' || !tb || tb.n !== n || data.hostId !== hostId) return;
        const here = tb.players.filter((id) => data.players.some((p) => p.id === id));
        if (here.length < 2) {
            tx.update(groupRef, { 'gameState.phase': 'final', 'gameState.tiebreak': { ...tb, winnerId: here[0] ?? tb.players[0] } });
            return;
        }
        tx.update(groupRef, nextTiebreakFields(gs, data, tb));
    });
};

// ── STANDINGS & FINISH ──────────────────────────────────────────────

export type Standing = { playerId: string; money: number; rank: number; points: number };

// Rank by rupees (ties share a rank). Leaderboard points follow placing
// (10 / 5 / 2, shared/utils/leaderboard), so a rupee-sized score can't
// swamp the other games. `full` = false when the host ended it early.
// `first` = the tie-breaker winner: 1st whatever the money says.
export const standings = (
    money: Record<string, number>,
    players: { id: string }[],
    full = true,
    first?: string | null,
): Standing[] => {
    let rows = players
        .map((p) => ({ playerId: p.id, money: money?.[p.id] ?? 0, rank: 0, points: 0 }))
        .sort((a, b) => b.money - a.money);
    const top = first ? rows.find((r) => r.playerId === first) : undefined;
    if (top) rows = [top, ...rows.filter((r) => r !== top)];
    rows.forEach((r, i) => {
        const prev = rows[i - 1];
        r.rank = prev && prev.money === r.money && !(top && i === 1) ? prev.rank : i + 1;
        r.points = placePoints(r.rank, { sides: rows.length, full });
    });
    return rows;
};

// Team mode: each team's pot is its members' money added up. Every member
// of a team gets that team's place on the leaderboard (10 / 5 / 2).
export const teamStandings = (money: Record<string, number>, teams: TeamSide[], full = true) => {
    const people = teams.reduce((n, t) => n + t.memberIds.length, 0);
    return rankTeams(teams, (t) => t.memberIds.reduce((sum, id) => sum + (money?.[id] ?? 0), 0), true).map((r) => ({
        team: r.item,
        money: r.score,
        rank: r.place,
        points: placePoints(r.place, { sides: teams.length, players: people, full }),
    }));
};

// Adds leaderboard points exactly once, then returns everyone to the menu.
export const finishQuizBoard = async (group: Group): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await read(tx, group.id);
        if (!cur) return;
        const { gs, data, groupRef } = cur;
        if (gs.pointsAwarded) return;
        const updates: Record<string, unknown> = { 'gameState.pointsAwarded': true };
        // Only award a game that was actually played.
        if ((gs.rounds ?? []).some((r) => !r.voided) && gs.teams?.length) {
            const inGame = new Set(data.players.map((p) => p.id));
            const teams = teamStandings(gs.money, gs.teams, !gs.endedEarly);
            for (const t of teams) {
                if (t.points <= 0) continue;
                for (const id of t.team.memberIds)
                    if (inGame.has(id)) Object.assign(updates, scoreFields('quiz-board', id, t.points));
            }
            // 🏆 For records: each player gets their team's total and place
            const rows = teams.flatMap((t) => t.team.memberIds.filter((id) => inGame.has(id)).map((id) => ({ id, score: t.money, rank: t.rank })));
            Object.assign(updates, resultFields('quiz-board', rows, data.players));
        } else if ((gs.rounds ?? []).some((r) => !r.voided)) {
            const rows = standings(gs.money, data.players, !gs.endedEarly, gs.tiebreak?.winnerId);
            for (const s of rows) {
                if (s.points > 0) Object.assign(updates, scoreFields('quiz-board', s.playerId, s.points));
            }
            Object.assign(updates, resultFields('quiz-board', rows.map((s) => ({ id: s.playerId, score: s.money, rank: s.rank })), data.players));
        }
        tx.update(groupRef, updates);
    });
    await returnToMenu(group.id);
};
