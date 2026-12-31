// src/games/court-of-thieves/logic/game.ts
// ⚖️ Court of Thieves on the group doc: paying the leaderboard when a live
// session ends. The game itself runs on the game server.
import { doc, runTransaction } from 'firebase/firestore';
import { db } from '../../../shared/firebase/config';
import { scoreFields } from '../../../shared/firebase/groups';
import { resultFields } from '../../../shared/records/store';
import type { CotGameState, Group } from '../../../shared/types';
import { AWARDED_KEEP, cotResults, sessionKey } from './results';

export const isCotState = (gs: unknown): gs is CotGameState =>
    !!gs && typeof gs === 'object' && (gs as CotGameState).game === 'court-of-thieves';

// Any phone in the house that sees the final count reports it; the session
// key makes sure it pays once.
export const awardCot = async (groupId: string, ids: string[], totals: Record<string, number>): Promise<void> => {
    const key = sessionKey(ids, totals);
    await runTransaction(db, async (tx) => {
        const ref = doc(db, 'groups', groupId);
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const data = snap.data() as Group;
        if (data.currentGame !== 'court-of-thieves') return;
        const prev = isCotState(data.gameState) ? data.gameState.awarded : [];
        if (prev.includes(key)) return;
        const played = Object.fromEntries(ids.filter((id) => id in totals).map((id) => [id, totals[id]]));
        const rows = cotResults(played, data.players.map((p) => p.id));
        const updates: Record<string, unknown> = {
            gameState: { game: 'court-of-thieves', awarded: [...prev, key].slice(-AWARDED_KEEP) } satisfies CotGameState,
        };
        for (const r of rows) if (r.points > 0) Object.assign(updates, scoreFields('court-of-thieves', r.playerId, r.points));
        // 🏆 for records: real money is the score
        if (rows.some((r) => r.points > 0))
            Object.assign(updates, resultFields('court-of-thieves', rows.map((r) => ({ id: r.playerId, score: r.real, rank: r.rank })), data.players));
        tx.update(ref, updates);
    });
};
