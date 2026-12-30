// 🎨 Whose skin shows where, from what each player has on (group.looks).
import type { Group } from '../types';
import { itemById } from './catalog';

// Pass the Bomb: each round's bomb belongs to one player with a bomb skin,
// taking turns round by round (in join order), so everyone's skin gets its
// moment. Nobody has one: the classic bomb. Same answer on every phone.
export const roundBomb = (group: Pick<Group, 'players' | 'looks'>, round: number): { owner: string; skin: string; name: string } | null => {
    const withSkin = group.players
        .map((p) => ({ id: p.id, skin: group.looks?.[p.id]?.bomb }))
        .filter((x): x is { id: string; skin: string } => !!x.skin && x.skin !== 'classic' && !!itemById(`bomb:${x.skin}`));
    if (!withSkin.length) return null;
    const pick = withSkin[(Math.max(1, round) - 1) % withSkin.length];
    return { owner: pick.id, skin: pick.skin, name: itemById(`bomb:${pick.skin}`)!.name };
};
