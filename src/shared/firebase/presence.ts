// src/shared/firebase/presence.ts
// "Who's still here?" Each phone checks in every few seconds at
// presence/{groupId}/{playerId} in the Realtime Database.
//
// Why the Realtime Database and not Firestore: every check-in is seen by
// every other phone. Firestore bills each of those as a document read, so
// with six phones checking in every 4 s a single game used ~32,000 reads an
// hour and ran out the free daily quota mid-game. The Realtime Database bills
// by data size instead (a check-in is a few hundred bytes), and it can mark a
// phone as gone by itself when its connection closes (onDisconnect).
//
// Two ways a player becomes "away":
//   • they leave the app, or their connection closes → leftAt is set (by
//     the phone itself, or by the server on disconnect), and after a short
//     grace everyone pauses;
//   • their network dies without the server noticing yet → their
//     check-ins stop, and they're away after AWAY_AFTER_MS.
import {
    onDisconnect,
    onValue,
    ref,
    remove,
    serverTimestamp,
    update,
} from 'firebase/database';
import { rtdb } from './config';

// Leaving the app and lost connections are caught by leftAt / onDisconnect
// within seconds; check-ins are only the backup for a network that dies
// silently, so they needn't be frequent.
export const PRESENCE_EVERY_MS = 10000; // how often a phone checks in
export const AWAY_AFTER_MS = 25000;     // no check-in this long = away
export const LEAVE_GRACE_MS = 3000;     // left the app this long = away

export type PresenceEntry = {
    lastSeen: number;        // last check-in (server clock, ms)
    leftAt: number | null;   // set when they left the app, cleared on return
};

const spot = (groupId: string, playerId: string) => ref(rtdb, `presence/${groupId}/${playerId}`);

// A normal check-in (clears any "left the app" mark), or with
// `leaving` true, the goodbye sent as the app goes to the background.
// Resolves once the server has it.
export const sendPresence = (
    groupId: string,
    playerId: string,
    leaving = false
): Promise<void> =>
    update(spot(groupId, playerId), {
        lastSeen: serverTimestamp(),
        leftAt: leaving ? serverTimestamp() : null,
    });

// Each time this phone (re)connects, ask the server to mark it as gone if
// the connection closes (app killed, phone locked for long, network lost).
export const armDisconnectMark = (groupId: string, playerId: string): (() => void) =>
    onValue(ref(rtdb, '.info/connected'), (snap) => {
        if (snap.val() !== true) return;
        onDisconnect(spot(groupId, playerId))
            .update({ leftAt: serverTimestamp() })
            .catch(() => {});
    });

// Housekeeping, so check-ins don't pile up forever:
//   • a player leaving a group deletes their own check-in;
//   • anyone in a group deletes check-ins there older than STALE_MS (the
//     rules allow deleting only those), as they come across them.
// A group nobody ever opens again keeps a few hundred bytes.
export const STALE_MS = 2 * 24 * 60 * 60 * 1000;
export const clearPresence = async (groupId: string, playerId: string): Promise<void> => {
    try {
        // Cancel the "gone" mark first, or a later disconnect would write it back.
        await onDisconnect(spot(groupId, playerId)).cancel();
        await remove(spot(groupId, playerId));
    } catch {
        // stale ones get pruned later anyway
    }
};
const pruned = new Set<string>(); // once per group per app session
const pruneStale = (groupId: string, all: Record<string, { lastSeen?: unknown }>) => {
    if (pruned.has(groupId)) return;
    pruned.add(groupId);
    const now = Date.now();
    for (const [id, v] of Object.entries(all)) {
        const old = typeof v?.lastSeen !== 'number' || now - v.lastSeen > STALE_MS;
        if (old) remove(spot(groupId, id)).catch(() => {});
    }
};

let warnedListener = false; // log once per app session, not every game

export const listenToPresence = (
    groupId: string,
    callback: (entries: Record<string, PresenceEntry>) => void
): (() => void) =>
    onValue(
        ref(rtdb, `presence/${groupId}`),
        (snap) => {
            const entries: Record<string, PresenceEntry> = {};
            const all = (snap.val() ?? {}) as Record<string, { lastSeen?: unknown; leftAt?: unknown }>;
            for (const [id, v] of Object.entries(all)) {
                if (typeof v?.lastSeen === 'number')
                    entries[id] = { lastSeen: v.lastSeen, leftAt: typeof v.leftAt === 'number' ? v.leftAt : null };
            }
            callback(entries);
            pruneStale(groupId, all);
        },
        (error) => {
            // e.g. the Realtime Database rules aren't deployed yet. Nobody
            // will ever look "away", so the game just never pauses.
            if (__DEV__ && !warnedListener) {
                warnedListener = true;
                console.log(`[presence] listener blocked (${error.message}): games won't pause for drop-outs until the database.rules.json rules are deployed.`);
            }
        }
    );
