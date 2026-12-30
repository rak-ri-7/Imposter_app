// 👥 Group items: bought together, owned by the group.
//
// How a group buy works:
//   • Anyone starts one. The price is split equally between everyone in the
//     group at that moment (rounded up), and the starter chips in at once.
//   • Each of them chips in their share. Coins are held as a pledge on your
//     own wallet: gone from your balance, but not spent yet.
//   • The last share unlocks the item for the whole group for good (and
//     switches it on). New members get it too; anyone can switch it.
//   • If it isn't done in 48 hours, or the starter calls it off, or
//     someone says they can't make it, or someone on the list leaves the
//     group, the buy ends and every pledge is refunded.
// Each phone settles its own pledges (only you can write your wallet): a
// pledge is spent if the group owns the item through that buy, refunded if
// the buy is gone any other way, and left alone while it's still running.
//
// Pure functions here (tested without Firestore); groupStore.ts does the
// writes.
import type { Rarity } from './catalog';

export type GroupSlot = 'board' | 'table' | 'stage';

export type GroupItem = {
    id: string; // `${slot}:${skin}`
    slot: GroupSlot;
    skin: string;
    name: string;
    rarity: Exclude<Rarity, 'free'>;
    price: number; // for the whole group
    blurb: string;
};

export const GROUP_PRICE: Record<GroupItem['rarity'], number> = { rare: 1200, epic: 2700, legendary: 6000 };
export const SLOT_INFO: Record<GroupSlot, { title: string; game: string; classic: string }> = {
    board: { title: 'Quiz boards', game: 'Quiz Board', classic: 'Classic blue board' },
    table: { title: 'Card tables', game: 'Card Stats Callout', classic: 'Classic purple table' },
    stage: { title: 'Winner stages', game: 'Every game', classic: 'Classic dark stage' },
};
export const GROUP_SLOTS: GroupSlot[] = ['board', 'table', 'stage'];

const item = (slot: GroupSlot, skin: string, name: string, rarity: GroupItem['rarity'], blurb: string): GroupItem => ({
    id: `${slot}:${skin}`,
    slot,
    skin,
    name,
    rarity,
    price: GROUP_PRICE[rarity],
    blurb,
});

export const GROUP_ITEMS: GroupItem[] = [
    item('board', 'golden', 'Golden Studio', 'legendary', 'Navy and gold, every tile glowing like prime-time TV.'),
    item('board', 'neon', 'Neon Grid', 'epic', 'Pink and cyan outlines on black.'),
    item('board', 'chalk', 'Chalkboard', 'rare', 'Chalk on a green board, wooden frame.'),
    item('board', 'pub', 'Pub Quiz', 'rare', 'Cream cards on an old wooden table.'),
    item('table', 'velvet', 'Red Velvet', 'legendary', 'Deep red velvet with a gold rail.'),
    item('table', 'space', 'Space Table', 'epic', 'A table floating among the stars.'),
    item('table', 'felt', 'Casino Felt', 'rare', 'Classic green felt and a wood rim.'),
    item('table', 'beach', 'Beach Towel', 'rare', 'A striped towel on the sand, after sunset.'),
    item('stage', 'award', 'Award Night', 'legendary', 'Red curtains and spotlights on the podium.'),
    item('stage', 'stadium', 'Stadium', 'epic', 'Floodlights, a full crowd and a green pitch.'),
    item('stage', 'rooftop', 'Rooftop', 'epic', 'City lights and fairy lights at night.'),
];
export const groupItemById = (id: string | undefined | null) => GROUP_ITEMS.find((i) => i.id === id);

export const BUY_WINDOW_MS = 48 * 60 * 60 * 1000;
// Phones' clocks differ a little: a pledge is only refunded for running out
// of time this long after the deadline, so a last-second chip-in can't be
// both spent and refunded.
export const REFUND_GRACE_MS = 10 * 60 * 1000;

export type GroupBuy = {
    id: string;
    item: string;
    by: string; // who started it
    at: number;
    until: number;
    members: string[]; // who must chip in (everyone in the group at the start)
    share: number;
    paid: Record<string, number>; // player id → when
};
export type GroupOwned = Record<string, { buy: string; at: number }>;
export type GroupLooks = Partial<Record<GroupSlot, string>>;
export type GroupUnlock = { item: string; buy: string; at: number; members: string[] };
export type Pledge = { g: string; item: string; share: number; at: number };

// The group fields this needs (kept loose so tests can pass plain objects).
export type GroupLike = {
    players: { id: string }[];
    benchedPlayers?: { id: string }[];
    groupBuy?: GroupBuy | null;
    groupOwned?: GroupOwned;
    groupLooks?: GroupLooks;
};

export const memberIds = (g: GroupLike): string[] => [...g.players, ...(g.benchedPlayers ?? [])].map((p) => p.id);
export const shareFor = (price: number, n: number): number => Math.ceil(price / Math.max(1, n));
export const groupOwns = (g: Pick<GroupLike, 'groupOwned'> | null | undefined, id: string): boolean => !!g?.groupOwned?.[id];
export const liveBuy = (g: Pick<GroupLike, 'groupBuy'> | null | undefined, now: number): GroupBuy | null =>
    g?.groupBuy && now <= g.groupBuy.until ? g.groupBuy : null;

// Who still has to chip in: the starting list, minus anyone who has left.
export const stillToPay = (buy: GroupBuy, g: GroupLike): string[] => {
    const here = new Set(memberIds(g));
    return buy.members.filter((id) => here.has(id) && !buy.paid[id]);
};

export type Step = { ok: true; buy: GroupBuy; complete: boolean } | { ok: false; reason: string };

export const startBuy = (g: GroupLike, itemId: string, uid: string, coins: number, now: number, id: string): Step => {
    const it = groupItemById(itemId);
    if (!it) return { ok: false, reason: 'That isn’t in the shop.' };
    if (groupOwns(g, itemId)) return { ok: false, reason: 'Your group already has it.' };
    if (liveBuy(g, now)) return { ok: false, reason: 'Finish the group buy that’s already going first.' };
    const members = memberIds(g);
    if (!members.includes(uid)) return { ok: false, reason: 'You’re not in this group.' };
    const share = shareFor(it.price, members.length);
    if (coins < share) return { ok: false, reason: `Your share is ${share}. You need ${share - coins} more.` };
    const buy: GroupBuy = { id, item: itemId, by: uid, at: now, until: now + BUY_WINDOW_MS, members, share, paid: { [uid]: now } };
    return { ok: true, buy, complete: stillToPay(buy, g).length === 0 };
};

export const chipIn = (g: GroupLike, buyId: string, uid: string, coins: number, now: number): Step => {
    const buy = liveBuy(g, now);
    if (!buy || buy.id !== buyId) return { ok: false, reason: 'This group buy has ended.' };
    if (!buy.members.includes(uid)) return { ok: false, reason: 'You joined after this one started, so it’s on the others.' };
    if (buy.paid[uid]) return { ok: false, reason: 'You’ve already chipped in.' };
    if (coins < buy.share) return { ok: false, reason: `You need ${buy.share - coins} more.` };
    const next: GroupBuy = { ...buy, paid: { ...buy.paid, [uid]: now } };
    return { ok: true, buy: next, complete: stillToPay(next, g).length === 0 };
};

// The starter can call it off, and anyone who hasn't paid can say they
// can't make it (either ends it for everyone, with refunds).
export const mayCancel = (buy: GroupBuy, uid: string): boolean => buy.by === uid || (buy.members.includes(uid) && !buy.paid[uid]);

export type Outcome = 'spent' | 'refund' | 'pending';
export const pledgeOutcome = (buyId: string, p: Pledge, g: GroupLike | null, now: number): Outcome => {
    if (!g) return 'refund'; // the group is gone
    if (g.groupOwned?.[p.item]?.buy === buyId) return 'spent';
    const buy = g.groupBuy;
    if (buy && buy.id === buyId && now <= buy.until + REFUND_GRACE_MS) return 'pending';
    return 'refund';
};

// The group's choice for a slot, if the group owns it ('classic' otherwise).
export const groupLook = (g: Pick<GroupLike, 'groupLooks' | 'groupOwned'> | null | undefined, slot: GroupSlot): string => {
    const skin = g?.groupLooks?.[slot];
    return skin && groupOwns(g, `${slot}:${skin}`) ? skin : 'classic';
};
