// 🏆 The winner's moment: who gets a celebration, and when. Pure (tested).
//
// When a game's result is saved, the player in 1st place (alone or tied,
// with at least one player behind them) gets their celebration and podium
// pose played on every phone, if they own either.
import type { GameResult, Group } from '../types';

export const CELEBRATIONS = ['confetti', 'fanfare', 'fireworks', 'disco', 'lanterns'] as const;
export const POSES = ['jump', 'flex', 'crown', 'trophy', 'spin'] as const;
export type CelebrationId = (typeof CELEBRATIONS)[number];
export type PoseId = (typeof POSES)[number];

// A result counts for this long after it's saved (a phone opening the app
// later doesn't replay old wins).
export const FRESH_MS = 90_000;

export type WinMoment = { key: string; winnerId: string; name: string; avatar?: string; celebration?: CelebrationId; pose?: PoseId };

export const winMoment = (group: Pick<Group, 'players' | 'looks'>, res: GameResult | undefined, now: number): WinMoment | null => {
    if (!res?.rows?.length) return null;
    if (now - res.at > FRESH_MS || res.at - now > FRESH_MS) return null;
    const firsts = res.rows.filter((r) => r.rank === 1);
    if (firsts.length !== 1) return null; // a shared 1st: nobody gets the spotlight
    if (!res.rows.some((r) => r.rank > 1)) return null; // nobody behind
    const w = firsts[0].id;
    const look = group.looks?.[w] ?? {};
    const celebration = CELEBRATIONS.find((c) => c === look.celebration);
    const pose = POSES.find((p) => p === look.pose);
    if (!celebration && !pose) return null;
    const player = group.players.find((p) => p.id === w);
    return { key: res.key, winnerId: w, name: player?.name ?? res.names?.[w] ?? 'The winner', avatar: player?.avatar, celebration, pose };
};
