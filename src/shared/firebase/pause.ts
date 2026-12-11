// src/shared/firebase/pause.ts
// ⏸ The host's pause, the same for every game.
//
// Pausing marks the group as paused. Every phone shows the pause screen at
// once, and the Firestore rules refuse any change to the game while it's
// paused, so no phone's timer can move the game on underneath.
//
// Resuming moves every time in the game forward by how long the pause
// lasted: deadlines ("ends at"), start times ("started at") and server
// timestamps alike. So each countdown carries on from exactly where it
// stopped, and anything measured from a start time leaves the pause out.
// Games don't need to know about pauses at all.
import { doc, runTransaction } from 'firebase/firestore';
import { shiftTimes } from '../utils/shiftTimes';
import { db } from './config';
import { getServerNow } from './time';
import type { Group } from '../types';

export type GamePause = { on: true; at: number; by: string };

export const isPaused = (group: Pick<Group, 'pause'> | null | undefined): boolean => !!group?.pause?.on;

export const pauseGame = async (groupId: string, playerId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const ref = doc(db, 'groups', groupId);
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const data = snap.data() as Group;
        if (data.hostId !== playerId || !data.currentGame || !data.gameState || data.pause?.on) return;
        tx.update(ref, { pause: { on: true, at: getServerNow(), by: playerId } satisfies GamePause });
    });
};

// The host resumes (or whoever became host if the host dropped out).
export const resumeGame = async (groupId: string, playerId: string): Promise<void> => {
    await runTransaction(db, async (tx) => {
        const ref = doc(db, 'groups', groupId);
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const data = snap.data() as Group;
        const p = data.pause;
        if (!p?.on || data.hostId !== playerId) return;
        const lasted = Math.max(0, getServerNow() - p.at);
        tx.update(ref, {
            pause: null,
            ...(data.gameState ? { gameState: shiftTimes(data.gameState, p.at, lasted) } : {}),
        });
    });
};
