// Who's away, for Name 3 judging. A phone that has left the app or gone
// quiet (see shared/firebase/presence) isn't picked as a judge, and the vote
// doesn't wait for one who goes away mid-vote.
import { get, ref } from 'firebase/database';
import { rtdb } from '../../../../shared/firebase/config';
import { PresenceEntry } from '../../../../shared/firebase/presence';
import { getServerNow } from '../../../../shared/firebase/time';
import { computeAway } from '../../../../shared/hooks/usePresence';

export const parsePresence = (all: unknown): Record<string, PresenceEntry> => {
    const entries: Record<string, PresenceEntry> = {};
    for (const [id, v] of Object.entries((all ?? {}) as Record<string, { lastSeen?: unknown; leftAt?: unknown }>)) {
        if (typeof v?.lastSeen === 'number')
            entries[id] = { lastSeen: v.lastSeen, leftAt: typeof v.leftAt === 'number' ? v.leftAt : null };
    }
    return entries;
};

// One look at presence, for starting a showdown. Gives up quickly: if
// presence can't be read, nobody counts as away and everyone judges.
export const awayAmong = async (groupId: string, ids: string[], me: string): Promise<string[]> => {
    try {
        const snap = await Promise.race([
            get(ref(rtdb, `presence/${groupId}`)),
            new Promise<null>((r) => setTimeout(() => r(null), 1500)),
        ]);
        if (!snap) return [];
        return computeAway(ids, me, parsePresence(snap.val()), getServerNow());
    } catch {
        return [];
    }
};
