// 💬 Sending and hearing reactions. Each player has one slot at
// reactions/{groupId}/{playerId} in the Realtime Database (cheap: charged by
// size, not per read) holding their latest sticker; every phone in the
// group listens and pops up anything new.
import { onValue, ref, serverTimestamp, set } from 'firebase/database';
import { rtdb } from '../firebase/config';

export const COOLDOWN_MS = 3000;
export const FRESH_MS = 6000; // older than this when first heard: not shown

export type Reaction = { s: string; at: number; n: string };

export const sendReaction = (groupId: string, playerId: string, sticker: string, name: string) =>
    set(ref(rtdb, `reactions/${groupId}/${playerId}`), { s: sticker, at: serverTimestamp(), n: name.slice(0, 30) });

export const listenReactions = (groupId: string, cb: (all: Record<string, Reaction>) => void): (() => void) =>
    onValue(
        ref(rtdb, `reactions/${groupId}`),
        (snap) => cb((snap.val() ?? {}) as Record<string, Reaction>),
        () => {}
    );
