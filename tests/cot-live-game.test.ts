// tests/cot-live-game.test.ts — the heist rules for the live Court of Thieves
import { newPawn, stepWorld, CX, CY, SPEED, type Pawn } from '../src/games/cot-live/sim/world';
import * as G from '../src/games/cot-live/sim/game';
import { heistBot, newHeistBrain } from '../src/games/cot-live/sim/bots';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
let seed = 11; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const ids = ['p_ann', 'p_bob', 'p_cat', 'p_dan', 'p_eve'];
const at = (p: Pawn, arc: [number, number]) => { const s = G.spotFor(arc); p.x = s.x; p.y = s.y; };
const money = (g: G.Game) => g.lockers.reduce((t, l) => t + G.lockerTotal(l), 0) + Object.values(g.carry).reduce((t, m) => t + m.real + m.fake, 0);

// roles
ok(G.rolesFor(3).join() === 'thief,watchman,detective', '3 players: Thief, Watchman, Detective');
ok(G.rolesFor(4, 'trader')[3] === 'trader' && G.rolesFor(4, 'judge')[3] === 'judge', '4 players: the group picks the 4th role');
ok(new Set(G.rolesFor(6)).size === 6, '6 players: all six roles');
ok(G.rolesFor(7).filter((r) => r === 'thief').length === 2, '7 players: two Thieves');
ok(G.rolesFor(8).length === 8 && G.rolesFor(8).includes('plain'), '8 players: one guest');

let now = 1_000_000;
let g = G.startSession(G.newLobby(now), ids, now, rng);
const pawns = new Map(ids.map((id) => [id, newPawn(id, g.roles[id])]));
ok(g.phase === 'intro' && G.viewFor(g, ids[0], pawns.get(ids[0]), now).left !== null, 'a lit start first, with a timer everyone sees');
g = G.tick(g, pawns, now);
ok(g.phase === 'intro', 'waits for people to finish the tour');
for (const id of ids.slice(0, 4)) { const r0 = G.act(g, id, pawns.get(id)!, { k: 'ready' }, now); if (r0.ok) g = r0.g; }
ok(G.viewFor(g, ids[0], pawns.get(ids[0]), now).ready!.count === 4, 'counts who is ready');
g = G.tick(g, pawns, now);
ok(g.phase === 'intro', 'still one to go');
{ const r0 = G.act(g, ids[4], pawns.get(ids[4])!, { k: 'ready' }, now); if (r0.ok) g = r0.g; }
g = G.tick(g, pawns, now);
ok(g.phase === 'blackout' && g.blackout === 1, 'everyone ready: the first blackout');
ok(money(g) === 27000, 'everyone starts with ₹5,000, the Judge ₹7,000');
const thief = ids.find((id) => g.roles[id] === 'thief')!;
const smith = ids.find((id) => g.roles[id] === 'locksmith')!;
const owner = ids.find((id) => g.roles[id] === 'detective')!;
ok(g.lockers[g.lockerOf[thief]].bags[0].fake === 3000, 'the Thief\u2019s money is partly fake');
ok(G.viewFor(g, thief, pawns.get(thief), now).left !== null && G.viewFor(g, owner, pawns.get(owner), now).left === null, 'only the Thief sees the blackout timer');

// buying a bag
const op = pawns.get(owner)!;
at(op, G.SHOP_ARC);
let r = G.act(g, owner, op, { k: 'buy' }, now);
ok(r.ok, 'can buy at the shop');
if (r.ok) g = r.g;
const tp0 = pawns.get(thief)!; at(tp0, G.SHOP_ARC);
ok(!G.act(g, thief, tp0, { k: 'buy' }, now).ok, 'one buyer at a time');
now += G.BUY_MS; g = G.tick(g, pawns, now);
ok(g.lockers[g.lockerOf[owner]].bags.length === 2 && G.lockerTotal(g.lockers[g.lockerOf[owner]]) === 4800, 'the bag arrives and costs ₹200');

// owner moves money: all in bag 2, bag 1 empty
at(op, G.LOCKER_ARCS[g.lockerOf[owner]]);
r = G.act(g, owner, op, { k: 'move', from: 0, to: 1, amount: 4800 }, now);
ok(r.ok, 'owner can move money between bags');
if (r.ok) g = r.g;
ok(pawns.get(owner)!.frozen === false, '(not frozen until the tick)');
g = G.tick(g, pawns, now);
ok(pawns.get(owner)!.frozen, 'busy at the locker: can\u2019t walk');
now += 10 * G.MOVE_MS; g = G.tick(g, pawns, now);
const ob = g.lockers[g.lockerOf[owner]].bags;
ok(ob[0].real === 0 && ob[1].real === 4800, 'the money moved');

// thief robs the empty bag: locker spent for the night
const tp = pawns.get(thief)!;
at(tp, G.LOCKER_ARCS[g.lockerOf[owner]]);
ok(!G.act(g, owner, op, { k: 'rob', bag: 0 }, now).ok, 'non-Thieves can\u2019t rob');
r = G.act(g, thief, tp, { k: 'rob', bag: 0 }, now);
ok(r.ok, 'Thief starts opening a bag'); if (r.ok) g = r.g;
now += G.ROB_MS; g = G.tick(g, pawns, now);
ok((g.carry[thief].real + g.carry[thief].fake) === 0, 'empty bag: nothing taken');
ok(!G.act(g, thief, tp, { k: 'rob', bag: 1 }, now).ok, 'that locker is spent for the night');

// thief robs a full locker
const victim = ids.find((id) => g.roles[id] === 'watchman')!;
at(tp, G.LOCKER_ARCS[g.lockerOf[victim]]);
r = G.act(g, thief, tp, { k: 'rob', bag: 0 }, now); if (r.ok) g = r.g;
now += G.ROB_MS; g = G.tick(g, pawns, now);
ok(g.carry[thief].real === 5000, 'took the whole bag');
ok(tp.speed < SPEED, `carrying more than the hidden limit (${g.slowAt}) slows you down`);
ok(G.viewFor(g, owner, op, now).bags![1].real === 4800, 'owner sees their own exact bags');
// walking away cancels an action
r = G.act(g, thief, tp, { k: 'plant', bag: 0, real: true, amount: 500 }, now); if (r.ok) g = r.g;
tp.x = CX + 100; tp.y = CY + 200; g = G.tick(g, pawns, now + 100);
ok(!g.busy[thief], 'walking off stops the action');
// home and deposit
at(tp, G.LOCKER_ARCS[g.lockerOf[thief]]);
r = G.act(g, thief, tp, { k: 'deposit', bag: 0 }, now); if (r.ok) g = r.g;
now += G.DEPOSIT_MS; g = G.tick(g, pawns, now);
ok(G.lockerTotal(g.lockers[g.lockerOf[thief]]) === 10000 && tp.speed === SPEED, 'hid the money at home and walks normally again');
ok(money(g) === 26800, 'no money appears or vanishes (only the bag price left)');

// locksmith alarm
const sp = pawns.get(smith)!;
const target = g.lockerOf[victim];
at(sp, G.LOCKER_ARCS[target]);
r = G.act(g, smith, sp, { k: 'lock' }, now); if (r.ok) g = r.g;
now += G.LOCK_MS; g = G.tick(g, pawns, now);
ok(g.lockers[target].lockedBy === smith, 'Locksmith locks a locker');
ok(G.viewFor(g, thief, tp, now).here === null || !G.viewFor(g, thief, tp, now).here!.locked, 'the Thief can\u2019t see the lock');
g = { ...g, spent: {} };
at(tp, G.LOCKER_ARCS[target]);
r = G.act(g, thief, tp, { k: 'rob', bag: 0 }, now);
ok(r.ok && r.g.phase === 'lit', 'touching a locked locker brings the lights back at once');
if (r.ok) g = r.g;
ok(g.events.some((e) => e.to === smith && e.text.includes(thief)), 'only the Locksmith learns who it was');
ok(!g.events.some((e) => e.to === 'all' && e.text.includes(thief)), 'nobody else is told');
ok(g.totals !== null && g.totals[thief] === 10000, 'lights back: everyone\u2019s total is shown');
{ const v = G.viewFor(g, owner, pawns.get(owner), now);
  ok(v.deltas![thief] === 5000 && v.deltas![victim] < 0 && v.deltas![owner] === -G.BAG_PRICE, 'and how each changed since the start: the Thief +₹5,000, the victim down, a bag bought −₹200'); }
{ let h = G.tick(g, pawns, g.endsAt);
  ok(h.phase === 'blackout' && G.viewFor(h, owner, pawns.get(owner), h.endsAt - 1).deltas === null, 'the changes disappear with the lights');
  h = G.tick(h, pawns, h.endsAt);
  ok(h.phase === 'lit' && Object.values(G.viewFor(h, owner, pawns.get(owner), h.endsAt - 1).deltas!).every((d) => d === 0), 'next lights-on: measured from the last one (nothing happened)'); }

// session runs 3 blackouts then the final count (counterfeit doesn't count)
now = g.endsAt; g = G.tick(g, pawns, now);
ok(g.phase === 'blackout' && g.blackout === 2, 'second blackout');
now = g.endsAt; g = G.tick(g, pawns, now); now = g.endsAt; g = G.tick(g, pawns, now);
now = g.endsAt; g = G.tick(g, pawns, now); now = g.endsAt; g = G.tick(g, pawns, now);
ok(g.phase === 'court', 'after three blackouts: court');
while (g.phase === 'court') { now = g.endsAt; g = G.tick(g, pawns, now); }
ok(g.phase === 'over', 'then the final count');
{ const extra = g.court!.bonuses.filter((b) => b.to === thief).reduce((a, b) => a + b.amount, 0);
  ok(g.totals![thief] === 7000 + extra, 'final count uses real money only (₹2,000 real + ₹5,000 stolen, plus any bonus)'); }
now = g.endsAt; g = G.tick(g, pawns, now);
ok(g.phase === 'lobby', 'then back to the lobby');

// a whole session played by bots: no stuck actions, money conserved, the Thief steals something
{
    let robbed = 0, sessions = 0, stuck = 0;
    for (let s = 0; s < 6; s++) {
        let t = 5_000_000 + s * 1e7;
        const bids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
        let gg = G.startSession(G.newLobby(t), bids, t, rng);
        const startMoney = money(gg);
        const ps = new Map(bids.map((id) => [id, newPawn(id, gg.roles[id], true, rng)]));
        for (const [id, q] of ps) if (gg.roles[id] === 'judge') { q.x = CX; q.y = CY + 60; q.confined = true; }
        const brains = new Map(bids.map((id) => [id, newHeistBrain(ps.get(id)!)]));
        const busySince: Record<string, number> = {};
        while (gg.phase !== 'over') {
            for (const id of bids) gg = heistBot(gg, id, ps.get(id)!, brains.get(id)!, t, rng, ps);
            stepWorld([...ps.values()], t);
            gg = G.tick(gg, ps, t);
            for (const id of bids) {
                if (gg.busy[id]) { busySince[id] ??= t; if (t - busySince[id] > 15000) { stuck++; busySince[id] = t; } } else delete busySince[id];
            }
            t += 50;
        }
        sessions++;
        const thieves = bids.filter((id) => gg.roles[id] === 'thief');
        // the shop's takings go to the Trader, so money only leaves through nothing
        const floor = gg.drops.reduce((t, d) => t + d.amount, 0);
        if (money(gg) + floor !== startMoney + gg.dropped + gg.bonus - gg.confiscated) ok(false, `money adds up (${startMoney} + ${gg.dropped} found vs ${money(gg) + floor})`);
        if (thieves.some((id) => gg.totals![id] > 2000)) robbed++;
    }
    ok(stuck === 0, `bot sessions: no action hangs (${stuck})`);
    ok(robbed >= 3, `bot Thieves manage to steal in most sessions (${robbed}/${sessions})`);
}

console.log(`cot-live game: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
