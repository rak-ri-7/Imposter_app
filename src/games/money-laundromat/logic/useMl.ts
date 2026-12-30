// src/games/money-laundromat/logic/useMl.ts
// Screen helpers: a ticking server clock, and the phone that runs the timed
// steps (host first, everyone else a moment later as backup).
import { useEffect, useRef, useState } from 'react';
import { getServerNow } from '../../../shared/firebase/time';
import type { Group, MlGameState } from '../../../shared/types';
import * as R from './rules';
import { mlTick } from './game';

export const useNow = (ms = 250): number => {
    const [now, setNow] = useState(() => getServerNow());
    useEffect(() => {
        const t = setInterval(() => setNow(getServerNow()), ms);
        return () => clearInterval(t);
    }, [ms]);
    return now;
};

const BACKUP_MS = 1500;

export const useMlTicker = (group: Group | null, gs: MlGameState | null, playerId: string) => {
    const now = useNow(250);
    const last = useRef(0);
    useEffect(() => {
        if (!group || !gs || !gs.endsAt) return;
        const present = group.players.map((p) => p.id);
        const due = gs.phase === 'bidding' && R.biddingDone(gs, now, present) ? Math.min(now, gs.endsAt) : gs.endsAt;
        // (a spoken answer's endsAt is the long SPOKEN_WAIT_MS: the judge
        // normally marks it well before, this is the way out if they've gone)
        const wait = group.hostId === playerId ? 0 : BACKUP_MS;
        if (now < due + wait) return;
        if (now - last.current < 1000) return;
        last.current = now;
        mlTick(group.id);
    }, [now, gs?.phase, gs?.endsAt, group?.id]);
};

export const nameIn = (group: Group) => (id: string | null | undefined) =>
    (id && group.players.find((p) => p.id === id)?.name) || 'Someone';
