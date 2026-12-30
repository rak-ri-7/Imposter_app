// 🕵️ Imposter is played as a match of rounds (3 / 5 / 7). Each round
// scores match points; the leaderboard is paid once, when the match ends,
// by place on match points (10 / 5 / 2, shared/utils/leaderboard).
import type { ImposterGameState, ImposterMatch } from '../../../shared/types';
import { placePoints, placesBy } from '../../../shared/utils/leaderboard';

export const ROUND_OPTIONS = [3, 5, 7] as const;
export const DEFAULT_ROUNDS = 5;

// Match points for one round.
export const MATCH_POINTS = {
    crewWin: 1, // every crew member, when all the imposters are caught
    escape: 2, // an imposter still standing at the end (harder, worth more)
    guess: 1, // a caught imposter who still guessed the word
} as const;

export const allCaught = (gs: Pick<ImposterGameState, 'imposterIds' | 'eliminatedPlayers'>) =>
    gs.imposterIds.every((id) => gs.eliminatedPlayers.includes(id));

export const roundPoints = (gs: ImposterGameState, playerIds: string[]): Record<string, number> => {
    const out: Record<string, number> = {};
    const caught = allCaught(gs);
    for (const id of playerIds) {
        const imp = gs.imposterIds.includes(id);
        let n = 0;
        if (!imp && caught) n += MATCH_POINTS.crewWin;
        if (imp && !gs.eliminatedPlayers.includes(id)) n += MATCH_POINTS.escape;
        if (imp && caught && gs.imposterGuessCorrect) n += MATCH_POINTS.guess;
        if (n > 0) out[id] = n;
    }
    return out;
};

// What each player did this round (for records, added up over the match).
export const roundCounts = (gs: ImposterGameState, playerIds: string[]): Record<string, Record<string, number>> => {
    const out: Record<string, Record<string, number>> = {};
    const caught = allCaught(gs);
    for (const id of playerIds) {
        const imp = gs.imposterIds.includes(id);
        const escaped = imp && !gs.eliminatedPlayers.includes(id);
        const c: Record<string, number> = {};
        if (imp) c.imposter = 1;
        if (escaped) c.escaped = 1;
        if (imp && caught && gs.imposterGuessCorrect) c.guessed = 1;
        if (!imp && caught) c.caught = 1;
        if (caught ? !imp : escaped) c.roundsWon = 1;
        out[id] = c;
    }
    return out;
};

// A new match (or a game started before matches: one round).
export const newMatch = (total: number, word: string): ImposterMatch => ({ round: 1, total, points: {}, counts: {}, usedWords: [word] });
export const matchOf = (gs: ImposterGameState): ImposterMatch => gs.match ?? newMatch(1, gs.word);

// The match with this round added (once: `counted` guards against twice).
export const withRound = (gs: ImposterGameState, playerIds: string[]): ImposterMatch => {
    const m = matchOf(gs);
    if (m.counted === m.round) return m;
    const pts = roundPoints(gs, playerIds);
    const counts = roundCounts(gs, playerIds);
    const next: ImposterMatch = { ...m, points: { ...m.points }, counts: { ...m.counts }, counted: m.round };
    for (const id of playerIds) {
        next.points[id] = (next.points[id] ?? 0) + (pts[id] ?? 0);
        const c = { ...(next.counts[id] ?? {}) };
        for (const [k, v] of Object.entries(counts[id] ?? {})) c[k] = (c[k] ?? 0) + v;
        next.counts[id] = c;
    }
    return next;
};

export const isLastRound = (m: ImposterMatch) => m.round >= m.total;

// Places on match points (ties share), with leaderboard points. Ended before
// the last round = not played in full: the leader only.
export const matchStandings = (m: ImposterMatch, playerIds: string[], full: boolean) =>
    placesBy(playerIds, (id) => m.points[id] ?? 0).map(({ item: id, rank }) => ({
        id,
        total: m.points[id] ?? 0,
        rank,
        points: placePoints(rank, { sides: playerIds.length, full }),
    }));
