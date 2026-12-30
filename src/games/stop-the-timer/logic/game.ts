// src/games/timer/logic/game.ts
import { doc, updateDoc, runTransaction, increment, serverTimestamp, Timestamp, Transaction } from 'firebase/firestore';
import { db } from '../../../shared/firebase/config';
import { Group, TeamSide, TimerGameState, TimerTally } from '../../../shared/types';
import { rankTeams, sessionTeamSides } from '../../../shared/utils/teams';
import { returnToMenu, scoreFields } from '../../../shared/firebase/groups';
import { resultFields } from '../../../shared/records/store';
import { addRoundToTally, tallyResultRows, timerStandings } from './records';
import { generateQuestionForRound } from '../data/questions';

export const COUNTDOWN_SECONDS = 10;
export const HARD_COUNTDOWN_SECONDS = 15; // hard questions need longer to work out

// Seconds to work out the answer before the hidden timer starts.
export const countdownSecondsFor = (difficulty?: string): number =>
    difficulty === 'hard' ? HARD_COUNTDOWN_SECONDS : COUNTDOWN_SECONDS;
export const MAX_TIMER_SECONDS = 34;
export const MAX_TIMER_MS = MAX_TIMER_SECONDS * 1000; // stops must land strictly before this

export const toMillis = (ts: Timestamp | number | null | undefined): number | null => {
    if (!ts) return null;
    if (typeof ts === 'number') return ts;
    return ts.toMillis();
};

// 🏆 How long a game lasts. Round points stay inside the game and decide
// the places; the leaderboard is paid once at the end (10 / 5 / 2).
export const ROUND_OPTIONS = [10, 15, 20] as const;
export const DEFAULT_ROUNDS = 10;

// The game played to the end (all its rounds)? Older games without a set
// length count as finished whenever the host ends them.
export const playedInFull = (gs: TimerGameState): boolean => !gs.totalRounds || gs.roundNumber >= gs.totalRounds;
export const isLastRound = (gs: TimerGameState): boolean => !!gs.totalRounds && gs.roundNumber >= gs.totalRounds;

// asTeams: play as the session's teams (each team scores its average
// distance from the answer). Ignored if there aren't 2 teams to play.
export const startTimerGame = async (group: Group, asTeams = false, totalRounds: number = DEFAULT_ROUNDS): Promise<void> => {
    const groupRef = doc(db, 'groups', group.id);
    const question = generateQuestionForRound(1);

    const gameState: TimerGameState = {
        question: question.question,
        answer: question.answer,
        difficulty: question.difficulty,
        phase: 'question',
        countdownStartedAt: serverTimestamp() as unknown as Timestamp,
        timerStartedAt: null,
        stops: {},
        finalStops: {},
        roundNumber: 1,
        distractionsEnabled: true,
        recentTemplates: [question.templateId],
        teams: asTeams ? sessionTeamSides(group) : null,
        totalRounds,
    };

    await updateDoc(groupRef, {
        status: 'question',
        gameState,
    });
};

const readTimerState = async (tx: Transaction, groupId: string) => {
    const groupRef = doc(db, 'groups', groupId);
    const snap = await tx.get(groupRef);
    if (!snap.exists()) return null;
    const data = snap.data() as Group;
    return { groupRef, data, gameState: data.gameState as TimerGameState };
};

// Transaction: only the first caller while the round is still in 'question'
// wins; duplicates from other devices see the phase has moved on.
export const startTimer = async (groupId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await readTimerState(tx, groupId);
        if (!cur || cur.gameState.phase !== 'question') return;
        tx.update(cur.groupRef, {
            status: 'running',
            'gameState.phase': 'running',
            'gameState.timerStartedAt': serverTimestamp(),
            'gameState.stops': {},
            'gameState.finalStops': {},
        });
    });
};

// Marks the moment this player stopped, using the server's clock. Ignored
// once the round is no longer running or the player already stopped.
export const stopTimer = async (groupId: string, playerId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await readTimerState(tx, groupId);
        if (!cur || cur.gameState.phase !== 'running') return;
        if (cur.gameState.stops?.[playerId] !== undefined) return;
        tx.update(cur.groupRef, {
            [`gameState.stops.${playerId}`]: serverTimestamp(),
        });
    });
};

// Host-authoritative reveal. Converts every stop into elapsed ms.
// A player who never stopped, or stopped after the cutoff, gets `null` —
// an explicit "didn't stop" instead of a magic number.
export const revealResults = async (groupId: string, playerIds: string[]): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await readTimerState(tx, groupId);
        if (!cur || cur.gameState.phase !== 'running') return;

        const startMs = toMillis(cur.gameState.timerStartedAt);
        if (startMs === null) throw new Error('Timer start time not resolved yet');

        const finalStops: Record<string, number | null> = {};
        for (const pid of playerIds) {
            const stopMs = toMillis(cur.gameState.stops?.[pid]);
            if (stopMs === null) {
                finalStops[pid] = null;
                continue;
            }
            const elapsed = Math.max(stopMs - startMs, 0);
            finalStops[pid] = elapsed < MAX_TIMER_MS ? elapsed : null;
        }

        tx.update(cur.groupRef, {
            status: 'result',
            'gameState.phase': 'result',
            'gameState.finalStops': finalStops,
        });
    });
};

// The current round's points, added to the game's running tally (the
// in-game scoreboard), or null when the round was already counted. Nothing
// goes to the leaderboard here: that's paid once, when the game ends.
const buildAwardUpdates = (data: Group, gameState: TimerGameState) => {
    if (gameState.pointsAwardedRound === gameState.roundNumber) return null;
    const updates: Record<string, unknown> = {
        'gameState.pointsAwardedRound': gameState.roundNumber,
    };
    const teams = teamsStillPlaying(gameState.teams, data.players);
    const stops = gameState.finalStops ?? {};
    const gapOf = (id: string) => {
        const raw = stops[id];
        return typeof raw === 'number' && raw < MAX_TIMER_MS ? Math.abs(raw - gameState.answer * 1000) : null;
    };
    const roundPoints: Record<string, number> = {};
    let anyStopped = false;
    if (teams) {
        // Team mode: every member gets their team's points.
        const ranked = teamRanking(stops, gameState.answer, teams);
        anyStopped = ranked.some((t) => t.anyStopped);
        for (const t of ranked) {
            if (t.points <= 0 || !t.anyStopped) continue;
            for (const id of t.team.memberIds) roundPoints[id] = t.points;
        }
    } else {
        const ranking = calculateRanking(stops, gameState.answer, data.players);
        anyStopped = ranking.some((r) => !r.didNotStop);
        for (const r of ranking) {
            if (r.points > 0) roundPoints[r.playerId] = r.points;
        }
    }
    if (anyStopped) updates['gameState.tally'] = addRoundToTally(gameState.tally, data.players.map((p) => p.id), roundPoints, gapOf);
    return updates;
};

// Awards points and starts the next round in ONE transaction.
export const nextRound = async (groupId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await readTimerState(tx, groupId);
        if (!cur || cur.gameState.phase !== 'result') return;
        const { gameState, data } = cur;
        if (isLastRound(gameState)) return; // the game is over: the host finishes it
        const recent = gameState.recentTemplates ?? [];
        const question = generateQuestionForRound(gameState.roundNumber + 1, recent);

        tx.update(cur.groupRef, {
            ...(buildAwardUpdates(data, gameState) ?? {}),
            status: 'question',
            'gameState.question': question.question,
            'gameState.answer': question.answer,
            'gameState.difficulty': question.difficulty,
            'gameState.phase': 'question',
            'gameState.countdownStartedAt': serverTimestamp(),
            'gameState.timerStartedAt': null,
            'gameState.stops': {},
            'gameState.finalStops': {},
            'gameState.roundNumber': gameState.roundNumber + 1,
            // Last 12 question types, so the generator can avoid repeats.
            'gameState.recentTemplates': [...recent, question.templateId].slice(-12),
        });
    });
};

// ── PLAYER DROPPED OUT ───────────────────────────────────────────
// The host can void the round in progress: it jumps to the result screen
// with no points for anyone (marked as already awarded, so ending the game
// can't score it later). Everyone then waits there until the player is
// back, or the host carries on without them.
export const voidTimerRound = async (
    groupId: string,
    requesterId: string,
    awayIds: string[]
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await readTimerState(tx, groupId);
        if (!cur || cur.data.hostId !== requesterId) return;
        const { gameState } = cur;
        if (gameState.phase !== 'question' && gameState.phase !== 'running') return;
        tx.update(cur.groupRef, {
            status: 'result',
            'gameState.phase': 'result',
            'gameState.finalStops': {},
            'gameState.pointsAwardedRound': gameState.roundNumber,
            'gameState.voidedRound': { round: gameState.roundNumber, awayIds },
        });
    });
};

// `lastSeen` is each player's last check-in, so the choice lapses as soon
// as they check in again.
export const continueWithoutAwayTimerGame = async (
    groupId: string,
    requesterId: string,
    lastSeen: Record<string, number>
): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await readTimerState(tx, groupId);
        if (!cur || cur.data.hostId !== requesterId) return;
        const updates: Record<string, unknown> = {};
        for (const [id, ms] of Object.entries(lastSeen)) {
            updates[`gameState.awayIgnored.${id}`] = ms;
        }
        if (Object.keys(updates).length > 0) tx.update(cur.groupRef, updates);
    });
};

export type RankingEntry = {
    playerId: string;
    stoppedAt: number | null; // null = didn't stop in time
    diff: number;             // ms from the answer; Infinity if didn't stop
    rank: number;             // place shown; ties share it and the next takes the next (1, 1, 2, …)
    points: number;
    didNotStop: boolean;
};

export const calculateRanking = (
    finalStops: Record<string, number | null>,
    answer: number,
    players: { id: string; name: string }[]
): RankingEntry[] => {
    const answerMs = answer * 1000;
    const totalPlayers = players.length;

    const entries: RankingEntry[] = players.map((player) => {
        const raw = finalStops[player.id];
        // Treat missing entries and legacy 34000-sentinel values as "didn't stop".
        const stoppedAt = typeof raw === 'number' && raw < MAX_TIMER_MS ? raw : null;
        return {
            playerId: player.id,
            stoppedAt,
            didNotStop: stoppedAt === null,
            diff: stoppedAt === null ? Infinity : Math.abs(stoppedAt - answerMs),
            rank: 0,
            points: 0,
        };
    });

    const stopped = entries.filter((e) => !e.didNotStop).sort((a, b) => a.diff - b.diff);
    const notStopped = entries.filter((e) => e.didNotStop);

    // Equal diffs (to the millisecond) share a place: 1, 1, 2 (same as the
    // menu leaderboard). Points still follow how many players beat you
    // (the 1, 1, 3 position), so a tie above you doesn't inflate your points.
    let position = 0;
    stopped.forEach((e, i) => {
        const prev = stopped[i - 1];
        const tied = !!prev && prev.diff === e.diff;
        if (!tied) position = i + 1;
        e.rank = tied ? prev.rank : (prev ? prev.rank + 1 : 1);
        e.points = Math.max(0, totalPlayers - position);
    });

    // Everyone who didn't stop shares the place after the last stopper, 0 points.
    const lastRank = stopped.length > 0 ? stopped[stopped.length - 1].rank : 0;
    notStopped.forEach((e) => {
        e.rank = lastRank + 1;
        e.points = 0;
    });

    return [...stopped, ...notStopped];
};

// ── TEAM MODE ────────────────────────────────────────────────────
// Each team scores the average of its members' distances from the answer
// (lower is better), so a team of 2 isn't beaten by a team of 4 just for
// being smaller. A miss, or anything worse than this, counts as this far
// off, so one disaster can't sink a team on its own.
export const TEAM_MISS_MS = 10_000;

// The teams as they stand now: players who've left the group no longer
// count (otherwise they'd score as a miss every round and drag their team
// down), and a team with nobody left drops out. Fewer than 2 teams left →
// null, and the round is scored player by player instead.
export const teamsStillPlaying = (
    teams: TeamSide[] | null | undefined,
    players: { id: string }[]
): TeamSide[] | null => {
    if (!teams?.length) return null;
    const here = new Set(players.map((p) => p.id));
    const left = teams
        .map((t) => ({ ...t, memberIds: t.memberIds.filter((id) => here.has(id)) }))
        .filter((t) => t.memberIds.length > 0);
    return left.length >= 2 ? left : null;
};

export type TeamRankingEntry = {
    team: TeamSide;
    avgMs: number;      // average distance from the answer
    best: string | null; // the teammate closest to the answer
    anyStopped: boolean;
    place: number;      // ties share it
    points: number;     // each member gets this
};

export const teamRanking = (
    finalStops: Record<string, number | null>,
    answer: number,
    teams: TeamSide[]
): TeamRankingEntry[] => {
    const answerMs = answer * 1000;
    const gapOf = (id: string) => {
        const raw = finalStops[id];
        return typeof raw === 'number' && raw < MAX_TIMER_MS ? Math.min(Math.abs(raw - answerMs), TEAM_MISS_MS) : null;
    };
    const rows = teams.map((team) => {
        const gaps = team.memberIds.map(gapOf);
        const counted = gaps.map((g) => g ?? TEAM_MISS_MS);
        const stoppers = team.memberIds.filter((_, i) => gaps[i] !== null);
        const best = stoppers.sort((a, b) => (gapOf(a) ?? 0) - (gapOf(b) ?? 0))[0] ?? null;
        return {
            team,
            avgMs: counted.length ? Math.round(counted.reduce((a, b) => a + b, 0) / counted.length) : TEAM_MISS_MS,
            best,
            anyStopped: stoppers.length > 0,
        };
    });
    return rankTeams(rows, (r) => r.avgMs, false).map((r) => ({
        ...r.item,
        place: r.place,
        points: r.item.anyStopped ? r.points : 0,
    }));
};

// Counts the final round, pays the leaderboard once (10 / 5 / 2 by place
// on round points; ended early = the leader only), then returns to the menu.
export const endTimerGame = async (group: Group): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const cur = await readTimerState(tx, group.id);
        if (!cur || cur.gameState.phase !== 'result') return;
        const updates = buildAwardUpdates(cur.data, cur.gameState) ?? {};
        // 🏆 The whole game, once, for records (plays, wins, bests, crews).
        const tally = (updates['gameState.tally'] as TimerTally | undefined) ?? cur.gameState.tally;
        if (!cur.gameState.leaderboardPaid) {
            const teams = teamsStillPlaying(cur.gameState.teams, cur.data.players);
            for (const s of timerStandings(tally, cur.data.players.map((p) => p.id), teams, playedInFull(cur.gameState))) {
                if (s.points > 0) Object.assign(updates, scoreFields('stop-the-timer', s.id, s.points));
            }
            updates['gameState.leaderboardPaid'] = true;
        }
        if (!cur.gameState.resultWritten && tally && tally.rounds > 0) {
            Object.assign(updates, resultFields('stop-the-timer', tallyResultRows(tally, cur.data.players.map((p) => p.id)), cur.data.players));
            updates['gameState.resultWritten'] = true;
        }
        if (Object.keys(updates).length) tx.update(cur.groupRef, updates);
    });
    await returnToMenu(group.id, {
        currentPlayers: group.players,
        benchedPlayers: group.benchedPlayers ?? [],
    });
};