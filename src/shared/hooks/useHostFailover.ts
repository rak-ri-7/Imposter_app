import { useEffect, useRef } from 'react';
import { Group } from '../types';
import { sendHostHeartbeat, claimHostIfStale } from '../firebase/groups';
import { AWAY_AFTER_MS, listenToPresence, type PresenceEntry } from '../firebase/presence';
import { getServerNow } from '../firebase/time';

// Each heartbeat rewrites the group document, which every phone then reads
// (a Firestore read each): kept slow so it doesn't eat the read quota. Must
// stay under 30 s, the takeover wait in app versions before this change.
const HEARTBEAT_MS = 20000;
const HOST_STALE_MS = 45000;      // how long the host can be silent before a takeover
// Faster when the host's own check-ins (Realtime Database, free to watch)
// say they're gone: left the app or lost the connection at least
// HOST_LEFT_MS ago, or no check-in for AWAY_AFTER_MS. A quick look at
// another app doesn't cost the host the group.
const HOST_GONE_STALE_MS = 25000;
const HOST_LEFT_MS = 15000;
const SUCCESSOR_STEP_MS = 5000;   // extra wait for each player further down the line
const CHECK_MS = 2000;
const RETRY_MS = 3000;

export const hostSeemsGone = (e: PresenceEntry | undefined, now: number): boolean =>
    !!e && ((e.leftAt !== null && now - e.leftAt >= HOST_LEFT_MS) || now - e.lastSeen > AWAY_AFTER_MS);

// Host: keep a heartbeat going. Everyone else: watch it, and take over if
// it stops. The first player in join order (other than the host) tries
// first; if they're gone too, the next one tries a little later.
export const useHostFailover = (group: Group | null, playerId: string) => {
    const groupId = group?.id;
    const hostId = group?.hostId;
    const isHost = !!group && hostId === playerId;
    const heartbeat = group?.hostHeartbeatAt;
    const myRank = group
        ? group.players.filter((p) => p.id !== hostId).findIndex((p) => p.id === playerId)
        : -1;

    // Host: heartbeat.
    useEffect(() => {
        if (!groupId || !isHost) return;
        sendHostHeartbeat(groupId, playerId);
        const interval = setInterval(() => sendHostHeartbeat(groupId, playerId), HEARTBEAT_MS);
        return () => clearInterval(interval);
    }, [groupId, isHost, playerId]);

    // Everyone else: the host's check-in (the same listener as the game's
    // presence, so no extra cost).
    const hostEntry = useRef<PresenceEntry | undefined>(undefined);
    useEffect(() => {
        hostEntry.current = undefined;
        if (!groupId || isHost || !hostId || myRank < 0) return;
        return listenToPresence(groupId, (m) => {
            hostEntry.current = m[hostId];
        });
    }, [groupId, isHost, hostId, myRank]);

    // Everyone else: watch for a silent host.
    useEffect(() => {
        if (!groupId || isHost || myRank < 0 || !heartbeat) return;
        let lastAttempt = 0;
        const check = () => {
            const now = Date.now();
            const gone = hostSeemsGone(hostEntry.current, getServerNow());
            const stale = gone ? HOST_GONE_STALE_MS : HOST_STALE_MS;
            const staleAfter = stale + myRank * SUCCESSOR_STEP_MS;
            if (now - heartbeat < staleAfter || now - lastAttempt < RETRY_MS) return;
            lastAttempt = now;
            claimHostIfStale(groupId, playerId, stale);
        };
        const interval = setInterval(check, CHECK_MS);
        return () => clearInterval(interval);
    }, [groupId, isHost, myRank, heartbeat, playerId]);
};
