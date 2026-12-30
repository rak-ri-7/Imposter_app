// Server money rules, on an in-memory Firestore. Run: npm test
import * as ops from '../src/ops';
import { BUY_WINDOW_MS, REFUND_GRACE_MS } from '../../../src/shared/collectibles/groupBuy';

let passed = 0, failed = 0;
const check = (c: unknown, name: string) => { if (c) passed++; else { failed++; console.error('FAIL ', name); } };

// ── A small Firestore: reads before writes, updates need the doc, all-or-nothing.
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
class FakeDb implements ops.Db {
    docs: Record<string, ops.Fields> = {};
    t = 1_800_000_000_000;
    now = () => this.t;
    async run<T>(fn: (tx: ops.Tx) => Promise<T>): Promise<T> {
        const staged: Record<string, ops.Fields | null> = {};
        let wrote = false;
        const cur = (p: string) => (p in staged ? staged[p] : this.docs[p] ? clone(this.docs[p]) : null);
        const tx: ops.Tx = {
            get: async (p) => { if (wrote) throw new Error('read after write'); const d = this.docs[p]; return d ? clone(d) : null; },
            set: (p, d) => { wrote = true; staged[p] = clean(clone(d)); },
            update: (p, f) => {
                wrote = true;
                const d = cur(p);
                if (!d) throw new Error(`update on missing ${p}`);
                for (const [k, v] of Object.entries(f)) {
                    const parts = k.split('.');
                    let o: any = d;
                    for (const q of parts.slice(0, -1)) o = o[q] ??= {};
                    if (v === ops.DELETE) delete o[parts.at(-1)!]; else o[parts.at(-1)!] = clone(v);
                }
                staged[p] = d;
            },
        };
        const out = await fn(tx);
        for (const [p, d] of Object.entries(staged)) if (d) this.docs[p] = d; else delete this.docs[p];
        return out;
    }
    wallet(uid: string) { return (this.docs[`profiles/${uid}`]?.wallet ?? {}) as any; }
    group(gid = 'G') { return this.docs[`groups/${gid}`] as any; }
}
const clean = (d: ops.Fields) => d;
const refused = async (p: Promise<unknown>, re?: RegExp) => {
    try { await p; return false; } catch (e) { return e instanceof ops.Refused && (!re || re.test((e as Error).message)); }
};
const setup = (coins: Record<string, number>, extra: Record<string, unknown> = {}) => {
    const db = new FakeDb();
    const ids = Object.keys(coins);
    db.docs['groups/G'] = { players: ids.map((id) => ({ id, name: id })), hostId: ids[0], ...extra };
    for (const [id, c] of Object.entries(coins)) if (c >= 0) db.docs[`profiles/${id}`] = { uid: id, total: 0, wallet: { coins: c, earned: c, seen: [], owned: [], equipped: {} } };
    return db;
};
const result = (key: string, ranks: [string, number][], at: number) => ({ key, at, game: 'quiz-board', rows: ranks.map(([id, rank]) => ({ id, name: id, rank })) });

(async () => {
    // ── Earning ───────────────────────────────────────────────────────
    {
        const db = setup({ a: 0, b: 0, c: -1 }, {});
        db.group().lastResult = result('r1', [['a', 1], ['b', 2], ['c', 3]], db.t);
        const r = await ops.syncMe(db, 'a', 'G');
        check(r.coins === 15 + 25 + 50, `winner gets play + 1st + daily (${r.coins})`);
        check((await ops.syncMe(db, 'a', 'G')).coins === 0, 'the same result never pays twice');
        const c = await ops.syncMe(db, 'c', 'G');
        check(c.coins === 65 && db.wallet('c').coins === 65, 'a player with no profile yet gets one, with the coins');
        check(await refused(ops.syncMe(db, 'a', 'nope')), 'unknown group refused');
        check(await refused(ops.syncMe(db, 'a', 'x/y')), 'odd ids refused');
        // Daily cap
        let total = db.wallet('a').coins;
        for (let i = 2; i < 40; i++) { db.group().lastResult = result(`r${i}`, [['a', 1], ['b', 2]], db.t); total = (await ops.syncMe(db, 'a', 'G')).coins + total; }
        check(db.wallet('a').coins === 400, `no more than 400 a day, however many results (${db.wallet('a').coins})`);
        db.t += 86_400_000;
        db.group().lastResult = result('next', [['a', 1], ['b', 2]], db.t);
        check((await ops.syncMe(db, 'a', 'G')).coins > 0, 'tomorrow it pays again');
        const outsider = setup({ a: 0, z: 0 });
        outsider.group().lastResult = result('q', [['a', 1]], outsider.t);
        check((await ops.syncMe(outsider, 'z', 'G')).coins === 0, 'nothing for a result you weren\'t in');
    }
    // ── Looks follow the wallet, only into groups you're in ────────────
    {
        const { ITEMS } = await import('../../../src/shared/collectibles/catalog');
        const it = ITEMS.find((i) => i.kind === 'bomb' && i.price > 0 && i.price <= 1000)!;
        const db = setup({ a: 1000, b: 0 });
        const r = await ops.buyItem(db, 'a', it.id, 'G');
        check(db.wallet('a').coins === 1000 - it.price && db.wallet('a').owned.includes(it.id), 'buying takes the price and adds the item');
        check(db.group().looks?.a?.bomb === it.skin, 'the group sees it on');
        check(await refused(ops.buyItem(db, 'a', it.id, 'G'), /already/), 'can\'t buy twice');
        check(await refused(ops.buyItem(db, 'b', it.id, 'G'), /more/), 'can\'t buy without the coins');
        check(await refused(ops.equipItem(db, 'b', it.id, 'G'), /Buy it first/), 'can\'t wear what you don\'t own');
        check(await refused(ops.buyItem(db, 'a', 'bomb:made-up')), 'made-up items refused');
        const other = setup({ x: 0 });
        other.docs['profiles/a'] = clone(db.docs['profiles/a']);
        await ops.equipItem(other, 'a', it.id, 'G');
        check(!other.group().looks?.a, 'never writes looks into a group you\'re not in');
        await ops.syncMe(db, 'a', 'G');
        check(db.group().looks?.a?.bomb === it.skin, 'sync keeps the group\'s copy right');
        check(r.wallet.coins === db.wallet('a').coins, 'the app gets the new wallet back');
    }
    // ── Group buys ─────────────────────────────────────────────────────
    {
        const db = setup({ a: 2500, b: 1000, c: 0 });
        check(await refused(ops.startGroupBuy(db, 'c', 'G', 'stage:award', 'x0'), /share/), 'can\'t start without your share');
        const s = await ops.startGroupBuy(db, 'a', 'G', 'stage:award', 'x1');
        check(!s.unlocked && db.wallet('a').coins === 500 && db.wallet('a').pledges.x1.share === 2000 && db.group().groupBuy.id === 'x1', 'starting holds 2,000 of 6,000 (3 players)');
        check(await refused(ops.startGroupBuy(db, 'b', 'G', 'board:chalk', 'x2'), /already going/), 'one at a time');
        check(await refused(ops.chipInGroupBuy(db, 'b', 'G', 'x1'), /more/), 'not enough coins');
        db.docs['profiles/b'].wallet = { ...db.wallet('b'), coins: 2500 };
        db.docs['profiles/c'].wallet = { ...db.wallet('c'), coins: 2000 };
        await ops.chipInGroupBuy(db, 'b', 'G', 'x1');
        check(await refused(ops.chipInGroupBuy(db, 'b', 'G', 'x1'), /already/), 'no paying twice');
        check(await refused(ops.cancelGroupBuy(db, 'b', 'G', 'x1')), 'someone who paid can\'t cancel it');
        const done = await ops.chipInGroupBuy(db, 'c', 'G', 'x1');
        check(done.unlocked, 'last share unlocks');
        const g = db.group();
        check(g.groupOwned['stage:award'].buy === 'x1' && g.groupLooks.stage === 'award' && !g.groupBuy && g.groupUnlock.members.length === 3, 'group owns it, it\'s on, buy closed');
        check(['a', 'b', 'c'].every((id) => !db.wallet(id).pledges?.x1), 'every share settled');
        check(db.wallet('a').coins === 500 && db.wallet('b').coins === 500 && db.wallet('c').coins === 0, 'everyone paid exactly their share');
        check(await refused(ops.startGroupBuy(db, 'a', 'G', 'stage:award', 'x3'), /already has/), 'can\'t buy it again');
    }
    {
        // Called off: everyone who paid gets it back, with a note for the toast
        const db = setup({ a: 3000, b: 3000, c: 3000 });
        await ops.startGroupBuy(db, 'a', 'G', 'board:golden', 'y1');
        await ops.chipInGroupBuy(db, 'b', 'G', 'y1');
        check(await refused(ops.cancelGroupBuy(db, 'zz', 'G', 'y1')), 'outsiders can\'t cancel');
        await ops.cancelGroupBuy(db, 'c', 'G', 'y1'); // c hasn't paid: "I can't make it"
        check(db.wallet('a').coins === 3000 && db.wallet('b').coins === 3000, 'all coins back');
        check(db.wallet('a').lastRefund?.amount === 2000 && !db.wallet('c').lastRefund, 'refund note only for those who paid');
        check(!db.group().groupBuy && !db.group().groupOwned, 'nothing owned');
        check((await ops.cancelGroupBuy(db, 'a', 'G', 'y1')).ended === false, 'cancelling twice is harmless');
    }
    {
        // Ran out of time: only the server may end it, and only after the deadline
        const db = setup({ a: 3000, b: 3000 });
        await ops.startGroupBuy(db, 'a', 'G', 'table:felt', 'z1');
        check(await refused(ops.cancelGroupBuy(db, null, 'G', 'z1')), 'not before the deadline');
        db.t += BUY_WINDOW_MS + 1;
        check(await refused(ops.chipInGroupBuy(db, 'b', 'G', 'z1'), /ended/), 'too late to chip in');
        await ops.cancelGroupBuy(db, null, 'G', 'z1');
        check(db.wallet('a').coins === 3000 && !db.group().groupBuy, 'expired: refunded and cleared');
        void REFUND_GRACE_MS;
    }
    {
        // Someone who paid leaves before it unlocks: refunded when it does
        const db = setup({ a: 9000, b: 9000, c: 9000 });
        await ops.startGroupBuy(db, 'a', 'G', 'board:golden', 'w1');
        await ops.chipInGroupBuy(db, 'b', 'G', 'w1');
        db.group().players = db.group().players.filter((p: any) => p.id !== 'b');
        const r = await ops.chipInGroupBuy(db, 'c', 'G', 'w1');
        check(r.unlocked, 'unlocks without the leaver');
        check(db.wallet('b').coins === 9000 && db.wallet('b').lastRefund?.amount === 2000, 'the leaver got their share back');
        check(db.wallet('a').coins === 7000 && db.wallet('c').coins === 7000, 'the others paid theirs');
    }
    {
        // A group of one: instant
        const db = setup({ a: 1200 });
        const r = await ops.startGroupBuy(db, 'a', 'G', 'board:chalk', 'v1');
        check(r.unlocked && db.wallet('a').coins === 0 && db.group().groupOwned['board:chalk'], 'alone: bought outright');
        const db2 = setup({ a: -1 });
        check(await refused(ops.startGroupBuy(db2, 'a', 'G', 'board:chalk', 'v2')), 'no profile, no coins, no buy');
    }
    // ── Moving phones ──────────────────────────────────────────────────
    {
        const db = setup({ old: 700, me: 100 });
        (db.docs['profiles/old'].wallet as { owned: string[] }).owned = ['bomb:x'];
        db.docs['tags/T1'] = { uid: 'me', prev: 'old' };
        db.docs['tags/T2'] = { uid: 'someoneelse', prev: 'old' };
        check(await refused(ops.claimTagWallet(db, 'me', 'T2'), /isn’t yours/), 'can\'t claim through someone else\'s tag');
        check(await refused(ops.claimTagWallet(db, 'me', 'nope')), 'unknown tag refused');
        const r = await ops.claimTagWallet(db, 'me', 'T1');
        check(r.moved === 700 && db.wallet('me').coins === 800 && db.wallet('me').owned.includes('bomb:x'), 'coins and items moved across');
        check(db.wallet('old').coins === 0 && db.wallet('old').owned.length === 0, 'the old phone is emptied');
        check((await ops.claimTagWallet(db, 'me', 'T1')).moved === 0 && db.wallet('me').coins === 800, 'claiming twice moves nothing more');
    }

    // ── Forged results don't pay ───────────────────────────────────────
    {
        // a fake result in a group you're not in
        const db = setup({ a: 0, b: 0 });
        db.docs['profiles/x'] = { uid: 'x', total: 0, wallet: { coins: 0, earned: 0, seen: [], owned: [], equipped: {} } };
        db.group().lastResult = result('f1', [['x', 1], ['a', 2]], db.t);
        check((await ops.syncMe(db, 'x', 'G')).coins === 0 && db.wallet('x').coins === 0, 'not in the group: no coins');
        // your own group, a result with only you in it
        db.docs['groups/H'] = { players: [{ id: 'x', name: 'x' }], hostId: 'x', lastResult: result('f2', [['x', 1]], db.t) };
        check((await ops.syncMe(db, 'x', 'H')).coins === 0, 'a result listing only you: no coins');
        // your group with you alone, the result padding the list with made-up players
        db.docs['groups/H'] = { players: [{ id: 'x', name: 'x' }], hostId: 'x', lastResult: result('f3', [['x', 1], ['ghost1', 2], ['ghost2', 3]], db.t) };
        check((await ops.syncMe(db, 'x', 'H')).coins === 0, 'made-up players who aren\u2019t in the group don\u2019t count');
        // an old result
        db.group().lastResult = result('f4', [['a', 1], ['b', 2]], db.t - ops.RESULT_FRESH_MS - 60_000);
        check((await ops.syncMe(db, 'a', 'G')).coins === 0, 'a result from over 30 minutes ago: no coins');
        // a result dated in the future
        db.group().lastResult = result('f5', [['a', 1], ['b', 2]], db.t + ops.RESULT_FRESH_MS + 60_000);
        check((await ops.syncMe(db, 'a', 'G')).coins === 0, 'a result dated in the future: no coins');
        // the real thing still pays, and someone who left mid-game doesn't spoil it
        db.group().lastResult = result('ok1', [['a', 1], ['b', 2], ['left', 3]], db.t - 5 * 60_000);
        check((await ops.syncMe(db, 'a', 'G')).coins > 0, 'a real, recent game pays (someone who left is just skipped)');
        // looks still sync even when there are no coins
        const r = await ops.syncMe(db, 'b', 'G');
        check(r.coins > 0 && !!r.looks, 'the other player in the game is paid too, and gets their looks back');
    }

    // ── Wallet moves: once a month, and no passing them along ──────────
    {
        const DAY = 24 * 60 * 60 * 1000;
        const db = setup({ a: 300, b: 300, c: 300, d: 0 });
        db.docs['tags/T1'] = { uid: 'd', prev: 'a' };
        check((await ops.claimTagWallet(db, 'd', 'T1')).moved === 300 && db.wallet('d').coins === 300, 'first move works');
        db.docs['tags/T2'] = { uid: 'd', prev: 'b' };
        check(await refused(ops.claimTagWallet(db, 'd', 'T2'), /recently/) && db.wallet('d').coins === 300, 'a second wallet into the same phone the same month is refused');
        db.docs['tags/T3'] = { uid: 'c', prev: 'd' };
        check(await refused(ops.claimTagWallet(db, 'c', 'T3'), /only just moved/) && db.wallet('c').coins === 300, 'a wallet that just moved in can\u2019t be passed on');
        db.t += 31 * DAY;
        check((await ops.claimTagWallet(db, 'd', 'T2')).moved === 300 && db.wallet('d').coins === 600, 'a month later it works again');
    }

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed) process.exit(1);
})();
