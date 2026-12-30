// 🏆 Leaderboard points: the ONE rule every game uses.
//
// A game pays the group leaderboard once, when it ends, by final place:
//   1st 10 · 2nd 5 · everyone else who played 2.
// "2nd" only exists with 3 or more sides (with two, 2nd is simply last).
// A true one-on-one (2 players) pays 6 / 2, so beating one person isn't
// worth as much as beating a room.
// A game ended early pays the leader only (no runner-up or play points),
// so quitting while ahead isn't a tactic and quitting while behind
// doesn't earn anything.
// Ties share a place, and every side in a team gets its team's place.
//
// Points scored inside a game (money, round points, chips…) only decide
// the places; they never go to the leaderboard themselves.
export const LEADERBOARD = {
    win: 10,
    runnerUp: 5,
    played: 2,
    duelWin: 6,
    duelLoss: 2,
} as const;

export type PlaceOptions = {
    sides: number; // players, or teams in a team game
    players?: number; // people taking part (defaults to sides)
    full?: boolean; // played to the end (default true)
};

export const placePoints = (rank: number, { sides, players = sides, full = true }: PlaceOptions): number => {
    if (sides < 2 || rank < 1) return 0;
    if (players <= 2) return rank === 1 ? LEADERBOARD.duelWin : full ? LEADERBOARD.duelLoss : 0;
    if (rank === 1) return LEADERBOARD.win;
    if (!full) return 0;
    return rank === 2 && sides >= 3 ? LEADERBOARD.runnerUp : LEADERBOARD.played;
};

// Standard "1, 1, 3" places from scores (higher is better unless `lowWins`).
export const placesBy = <T>(items: T[], score: (t: T) => number, lowWins = false): { item: T; rank: number }[] => {
    const sorted = [...items].sort((a, b) => (lowWins ? score(a) - score(b) : score(b) - score(a)));
    let rank = 0;
    return sorted.map((item, i) => {
        if (i === 0 || score(sorted[i - 1]) !== score(item)) rank = i + 1;
        return { item, rank };
    });
};
