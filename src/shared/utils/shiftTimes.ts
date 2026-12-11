// src/shared/utils/shiftTimes.ts
// Moves every time in a game's state forward by `by` ms (used when the host
// resumes a paused game: see shared/firebase/pause.ts).
import { Timestamp } from 'firebase/firestore';

// A number this close to the pause moment is a time, not a score or a count
// (times are milliseconds since 1970, about 1.8 million million).
const TIME_WINDOW_MS = 12 * 60 * 60 * 1000;

export const shiftTimes = <T>(value: T, around: number, by: number): T => {
    const near = (ms: number) => Math.abs(ms - around) <= TIME_WINDOW_MS;
    const walk = (v: unknown): unknown => {
        if (typeof v === 'number') return Number.isFinite(v) && near(v) ? v + by : v;
        if (v instanceof Timestamp) {
            const ms = v.toMillis();
            return near(ms) ? Timestamp.fromMillis(ms + by) : v;
        }
        if (Array.isArray(v)) return v.map(walk);
        if (v && typeof v === 'object') {
            const out: Record<string, unknown> = {};
            for (const [k, x] of Object.entries(v)) out[k] = walk(x);
            return out;
        }
        return v;
    };
    return walk(value) as T;
};

