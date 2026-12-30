// 🪙 The wallet: Couch Coins and what you own, kept on your profile.
// Pure functions (tested without Firestore).
//
// Earning (once per finished game, counted on your own phone when it
// syncs your profile, the same step that counts your records):
//   • PLAY for finishing a game at all,
//   • PLACE[rank] for 1st / 2nd / 3rd (only if someone finished behind you),
//   • DAILY for your first game of the day,
// at most DAILY_CAP a day in all, so a game left running can't farm coins.
import type { GameResult } from '../types';
import { LOOK_KINDS, itemById, type ItemKind, type Looks } from './catalog';
import { PACKS, type PackId } from './stickers';
import type { Pledge } from './groupBuy';

export const PLAY = 15;
export const PLACE: Record<number, number> = { 1: 25, 2: 15, 3: 10 };
export const DAILY = 50;
export const DAILY_CAP = 400;
const SEEN = 40; // result keys remembered (never counted twice)

export type Wallet = {
    coins: number;
    earned: number;              // all-time, for the record
    seen: string[];              // results already paid out
    day?: string;                // the day `dayEarned` is for
    dayEarned?: number;
    owned: string[];             // item ids (free ones needn't be listed)
    equipped: Partial<Record<ItemKind, string>>; // skin per kind
    pledges?: Record<string, Pledge>; // 👥 shares held for group buys, by buy id
    lastRefund?: { amount: number; item: string; at: number }; // 👥 a group buy that didn't happen (for the toast)
    movedInAt?: number;          // 🏷️ when another phone's wallet last moved in (server only)
};

export const emptyWallet = (): Wallet => ({ coins: 0, earned: 0, seen: [], owned: [], equipped: {} });
export const walletOf = (w: Partial<Wallet> | undefined | null): Wallet => ({
    ...emptyWallet(),
    ...(w ?? {}),
    seen: [...(w?.seen ?? [])],
    owned: [...(w?.owned ?? [])],
    equipped: { ...(w?.equipped ?? {}) },
    pledges: { ...(w?.pledges ?? {}) },
});

const dayOf = (at: number): string => new Date(at).toDateString();

// What a result pays this player, before the daily cap (0 if not in it).
export const payFor = (res: GameResult, uid: string, firstToday: boolean): number => {
    const me = res.rows.find((r) => r.id === uid);
    if (!me) return 0;
    const behind = res.rows.some((r) => r.rank > me.rank);
    return PLAY + (behind ? PLACE[me.rank] ?? 0 : 0) + (firstToday ? DAILY : 0);
};

// Pay out a result once. Returns the new wallet and what was added, or null.
export const applyCoins = (w0: Wallet | undefined, res: GameResult, uid: string): { wallet: Wallet; earned: number } | null => {
    const w = walletOf(w0);
    if (!res?.key || w.seen.includes(res.key) || !res.rows.some((r) => r.id === uid)) return null;
    const day = dayOf(res.at);
    const sameDay = w.day === day;
    const soFar = sameDay ? w.dayEarned ?? 0 : 0;
    const pay = Math.max(0, Math.min(payFor(res, uid, !sameDay), DAILY_CAP - soFar));
    w.seen = [...w.seen, res.key].slice(-SEEN);
    w.day = day;
    w.dayEarned = soFar + pay;
    w.coins += pay;
    w.earned += pay;
    return { wallet: w, earned: pay };
};

export const owns = (w: Wallet | undefined, id: string): boolean => !!itemById(id) && (itemById(id)!.price === 0 || (w?.owned ?? []).includes(id));

export type BuyResult = { ok: true; wallet: Wallet } | { ok: false; reason: string };
export const buy = (w0: Wallet | undefined, id: string): BuyResult => {
    const w = walletOf(w0);
    const item = itemById(id);
    if (!item) return { ok: false, reason: 'That isn’t in the shop.' };
    if (owns(w, id)) return { ok: false, reason: 'You already have it.' };
    if (w.coins < item.price) return { ok: false, reason: `You need ${item.price - w.coins} more.` };
    w.coins -= item.price;
    w.owned = [...w.owned, id];
    if (item.kind !== 'reactions') w.equipped = { ...w.equipped, [item.kind]: item.skin }; // put it straight on
    return { ok: true, wallet: w };
};

export const equip = (w0: Wallet | undefined, id: string): BuyResult => {
    const w = walletOf(w0);
    const item = itemById(id);
    if (!item) return { ok: false, reason: 'That isn’t in the shop.' };
    if (!owns(w, id)) return { ok: false, reason: 'Buy it first.' };
    w.equipped = { ...w.equipped, [item.kind]: item.skin };
    return { ok: true, wallet: w };
};

export const equippedId = (w: Wallet | undefined, kind: ItemKind): string => `${kind}:${w?.equipped?.[kind] ?? 'classic'}`;

// 💬 The reaction stickers this player can send: the starter pack plus each
// pack they own.
export const stickersOf = (w: Wallet | undefined) =>
    (Object.keys(PACKS) as PackId[]).filter((k) => owns(w, `reactions:${k}`)).flatMap((k) => PACKS[k].stickers);

// Moving to a new phone with the player tag: one wallet from two.
export const mergeWallets = (a: Wallet | undefined, b: Wallet | undefined): Wallet => {
    const x = walletOf(a);
    const y = walletOf(b);
    return {
        coins: x.coins + y.coins,
        earned: x.earned + y.earned,
        seen: [...new Set([...x.seen, ...y.seen])].slice(-SEEN),
        day: y.day ?? x.day,
        dayEarned: y.day ? y.dayEarned : x.dayEarned,
        owned: [...new Set([...x.owned, ...y.owned])],
        equipped: { ...x.equipped, ...y.equipped },
        pledges: { ...x.pledges, ...y.pledges },
    };
};

// What the group should show for this player: only non-classic, owned skins.
export const looksOf = (w: Wallet | undefined): Looks => {
    const out: Looks = {};
    for (const kind of LOOK_KINDS) {
        const skin = w?.equipped?.[kind];
        if (skin && skin !== 'classic' && owns(w, `${kind}:${skin}`)) out[kind] = skin;
    }
    return out;
};

// 👥 Group buys: hold a share (gone from your balance, not spent yet), and
// settle it once the buy is decided.
export const pledge = (w0: Wallet | undefined, buyId: string, p: Pledge): BuyResult => {
    const w = walletOf(w0);
    if (w.pledges?.[buyId]) return { ok: false, reason: 'You’ve already chipped in.' };
    if (w.coins < p.share) return { ok: false, reason: `You need ${p.share - w.coins} more.` };
    w.coins -= p.share;
    w.pledges = { ...w.pledges, [buyId]: p };
    return { ok: true, wallet: w };
};
export const settlePledge = (w0: Wallet | undefined, buyId: string, outcome: 'spent' | 'refund'): Wallet | null => {
    const w = walletOf(w0);
    const p = w.pledges?.[buyId];
    if (!p) return null;
    if (outcome === 'refund') w.coins += p.share;
    const { [buyId]: _, ...rest } = w.pledges!;
    w.pledges = rest;
    return w;
};
