// 🏆 Stop the Timer for records: one result per game, not per round.
import type { TimerTally } from '../../../shared/types';

// 🏆 Adds one round to the game's tally.
export const addRoundToTally = (
    tally: TimerTally | undefined,
    playerIds: string[],
    roundPoints: Record<string, number>,
    gapOf: (id: string) => number | null,
): TimerTally => {
    const next: TimerTally = {
        points: { ...(tally?.points ?? {}) },
        bestGap: { ...(tally?.bestGap ?? {}) },
        rounds: (tally?.rounds ?? 0) + 1,
    };
    for (const id of playerIds) {
        next.points[id] = (next.points[id] ?? 0) + (roundPoints[id] ?? 0);
        const gap = gapOf(id);
        if (gap !== null && (next.bestGap[id] === undefined || gap < next.bestGap[id])) next.bestGap[id] = gap;
    }
    return next;
};

// 🏆 The game's one result for records: placed on total points (level on
// points: the closer best stop goes higher); the score is each player's
// best stop of the game (lower is better). Never stopped = no score.
export const tallyResultRows = (tally: TimerTally, playerIds: string[]) => {
    const rows = playerIds.map((id) => ({ id, points: tally.points[id] ?? 0, gap: tally.bestGap[id] }));
    const gapKey = (g: number | undefined) => (g === undefined ? Infinity : g);
    rows.sort((a, b) => b.points - a.points || gapKey(a.gap) - gapKey(b.gap));
    let rank = 0;
    return rows.map((r, i) => {
        const prev = rows[i - 1];
        if (!prev || prev.points !== r.points || gapKey(prev.gap) !== gapKey(r.gap)) rank = i + 1;
        return { id: r.id, score: r.gap ?? 0, rank, ...(r.gap === undefined ? { noScore: true } : {}) };
    });
};
