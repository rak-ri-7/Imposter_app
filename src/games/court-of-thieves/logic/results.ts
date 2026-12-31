// src/games/court-of-thieves/logic/results.ts
// ⚖️ Court of Thieves: from the live game's final count to leaderboard
// points. Pure, so it can be tested.
//
// The final count (real money only) comes from the game server. Only people
// still in the group are ranked: bots and anyone who left get nothing and
// leave no gap. Points follow the one rule every game uses (10 / 5 / 2).
import { placePoints, placesBy } from '../../../shared/utils/leaderboard';

// The house needs 3 to play, but bots can make up the numbers. Points only
// when at least 3 real people played, so a pair can't farm points off bots.
export const MIN_PEOPLE_FOR_POINTS = 3;

export type CotResultRow = { playerId: string; real: number; rank: number; points: number };

export function cotResults(totals: Record<string, number>, groupIds: string[]): CotResultRow[] {
    const inGroup = new Set(groupIds);
    const people = Object.entries(totals).filter(([id]) => inGroup.has(id));
    const paid = people.length >= MIN_PEOPLE_FOR_POINTS;
    return placesBy(people, ([, real]) => real).map(({ item: [playerId, real], rank }) => ({
        playerId,
        real,
        rank,
        points: paid ? placePoints(rank, { sides: people.length }) : 0,
    }));
}

// One key per finished session: who played and how it came out. Every phone
// in the house sees the same final count, so they all make the same key and
// the leaderboard is paid once however many of them report it.
export function sessionKey(ids: string[], totals: Record<string, number>): string {
    const sorted = [...ids].sort();
    const text = sorted.map((id) => `${id}=${totals[id] ?? 0}`).join(',');
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    return `${sorted.length}-${h.toString(36)}`;
}

export const AWARDED_KEEP = 20;
