// 👥 Group buys, done by the server (hosting/functions): it holds each
// share, unlocks the item when the last one's in, ends buys that run out
// of time, and refunds. Phones can't write any of that themselves.
// Switching an owned item on is the one thing a phone does directly (the
// rules check the group owns it).
import { deleteField, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { callServer } from '../firebase/server';
import type { Group } from '../types';
import { groupOwns, type GroupSlot } from './groupBuy';

export type Done = { ok: true; unlocked: boolean } | { ok: false; reason: string };

const asDone = async (p: ReturnType<typeof callServer<{ unlocked?: boolean }>>): Promise<Done> => {
    const r = await p;
    return r.ok ? { ok: true, unlocked: !!r.data?.unlocked } : r;
};

export const startGroupBuy = (gid: string, _uid: string, itemId: string) => asDone(callServer('startGroupBuy', { groupId: gid, itemId }));
export const chipInGroupBuy = (gid: string, _uid: string, buyId: string) => asDone(callServer('chipInGroupBuy', { groupId: gid, buyId }));
export const cancelGroupBuy = async (gid: string, _uid: string, buyId: string): Promise<void> => {
    await callServer('cancelGroupBuy', { groupId: gid, buyId });
};

// Switch a slot (anyone in the group): an owned skin, or back to classic.
export const setGroupLook = (gid: string, slot: GroupSlot, skin: string | null, g?: Pick<Group, 'groupOwned'>) => {
    if (skin && g && !groupOwns(g, `${slot}:${skin}`)) return Promise.resolve();
    return updateDoc(doc(db, 'groups', gid), { [`groupLooks.${slot}`]: skin ?? deleteField() }).catch(() => {});
};
