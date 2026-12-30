// 👥 Group buys: splitting, chipping in, unlocking, refunds. Run: npx tsx tests/group-buy.test.ts
import * as G from '../src/shared/collectibles/groupBuy';
import * as W from '../src/shared/collectibles/wallet';

let passed = 0, failed = 0;
const check = (c: unknown, name: string) => { if (c) passed++; else { failed++; console.error('FAIL ', name); } };
const T0 = 1_800_000_000_000;
const group = (ids: string[], extra: Partial<G.GroupLike> = {}): G.GroupLike => ({ players: ids.map((id) => ({ id })), ...extra });

// Catalogue
check(G.GROUP_ITEMS.length === 11, 'eleven group items');
check(new Set(G.GROUP_ITEMS.map((i) => i.id)).size === G.GROUP_ITEMS.length, 'ids are unique');
check(G.GROUP_ITEMS.every((i) => i.id === `${i.slot}:${i.skin}` && i.price === G.GROUP_PRICE[i.rarity]), 'ids and prices follow the rules');
check(G.GROUP_SLOTS.every((s) => G.GROUP_ITEMS.some((i) => i.slot === s)), 'every slot has something to buy');

// Splitting
check(G.shareFor(6000, 6) === 1000, '6,000 between 6 is 1,000 each');
check(G.shareFor(6000, 8) === 750, 'more players, smaller share');
check(G.shareFor(1200, 7) === 172, 'shares round up');
check(G.shareFor(1200, 1) === 1200, 'on your own you pay it all');

// Starting
const six = group(['a', 'b', 'c', 'd', 'e', 'f'], { benchedPlayers: [] });
let s = G.startBuy(six, 'board:golden', 'a', 999, T0, 'x1');
check(!s.ok && /1000/.test(s.reason), 'can\'t start without your own share');
s = G.startBuy(six, 'board:golden', 'a', 1000, T0, 'x1');
check(s.ok && s.buy.share === 1000 && s.buy.members.length === 6 && !!s.buy.paid.a && !s.complete, 'starter chips in straight away');
check(s.ok && s.buy.until === T0 + G.BUY_WINDOW_MS, '48 hours to finish');
const benched = group(['a', 'b'], { benchedPlayers: [{ id: 'c' }] });
const sb = G.startBuy(benched, 'table:felt', 'a', 9999, T0, 'x9');
check(sb.ok && sb.buy.members.length === 3 && sb.buy.share === 400, 'people sitting out are in the split too');
const solo = G.startBuy(group(['a']), 'stage:award', 'a', 6000, T0, 'x2');
check(solo.ok && solo.complete, 'a group of one unlocks it at once');
check(!G.startBuy(group(['a']), 'board:nope', 'a', 1e6, T0, 'x').ok, 'unknown items refused');
check(!G.startBuy(group(['a'], { groupOwned: { 'board:golden': { buy: 'old', at: 1 } } }), 'board:golden', 'a', 1e6, T0, 'x').ok, 'can\'t buy what the group owns');
check(!G.startBuy(group(['z']), 'board:golden', 'a', 1e6, T0, 'x').ok, 'only members can start one');

// Chipping in
if (s.ok) {
    let g = { ...six, groupBuy: s.buy };
    check(!G.startBuy(g, 'table:felt', 'b', 1e6, T0 + 1, 'y').ok, 'one group buy at a time');
    check(G.startBuy(g, 'table:felt', 'b', 1e6, s.buy.until + 1, 'y').ok, 'an expired buy doesn\'t block a new one');
    check(!G.chipIn(g, s.buy.id, 'a', 5000, T0 + 1).ok, 'no paying twice');
    check(!G.chipIn(g, s.buy.id, 'b', 999, T0 + 1).ok, 'not enough coins, no chip-in');
    check(!G.chipIn(g, 'other', 'b', 5000, T0 + 1).ok, 'wrong buy refused');
    check(!G.chipIn(g, s.buy.id, 'b', 5000, s.buy.until + 1).ok, 'too late refused');
    const late = { ...g, players: [...g.players, { id: 'new' }] };
    check(!G.chipIn(late, s.buy.id, 'new', 5000, T0 + 1).ok, 'someone who joined later doesn\'t pay');
    let buy = s.buy;
    for (const id of ['b', 'c', 'd', 'e']) {
        const r = G.chipIn({ ...g, groupBuy: buy }, buy.id, id, 1000, T0 + 10);
        check(r.ok && !r.complete, `${id} chips in, still waiting`);
        if (r.ok) buy = r.buy;
    }
    check(G.stillToPay(buy, g).join() === 'f', 'waiting on f');
    const last = G.chipIn({ ...g, groupBuy: buy }, buy.id, 'f', 1000, T0 + 20);
    check(last.ok && last.complete, 'the last share unlocks it');
    // Someone who hasn't paid leaves: they're not waited on
    const gone = { ...g, players: g.players.filter((p) => p.id !== 'f'), groupBuy: buy };
    check(G.stillToPay(buy, gone).length === 0, 'a leaver is no longer waited on');
    // Cancelling
    check(G.mayCancel(buy, 'a'), 'the starter can call it off');
    check(G.mayCancel(buy, 'f'), 'someone who hasn\'t paid can say they can\'t make it');
    check(!G.mayCancel(buy, 'b'), 'someone who paid can\'t cancel it for everyone');
    check(!G.mayCancel(buy, 'stranger'), 'outsiders can\'t cancel');
}

// Pledges: held, then spent or refunded
{
    const p: G.Pledge = { g: 'G1', item: 'board:golden', share: 1000, at: T0 };
    let w = { ...W.emptyWallet(), coins: 1500 };
    const held = W.pledge(w, 'x1', p);
    check(held.ok && held.wallet.coins === 500, 'a share leaves your balance');
    check(!W.pledge({ ...W.emptyWallet(), coins: 10 }, 'x1', p).ok, 'can\'t pledge what you haven\'t got');
    if (held.ok) {
        w = held.wallet;
        check(!W.pledge(w, 'x1', p).ok, 'one pledge per buy');
        const buy: G.GroupBuy = { id: 'x1', item: 'board:golden', by: 'a', at: T0, until: T0 + G.BUY_WINDOW_MS, members: ['a', 'b'], share: 1000, paid: { a: T0 } };
        const g = group(['a', 'b'], { groupBuy: buy });
        check(G.pledgeOutcome('x1', p, g, T0 + 5) === 'pending', 'still running: held');
        check(G.pledgeOutcome('x1', p, g, buy.until + 1) === 'pending', 'just past the deadline: still held (clock grace)');
        check(G.pledgeOutcome('x1', p, g, buy.until + G.REFUND_GRACE_MS + 1) === 'refund', 'ran out of time: refunded');
        check(G.pledgeOutcome('x1', p, group(['a', 'b']), T0 + 5) === 'refund', 'called off: refunded');
        check(G.pledgeOutcome('x1', p, null, T0 + 5) === 'refund', 'group gone: refunded');
        const owned = group(['a', 'b'], { groupOwned: { 'board:golden': { buy: 'x1', at: T0 } } });
        check(G.pledgeOutcome('x1', p, owned, T0 + 5) === 'spent', 'unlocked: spent');
        const ownedOther = group(['a', 'b'], { groupOwned: { 'board:golden': { buy: 'x2', at: T0 } } });
        check(G.pledgeOutcome('x1', p, ownedOther, T0 + 5) === 'refund', 'unlocked by a later buy: this share refunded');
        const spent = W.settlePledge(w, 'x1', 'spent')!;
        check(spent.coins === 500 && !spent.pledges?.x1, 'spent: gone for good');
        const back = W.settlePledge(w, 'x1', 'refund')!;
        check(back.coins === 1500 && !back.pledges?.x1, 'refund: every coin back');
        check(W.settlePledge(back, 'x1', 'refund') === null, 'never refunded twice');
        const m = W.mergeWallets(w, { ...W.emptyWallet(), pledges: { x9: p } });
        check(!!m.pledges?.x1 && !!m.pledges?.x9, 'moving phones keeps pledges');
    }
}

// What's switched on
{
    const g = { groupOwned: { 'board:golden': { buy: 'x', at: 1 } }, groupLooks: { board: 'golden', table: 'velvet' } };
    check(G.groupLook(g, 'board') === 'golden', 'an owned board shows');
    check(G.groupLook(g, 'table') === 'classic', 'a table the group doesn\'t own doesn\'t');
    check(G.groupLook(null, 'stage') === 'classic', 'no group: classic');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
