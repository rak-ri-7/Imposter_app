// 🪙 Everything that changes coins or ownership, decided here on the
// server. Phones can't write wallets or the group's owned items (see
// firestore.rules); they ask these functions instead.
//
// Written against a tiny database interface (Db) so the same code runs on
// Firestore (index.ts) and on an in-memory copy in the tests.
import { applyCoins, buy, equip, looksOf, mergeWallets, pledge, settlePledge, walletOf, emptyWallet, type Wallet } from '../../../src/shared/collectibles/wallet';
import {
    chipIn,
    groupItemById,
    mayCancel,
    memberIds,
    startBuy,
    type GroupBuy,
    type GroupLike,
} from '../../../src/shared/collectibles/groupBuy';
import type { GameResult } from '../../../src/shared/types';

export const DELETE = Symbol('delete');
export type Fields = Record<string, unknown>;
export interface Tx {
    get(path: string): Promise<Fields | null>;
    set(path: string, data: Fields): void;
    update(path: string, fields: Fields): void; // dotted keys; DELETE removes
}
export interface Db {
    run<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
    now(): number;
}

export class Refused extends Error {}
function no(reason: string): never {
    throw new Refused(reason);
}

type Group = GroupLike & {
    id?: string;
    lastResult?: GameResult | null;
    looks?: Record<string, Record<string, string>>;
};

const prof = (uid: string) => `profiles/${uid}`;
const grp = (gid: string) => `groups/${gid}`;
const okId = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length < 200 && !s.includes('/');

// Write a wallet: onto the existing profile, or a new minimal one.
const putWallet = (tx: Tx, uid: string, exists: boolean, wallet: Wallet, now: number) => {
    if (exists) tx.update(prof(uid), { wallet, updatedAt: now });
    else tx.set(prof(uid), { uid, total: 0, games: {}, synced: {}, circle: {}, updatedAt: now, wallet });
};
const sameLooks = (a: unknown, b: unknown) => JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});

// ── After a game, and whenever the group should show my looks ─────────
// Pays the group's last result once (the daily cap applies), and tells the
// group what I have on.
export const syncMe = (db: Db, uid: string, gid: unknown) =>
    db.run(async (tx) => {
        if (!okId(gid)) no('Which group?');
        const [g, p] = [(await tx.get(grp(gid))) as Group | null, await tx.get(prof(uid))];
        if (!g) no('This group has closed.');
        const now = db.now();
        let w = walletOf(p?.wallet as Wallet | undefined);
        let coins = 0;
        if (g!.lastResult) {
            const c = applyCoins(w, g!.lastResult, uid);
            if (c) {
                w = c.wallet;
                coins = c.earned;
                putWallet(tx, uid, !!p, w, now);
            }
        }
        const looks = looksOf(w);
        if (memberIds(g!).includes(uid) && !sameLooks(g!.looks?.[uid], looks)) tx.update(grp(gid as string), { [`looks.${uid}`]: looks });
        return { coins, looks };
    });

// ── The shop ────────────────────────────────────────────────────────────
const shop = (db: Db, uid: string, itemId: unknown, gid: unknown, step: typeof buy) =>
    db.run(async (tx) => {
        if (!okId(itemId)) no('That isn’t in the shop.');
        const p = await tx.get(prof(uid));
        const g = okId(gid) ? ((await tx.get(grp(gid))) as Group | null) : null;
        const r = step(p?.wallet as Wallet | undefined, itemId as string);
        if (!r.ok) no(r.reason);
        const w = (r as { wallet: Wallet }).wallet;
        putWallet(tx, uid, !!p, w, db.now());
        if (g && memberIds(g).includes(uid)) tx.update(grp(gid as string), { [`looks.${uid}`]: looksOf(w) });
        return { wallet: w };
    });
export const buyItem = (db: Db, uid: string, itemId: unknown, gid?: unknown) => shop(db, uid, itemId, gid, buy);
export const equipItem = (db: Db, uid: string, itemId: unknown, gid?: unknown) => shop(db, uid, itemId, gid, equip);

// ── Group buys ──────────────────────────────────────────────────────────
// Settle every share of a buy that has ended: spent (unlocked, and still in
// the group) or refunded (called off, ran out, or left before it unlocked).
// All the profiles are read first (Firestore wants reads before writes).
const settleAll = async (tx: Tx, buy: GroupBuy, g: Group, unlocked: boolean, now: number, preread: Record<string, Fields | null> = {}) => {
    const here = new Set(memberIds(g));
    const ids = Object.keys(buy.paid);
    const profiles: Record<string, Fields | null> = { ...preread };
    for (const id of ids) if (!(id in profiles)) profiles[id] = await tx.get(prof(id));
    return () => {
        for (const id of ids) {
            const p = profiles[id];
            if (!p) continue;
            const outcome = unlocked && here.has(id) ? 'spent' : 'refund';
            const w = settlePledge(p.wallet as Wallet | undefined, buy.id, outcome);
            if (!w) continue;
            if (outcome === 'refund') w.lastRefund = { amount: buy.share, item: buy.item, at: now };
            tx.update(prof(id), { wallet: w, updatedAt: now });
        }
    };
};

const finish = (tx: Tx, gid: string, buy: GroupBuy, now: number) => {
    const it = groupItemById(buy.item)!;
    tx.update(grp(gid), {
        groupBuy: DELETE,
        [`groupOwned.${buy.item}`]: { buy: buy.id, at: now },
        [`groupLooks.${it.slot}`]: it.skin,
        groupUnlock: { item: buy.item, buy: buy.id, at: now, members: Object.keys(buy.paid) },
    });
};

// Start (newId) or chip in (buyId): hold my share, and unlock if I'm last.
const take = (db: Db, uid: string, gid: unknown, kind: 'start' | 'chip', arg: unknown, newId: string) =>
    db.run(async (tx) => {
        if (!okId(gid) || !okId(arg)) no('Something’s missing. Try again.');
        const g = (await tx.get(grp(gid))) as Group | null;
        if (!g) no('This group has closed.');
        const p = await tx.get(prof(uid));
        const now = db.now();
        const w0 = walletOf(p?.wallet as Wallet | undefined);
        const s = kind === 'start' ? startBuy(g!, arg as string, uid, w0.coins, now, newId) : chipIn(g!, arg as string, uid, w0.coins, now);
        if (!s.ok) no(s.reason);
        const { buy, complete } = s as { buy: GroupBuy; complete: boolean };
        const held = pledge(w0, buy.id, { g: gid as string, item: buy.item, share: buy.share, at: now });
        if (!held.ok) no(held.reason);
        const w = (held as { wallet: Wallet }).wallet;
        if (!complete) {
            putWallet(tx, uid, !!p, w, now);
            tx.update(grp(gid as string), { groupBuy: buy });
            return { unlocked: false };
        }
        // Last share in: settle everyone (my share included, from memory).
        const settle = await settleAll(tx, buy, g!, true, now, { [uid]: { ...(p ?? {}), wallet: w } });
        if (!p) putWallet(tx, uid, false, w, now);
        settle();
        finish(tx, gid as string, buy, now);
        return { unlocked: true };
    });
export const startGroupBuy = (db: Db, uid: string, gid: unknown, itemId: unknown, newId: string) => take(db, uid, gid, 'start', itemId, newId);
export const chipInGroupBuy = (db: Db, uid: string, gid: unknown, buyId: unknown) => take(db, uid, gid, 'chip', buyId, '');

// Called off by the starter, or by someone who hasn't paid; or (uid null)
// ended by the server because it ran out of time.
export const cancelGroupBuy = (db: Db, uid: string | null, gid: unknown, buyId: unknown) =>
    db.run(async (tx) => {
        if (!okId(gid) || !okId(buyId)) no('Something’s missing. Try again.');
        const g = (await tx.get(grp(gid))) as Group | null;
        const buy = g?.groupBuy;
        if (!g || !buy || buy.id !== buyId) return { ended: false }; // already over
        const now = db.now();
        if (uid ? !mayCancel(buy, uid) : now <= buy.until) no('Only the starter, or someone who hasn’t paid, can call it off.');
        const settle = await settleAll(tx, buy, g, false, now);
        settle();
        tx.update(grp(gid as string), { groupBuy: DELETE });
        return { ended: true };
    });

// ── Moving to a new phone with the player tag ───────────────────────────
// The phone has already pointed the tag at itself (tags/{id} = { uid: me,
// prev: old }); only a phone that knew the tag can do that. This moves the
// old phone's coins and items across, once.
export const claimTagWallet = (db: Db, uid: string, tagId: unknown) =>
    db.run(async (tx) => {
        if (!okId(tagId)) no('Which tag?');
        const t = await tx.get(`tags/${tagId}`);
        const prev = t?.prev;
        if (!t || t.uid !== uid || !okId(prev) || prev === uid) no('That tag isn’t yours.');
        const [old, mine] = [await tx.get(prof(prev as string)), await tx.get(prof(uid))];
        const ow = walletOf(old?.wallet as Wallet | undefined);
        if (!old || (ow.coins === 0 && ow.owned.length === 0 && ow.earned === 0)) return { moved: 0 };
        const now = db.now();
        // Shares the old phone has held stay with it (they're settled there).
        const moving = { ...ow, pledges: {} };
        const merged = mergeWallets(moving, mine?.wallet as Wallet | undefined);
        merged.pledges = { ...walletOf(mine?.wallet as Wallet | undefined).pledges };
        putWallet(tx, uid, !!mine, merged, now);
        tx.update(prof(prev as string), { wallet: { ...emptyWallet(), pledges: ow.pledges ?? {} }, updatedAt: now });
        return { moved: ow.coins };
    });
