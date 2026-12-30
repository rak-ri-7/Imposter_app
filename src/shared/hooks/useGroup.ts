import { useEffect, useRef, useState } from 'react';
import { listenToGroup } from '../firebase/groups';
import { auth } from '../firebase/config';
import { syncAllTime } from '../firebase/profiles';
import { matchGroupCrew, processResult } from '../records/store';
import type { PersonalBest } from '../records/logic';
import { Group } from '../types';

// The group doc, live. Also keeps this phone's 🌍 All-time record up to date
// (see firebase/profiles.ts): a sync runs shortly after this player's points,
// per-game points, the player list or the last game's result change.
// 🏆 On the host's phone it also keeps the group's crew in step
// (shared/records): which crew this table is, and each finished game folded
// into the crew's Hall of Fame.
export const useGroup = (groupId: string) => {
    const [group, setGroup] = useState<Group | null>(null);
    const [loading, setLoading] = useState(true);
    const [personalBest, setPersonalBest] = useState<PersonalBest | null>(null);
    // 🪙 Couch Coins just earned (for a toast)
    const [coinsEarned, setCoinsEarned] = useState<{ amount: number; at: number } | null>(null);
    const lastSig = useRef('');
    const lastCrewSig = useRef('');
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const crewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!groupId) return;

        const unsubscribe = listenToGroup(groupId, (updatedGroup) => {
            setGroup(updatedGroup);
            setLoading(false);

            const uid = auth.currentUser?.uid;
            if (!uid) return;

            // 🏆 Host: crew upkeep
            if (updatedGroup.hostId === uid) {
                const res = updatedGroup.lastResult;
                const crewSig = JSON.stringify([res && !res.crewDone ? res.key : '', updatedGroup.players.map((p) => p.id).sort(), updatedGroup.crewId ?? '']);
                if (crewSig !== lastCrewSig.current) {
                    lastCrewSig.current = crewSig;
                    if (crewTimer.current) clearTimeout(crewTimer.current);
                    crewTimer.current = setTimeout(() => {
                        const job = res && !res.crewDone ? processResult(updatedGroup) : matchGroupCrew(updatedGroup);
                        job.catch((e) => __DEV__ && console.warn('[records] crew upkeep failed', e));
                    }, 1200);
                }
            }

            const sig = JSON.stringify([
                updatedGroup.scores?.[uid] ?? 0,
                Object.entries(updatedGroup.gameScores ?? {}).map(([g, s]) => [g, s?.[uid] ?? 0]),
                updatedGroup.players.map((p) => p.id + p.name),
                updatedGroup.lastResult?.key ?? '',
                updatedGroup.recordNews?.key ?? '',
                updatedGroup.looks?.[uid] ?? null,
            ]);
            if (sig === lastSig.current) return;
            lastSig.current = sig;
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(async () => {
                const news = await syncAllTime(updatedGroup, uid);
                if (news?.best) setPersonalBest(news.best);
                if (news?.coins) setCoinsEarned({ amount: news.coins, at: Date.now() });
            }, 1500);
        });

        return () => {
            unsubscribe();
            if (timer.current) clearTimeout(timer.current);
            if (crewTimer.current) clearTimeout(crewTimer.current);
        };
    }, [groupId]);

    return {
        group,
        loading,
        personalBest,
        clearPersonalBest: () => setPersonalBest(null),
        coinsEarned,
        clearCoinsEarned: () => setCoinsEarned(null),
    };
};
