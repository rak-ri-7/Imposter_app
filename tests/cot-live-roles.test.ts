// tests/cot-live-roles.test.ts — stage 3 of the live Court of Thieves:
// Detective, Trader and items, the Judge's chamber, phones.
import { newPawn, stepWorld, movePawn, visibility, inChamber, CX, CY, CH_R, type Pawn } from '../src/games/cot-live/sim/world';
import * as G from '../src/games/cot-live/sim/game';
import { heistBot, newHeistBrain } from '../src/games/cot-live/sim/bots';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const at = (p: Pawn, arc: [number, number]) => { const s = G.spotFor(arc); p.x = s.x; p.y = s.y; };
const money = (g: G.Game) => g.lockers.reduce((t, l) => t + G.lockerTotal(l), 0) + Object.values(g.carry).reduce((t, m) => t + m.real + m.fake, 0);
const inp = (dx: number, dy: number) => ({ seq: 0, dx, dy, torch: false, aim: null });
const must = (r: G.ActResult, m: string): G.Game => { ok(r.ok, m); if (!r.ok) console.log('   reason:', r.reason); return r.ok ? r.g : (null as never); };

const ids = ['p_ann', 'p_bob', 'p_cat', 'p_dan', 'p_eve', 'p_fay'];
let now = 2_000_000;
let g = G.startSession(G.newLobby(now, 'judge'), ids, now, rng);
const role = (r: string) => ids.find((id) => g.roles[id] === r)!;
const [thief, watch, det, judge, smith, trader] = ['thief', 'watchman', 'detective', 'judge', 'locksmith', 'trader'].map(role);
const pawns = new Map(ids.map((id) => [id, newPawn(id, g.roles[id])]));
const P = (id: string) => pawns.get(id)!;
P(judge).x = CX; P(judge).y = CY + 60;
g = { ...g, ready: Object.fromEntries(ids.map((id) => [id, true as const])) };
g = G.tick(g, pawns, now);
ok(g.phase === 'blackout', '(past the tour)');
ok(new Set(Object.values(g.roles)).size === 6, '6 players: all six roles dealt');
ok(g.lockerOf[judge] === G.CHAMBER && G.lockerTotal(g.lockers[G.CHAMBER]) === 7000 && g.lockers[G.CHAMBER].bags[0].fake === 2000, 'the Judge keeps ₹7,000 (₹2,000 fake) in his strongbox');
ok(P(judge).confined, 'the Judge is confined');

// ── the chamber ────────────────────────────────────────────────────
{
    const j = { ...P(judge) };
    for (let i = 0; i < 100; i++) movePawn(j, inp(0, 1), 128, true);
    ok(inChamber(j.x, j.y), 'the Judge can\u2019t walk out, even through a doorway');
    // three visitors fill it; a fourth is held at the door
    const v = ['a', 'b', 'c', 'd'].map((id) => newPawn(id, 'plain'));
    v.slice(0, 3).forEach((q, i) => { q.x = CX - 30 + i * 30; q.y = CY - 20; });
    const d = v[3]; d.x = CX + CH_R + 30; d.y = CY; d.last = inp(-1, 0); d.lastInputAt = 1e15; d.bot = true;
    const jp = newPawn('j', 'judge'); jp.x = CX; jp.y = CY + 60; jp.confined = true;
    for (let i = 0; i < 40; i++) stepWorld([jp, ...v], now);
    ok(!inChamber(d.x, d.y), 'chamber full (3 visitors): the fourth waits outside');
    v[0].x = CX + 300; v[0].y = CY;
    for (let i = 0; i < 15; i++) stepWorld([jp, ...v], now);
    ok(inChamber(d.x, d.y), 'someone leaves: now they can come in');
    // what the Judge sees
    const out = newPawn('o', 'plain'); out.x = CX + 200; out.y = CY;
    ok(visibility(jp, v[1], false) === 2 && visibility(jp, out, true) === null, 'the Judge sees only his chamber, lights on or not');
    ok(visibility(jp, v[1], false, { chamberDark: true }) === null, 'chamber blackout: the Judge can\u2019t see visitors');
}

// ── the Trader is blind ────────────────────────────────────────────
{
    const t = newPawn('t', 'trader'); t.x = CX + 200; t.y = CY;
    const o = newPawn('o', 'plain'); o.x = CX + 220; o.y = CY;
    ok(visibility(t, o, false) === 0 && visibility(t, o, true) === 1, 'the Trader sees like anyone: only who is beside him in the dark');
    const w = newPawn('w', 'plain'); w.x = CX + 200; w.y = CY + 200;
    void w;
}

// ── Detective: powder, prints ──────────────────────────────────────
{
    at(P(det), G.LOCKER_ARCS[g.lockerOf[watch]]);
    at(P(thief), G.LOCKER_ARCS[g.lockerOf[watch]]);
    P(watch).x = CX; P(watch).y = CY + 300;
    ok(!G.act(g, thief, P(thief), { k: 'dust', at: 'person' }, now, pawns).ok, 'only the Detective carries powder');
    g = must(G.act(g, det, P(det), { k: 'dust', at: 'person' }, now, pawns), 'Detective powders the person beside them');
    ok(g.dusted[thief] && g.dustLeft[det] === G.DUST_PER_BLACKOUT - 1, 'powdered, and one less powder');
    // the thief walks: prints appear, for the Detective only
    for (let i = 0; i < 30; i++) { movePawn(P(thief), inp(-1, 0)); now += 50; g = G.tick(g, pawns, now); }
    const pr = G.printsFor(g, det, P(det), now);
    ok(pr.length >= 3, `glowing prints behind them (${pr.length})`);
    ok(G.printsFor(g, watch, P(watch), now).length === 0, 'nobody else sees the prints');
    // soft shoes stop them
    g = { ...g, items: { ...g.items, [thief]: { shoes: 1 } } };
    g = must(G.act(g, thief, P(thief), { k: 'use', item: 'shoes' }, now), 'put on soft shoes');
    const before = g.prints.length;
    for (let i = 0; i < 30; i++) { movePawn(P(thief), inp(1, 0)); now += 50; g = G.tick(g, pawns, now); }
    ok(g.prints.length === before, 'soft shoes: no more prints');
    // powder a locker: whoever opens it is powdered, the Detective is told
    at(P(det), G.LOCKER_ARCS[g.lockerOf[smith]]);
    g = must(G.act(g, det, P(det), { k: 'dust', at: 'locker' }, now, pawns), 'powder a locker');
    ok(G.viewFor(g, det, P(det), now, pawns).here!.dusted, 'the Detective sees which locker is powdered');
    const sp = P(smith); at(sp, G.LOCKER_ARCS[g.lockerOf[smith]]);
    g = { ...g, lockers: g.lockers.map((l, i) => (i === g.lockerOf[smith] ? { ...l, bags: [...l.bags, { real: 0, fake: 0 }] } : l)) };
    // the owner moving their own money picks it up too (it looks the same as stealing)
    g = must(G.act(g, smith, sp, { k: 'move', from: 0, to: 1, amount: 500 }, now), 'owner opens their own powdered locker');
    now += G.MOVE_MS; g = G.tick(g, pawns, now);
    ok(!g.dusted[smith], '(moving within your own locker doesn\u2019t count as opening it for the powder)');
}

// ── shop items, the Trader's takings ───────────────────────────────
{
    const buyer = watch;
    at(P(buyer), G.SHOP_ARC);
    const tBefore = G.lockerTotal(g.lockers[g.lockerOf[trader]]);
    ok(!G.act(g, buyer, P(buyer), { k: 'buy', item: 'kit' }, now).ok, 'role props: only that role can buy them');
    ok(!G.act(g, buyer, P(buyer), { k: 'buy', item: 'insurance' }, now).ok, 'insurance only from the Trader in person');
    g = must(G.act(g, buyer, P(buyer), { k: 'buy', item: 'whistle' }, now), 'the Watchman buys a whistle at the shop');
    now += G.BUY_MS; g = G.tick(g, pawns, now);
    ok(g.items[buyer].whistle === 1, 'the whistle is his');
    ok(G.lockerTotal(g.lockers[g.lockerOf[trader]]) === tBefore + G.ITEMS.whistle.price, 'the shop\u2019s money goes to the Trader');
    ok(g.events.some((e) => e.to === trader && e.text.includes(buyer) && e.text.includes('whistle')), 'the Trader learns who bought what (a big clue)');
    // from the Trader in person
    const tp = P(trader); tp.x = CX + 250; tp.y = CY - 50;
    const bp = P(det); bp.x = CX + 270; bp.y = CY - 50;
    ok(G.viewFor(g, det, bp, now, pawns).trader, 'bumping into the Trader shows his goods');
    g = must(G.act(g, det, bp, { k: 'trade', item: 'doorbell' }, now, pawns), 'buy a doorbell from the Trader');
    tp.x = CX - 250; g = G.tick(g, pawns, now + 100);
    ok(!g.busy[det], 'the Trader walks off: no sale');
    tp.x = CX + 250;
    g = must(G.act(g, det, bp, { k: 'trade', item: 'doorbell' }, now, pawns), 'try again');
    now += G.TRADE_MS; g = G.tick(g, pawns, now);
    ok(g.items[det].doorbell === 1, 'bought it');
    // doorbell rings for the owner when the Thief opens the locker
    at(bp, G.LOCKER_ARCS[g.lockerOf[det]]);
    g = must(G.act(g, det, bp, { k: 'use', item: 'doorbell' }, now), 'fit the doorbell');
    at(P(thief), G.LOCKER_ARCS[g.lockerOf[det]]);
    g = must(G.act(g, thief, P(thief), { k: 'rob', bag: 0 }, now), 'the Thief opens it');
    now += G.ROB_MS; g = G.tick(g, pawns, now);
    ok(g.events.some((e) => e.to === det && e.text.includes('Ding')), 'the doorbell rings for the owner');
    ok(G.viewFor(g, det, bp, now, pawns).pings.length === 1, 'and the ring shows where');
    ok(!g.events.some((e) => e.to === det && e.text.includes(thief)), '(without saying who)');
    // the whistle, the chamber blackout (Thief only)
    g = must(G.act(g, buyer, P(buyer), { k: 'use', item: 'whistle' }, now), 'blow the whistle');
    ok(g.events.some((e) => e.to === 'all' && e.text.includes('whistle')) && G.viewFor(g, thief, P(thief), now).pings.length >= 1, 'everyone is told, and hears where');
    ok(g.items[buyer].whistle === 1 && !G.act(g, buyer, P(buyer), { k: 'use', item: 'whistle' }, now + 1000).ok, 'kept, but 30 seconds between blows');
    g = { ...g, items: { ...g.items, [buyer]: { ...g.items[buyer], dim: 1 }, [thief]: { ...g.items[thief], dim: 1 } } };
    ok(!G.act(g, buyer, P(buyer), { k: 'use', item: 'dim' }, now).ok, 'only the Thief can black out the chamber');
    g = must(G.act(g, thief, P(thief), { k: 'use', item: 'dim' }, now), 'black out the chamber');
    ok(G.viewFor(g, judge, P(judge), now).chamberDark && !G.viewFor(g, judge, P(judge), now + G.DIM_MS + 1).chamberDark, 'the chamber is dark for 20 seconds');
    // the Watchman's spare battery
    P(watch).battery = 0.1;
    ok(g.items[watch].battery === 1, 'the Watchman starts with a spare battery');
    ok(!G.act(g, det, P(det), { k: 'use', item: 'battery' }, now).ok, 'only the Watchman can use it');
    g = must(G.act(g, watch, P(watch), { k: 'use', item: 'battery' }, now), 'change the battery');
    now += G.SWAP_MS; g = G.tick(g, pawns, now);
    ok(P(watch).battery === 1 && g.items[watch].battery === 0, 'full torch again, spare used up');
    ok(G.viewFor(g, thief, P(thief), now).sells.includes('dim') && !G.viewFor(g, det, P(det), now).sells.includes('dim'), 'with a Judge, the Thief can buy a chamber blackout');
}

// ── phones ─────────────────────────────────────────────────────────
{
    const a = trader, b = smith;
    P(a).x = CX + 200; P(a).y = CY;
    ok(!G.act(g, a, P(a), { k: 'call', to: { id: b }, text: 'hi', money: 0 }, now).ok, 'you can only send from a phone');
    at(P(a), [178, 182]);
    ok(G.viewFor(g, a, P(a), now).phone === 'booth0', 'standing at the red booth');
    const aMoney = G.lockerTotal(g.lockers[g.lockerOf[a]]);
    g = must(G.act(g, a, P(a), { k: 'call', to: { role: 'judge' }, text: 'I\u2019ll pay you to rule my way.', money: 1000 }, now), 'phone the Judge (by role) with money');
    ok(G.viewFor(g, b, P(b), now).booths.find((x) => x.i === 0)!.busy, 'a booth in use glows for everyone');
    at(P(b), [268, 272]);
    ok(!G.act(g, b, P(b), { k: 'call', to: { id: a }, text: 'x', money: 0 }, now).ok === false, 'the second booth works with 5+ players');
    now += G.CALL_MS; g = G.tick(g, pawns, now);
    const inbox = G.viewFor(g, judge, P(judge), now).inbox;
    ok(inbox.length === 1 && inbox[0].money === 1000 && inbox[0].via === 'booth', 'the Judge gets the message and the money');
    ok(!JSON.stringify(inbox).includes(a), 'the message doesn\u2019t say who sent it');
    ok(G.lockerTotal(g.lockers[g.lockerOf[a]]) === aMoney - 1000 && G.lockerTotal(g.lockers[G.CHAMBER]) === 8000, 'the money moved locker to strongbox');
    // the Judge replies from the chamber phone; it reaches the sender
    g = must(G.act(g, judge, P(judge), { k: 'call', to: { reply: inbox[0].id }, text: 'Deal.', money: 0 }, now), 'the Judge replies from his chamber phone');
    now += G.CALL_MS; g = G.tick(g, pawns, now);
    const back = G.viewFor(g, a, P(a), now).inbox;
    ok(back.some((m) => m.text === 'Deal.' && m.via === 'chamber'), 'the reply reaches the sender, marked as from the chamber');
    ok(!G.act(g, a, P(a), { k: 'call', to: { reply: inbox[0].id }, text: 'x', money: 0 }, now).ok, 'you can\u2019t reply to someone else\u2019s message');
    // four players: one booth
    const g4 = G.startSession(G.newLobby(now, 'trader'), ids.slice(0, 4), now, rng);
    const q = newPawn('q', 'plain'); at(q, [268, 272]);
    ok(G.phoneAt(q, 4) === null && G.phoneAt(q, 5) === 'booth1', 'with four players only one booth works');
    ok(!G.viewFor(g4, ids.slice(0, 4).find((id) => g4.roles[id] === 'thief')!, q, now).sells.includes('dim'), 'no Judge: no chamber blackout for sale');
}

// ── powder resets each blackout; prints show the Detective who it was when lit ──
{
    now = g.endsAt; g = G.tick(g, pawns, now);
    now = g.endsAt; g = G.tick(g, pawns, now);
    ok(g.phase === 'blackout' && g.dustLeft[det] === G.DUST_PER_BLACKOUT, 'fresh powder each blackout');
    ok(g.candles.length === 0, 'candles burn out when the lights come on');
}

// ── whole sessions by bots, each 4th-role pick, up to 8 players ────
{
    let stuck = 0, msgs = 0, prints = 0, sessions = 0;
    for (const pick of ['judge', 'locksmith', 'trader'] as G.Pick[]) for (const n of [3, 4, 6, 8]) {
        let t = 9_000_000 + sessions * 1e7;
        const bids = Array.from({ length: n }, (_, i) => `b${i}`);
        let gg = G.startSession(G.newLobby(t, pick), bids, t, rng);
        const start = money(gg);
        const ps = new Map(bids.map((id) => [id, newPawn(id, gg.roles[id], true, rng)]));
        for (const [id, q] of ps) if (gg.roles[id] === 'judge') { q.x = CX; q.y = CY + 60; q.confined = true; }
        const brains = new Map(bids.map((id) => [id, newHeistBrain(ps.get(id)!)]));
        const busySince: Record<string, number> = {};
        let judgeOut = false;
        while (gg.phase !== 'over') {
            for (const id of bids) gg = heistBot(gg, id, ps.get(id)!, brains.get(id)!, t, rng, ps);
            stepWorld([...ps.values()], t);
            gg = G.tick(gg, ps, t);
            for (const id of bids) {
                if (gg.busy[id]) { busySince[id] ??= t; if (t - busySince[id] > 15000) { stuck++; busySince[id] = t; } } else delete busySince[id];
                if (gg.roles[id] === 'judge' && !inChamber(ps.get(id)!.x, ps.get(id)!.y)) judgeOut = true;
            }
            prints = Math.max(prints, gg.prints.length);
            t += 50;
        }
        sessions++;
        msgs += gg.msgs.length;
        const hasTrader = Object.values(gg.roles).includes('trader');
        const end = money(gg) + gg.drops.reduce((t, d) => t + d.amount, 0) - gg.dropped - gg.bonus + gg.confiscated;
        if (hasTrader ? end !== start : end > start) ok(false, `money adds up (${pick}, ${n} players: ${start} → ${end})`);
        if (judgeOut) ok(false, `the Judge never leaves the chamber (${pick}, ${n})`);
    }
    ok(stuck === 0, `bot sessions: no action hangs (${stuck})`);
    ok(msgs > 5, `bots phone each other (${msgs} messages)`);
    ok(prints > 0, 'bot Detectives powder someone and prints appear');
}

console.log(`cot-live roles: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
