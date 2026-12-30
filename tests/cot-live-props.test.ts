// tests/cot-live-props.test.ts — role props, insurance, lost and found,
// summons, group messages, and the Detective's powder rubbing off
import { newPawn, CX, CY, PAWN_R, type Pawn } from '../src/games/cot-live/sim/world';
import * as G from '../src/games/cot-live/sim/game';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
let seed = 11; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const must = (r: G.ActResult, m: string): G.Game => { ok(r.ok, m); if (!r.ok) console.log('   reason:', r.reason); return r.ok ? r.g : (null as never); };
const at = (p: Pawn, arc: [number, number]) => { const s = G.spotFor(arc); p.x = s.x; p.y = s.y; };
const ids = ['p_ann', 'p_bob', 'p_cat', 'p_dan', 'p_eve', 'p_fay'];
let now = 5_000_000;
let g = G.startSession(G.newLobby(now, 'judge'), ids, now, rng);
const pawns = new Map(ids.map((id) => [id, newPawn(id, g.roles[id])]));
const role = (r: string) => ids.find((id) => g.roles[id] === r)!;
const [thief, watch, det, judge, smith, trader] = ['thief', 'watchman', 'detective', 'judge', 'locksmith', 'trader'].map(role);
const P = (id: string) => pawns.get(id)!;
const park = () => { for (const id of ids) if (g.lockerOf[id] === G.CHAMBER) { P(id).x = CX; P(id).y = CY + 60; } else at(P(id), G.LOCKER_ARCS[g.lockerOf[id]]); };
park();
g = { ...g, ready: Object.fromEntries(ids.map((id) => [id, true as const])) };
g = G.tick(g, pawns, now, rng);
g = { ...g, drops: [] };     // keep the floor clear for these checks
const give = (id: string, item: G.ItemKind, n = 1) => { g = { ...g, items: { ...g.items, [id]: { ...g.items[id], [item]: n } } }; };
const total = (id: string) => G.lockerTotal(g.lockers[g.lockerOf[id]]);

// ── insurance from the Trader ──────────────────────────────────────
{
    ok(!G.viewFor(g, watch, P(watch), now).sells.includes('kit') && G.viewFor(g, det, P(det), now).sells.includes('kit'), 'each role sees only its own prop for sale');
    const tp = P(trader); tp.x = CX + 250; tp.y = CY;
    const vp = P(watch); vp.x = CX + 270; vp.y = CY;
    g = must(G.act(g, watch, vp, { k: 'trade', item: 'insurance' }, now, pawns), 'the Watchman buys insurance from the Trader');
    now += G.TRADE_MS; g = G.tick(g, pawns, now, rng);
    ok(g.insured[watch] === 1 && G.viewFor(g, watch, vp, now).insured, 'insured for this blackout');
    park();
    const wBefore = total(watch), tBefore = total(trader);
    at(P(thief), G.LOCKER_ARCS[g.lockerOf[watch]]);
    g = must(G.act(g, thief, P(thief), { k: 'rob', bag: 0 }, now), 'the Thief robs the insured locker');
    now += G.ROB_MS; g = G.tick(g, pawns, now, rng);
    const stolen = wBefore;   // one bag, all of it
    ok(total(watch) === stolen / 2 && total(trader) === tBefore - stolen / 2, 'the Trader pays back half, out of his own locker');
    ok(g.events.some((e) => e.to === trader && e.text.includes(watch) && e.text.includes('robbed')), 'the Trader learns whose locker was robbed');
    ok(g.events.some((e) => e.to === watch && e.text.includes('Insurance')), 'the owner is told');
}

// ── the fingerprint kit ────────────────────────────────────────────
{
    give(det, 'kit', 2);
    at(P(det), G.LOCKER_ARCS[g.lockerOf[watch]]);
    g = must(G.act(g, det, P(det), { k: 'use', item: 'kit' }, now), 'dust for prints at the robbed locker');
    ok(g.events.some((e) => e.to === det && e.text.includes('SOMEONE ELSE')), 'last opened by someone else');
    at(P(det), G.LOCKER_ARCS[g.lockerOf[smith]]);
    g = must(G.act(g, det, P(det), { k: 'use', item: 'kit' }, now), 'and at an untouched one');
    ok(g.events.some((e) => e.to === det && e.text.includes('nobody has opened it')), 'nobody has opened it');
    ok(!G.act(g, det, P(det), { k: 'use', item: 'kit' }, now).ok, 'one use per kit');
    park();
}

// ── spare lock and lockpick ────────────────────────────────────────
{
    give(smith, 'spare');
    g = must(G.act(g, smith, P(smith), { k: 'use', item: 'spare' }, now), 'fit the spare lock');
    const lockAt = (k: number) => { at(P(smith), G.LOCKER_ARCS[k]); g = must(G.act(g, smith, P(smith), { k: 'lock' }, now), `lock #${k + 1}`); now += G.LOCK_MS; g = G.tick(g, pawns, now, rng); now += 10; };
    const [k1, k2, k3] = [g.lockerOf[det], g.lockerOf[trader], g.lockerOf[smith]];
    lockAt(k1); lockAt(k2);
    ok(g.lockers[k1].lockedBy === smith && g.lockers[k2].lockedBy === smith, 'two lockers locked at once');
    lockAt(k3);
    ok(!g.lockers[k1].lockedBy && !!g.lockers[k2].lockedBy && !!g.lockers[k3].lockedBy, 'a third: the oldest lock comes off');
    park();
    give(thief, 'lockpick');
    at(P(thief), G.LOCKER_ARCS[k2]);
    g = must(G.act(g, thief, P(thief), { k: 'rob', bag: 0 }, now), 'the Thief opens a locked locker with the lockpick');
    ok(g.phase === 'blackout' && !g.lockers[k2].lockedBy && g.busy[thief]?.kind === 'rob', 'no alarm, the lock is off, the rob goes ahead');
    ok(g.events.some((e) => e.to === smith && e.text.includes('picked')) && (g.items[thief].lockpick ?? 0) === 0, 'the Locksmith learns it was picked; the pick is used up');
    now += G.ROB_MS; g = G.tick(g, pawns, now, rng);
    park();
}

// ── summons, by delivery ───────────────────────────────────────────
{
    ok(G.viewFor(g, judge, P(judge), now).sells.includes('summons'), 'the Judge can buy a summons');
    ok(!G.act(g, judge, P(judge), { k: 'buy', item: 'summons' }, now).ok, 'but he can\u2019t reach the shop');
    const tp = P(trader); tp.x = CX + 20; tp.y = CY + 60;   // the Trader walks in
    g = must(G.act(g, judge, P(judge), { k: 'trade', item: 'summons' }, now, pawns), 'the Trader delivers one to the chamber');
    now += G.TRADE_MS; g = G.tick(g, pawns, now, rng);
    ok(g.items[judge].summons === 1, 'the Judge has a summons');
    park();
    g = must(G.act(g, judge, P(judge), { k: 'use', item: 'summons', target: det }, now), 'summon the Detective');
    P(trader).x = CX + 20; P(trader).y = CY + 60;
    g = must(G.act(g, judge, P(judge), { k: 'trade', item: 'summons' }, now, pawns), 'and buy another');
    now += G.TRADE_MS; g = G.tick(g, pawns, now, rng);
    at(P(trader), G.LOCKER_ARCS[g.lockerOf[trader]]);
    g = must(G.act(g, judge, P(judge), { k: 'use', item: 'summons', target: thief }, now), 'summon the Thief too');
    ok(g.events.some((e) => e.to === det && e.text.includes('summons')), 'they are told');
    P(det).x = CX - 30; P(det).y = CY;                    // the Detective comes
    g = G.tick(g, pawns, now + 1000, rng);
    ok(g.summons.find((x) => x.to === det)!.came, 'answered');
    now += G.SUMMONS_MS + 1000; g = G.tick(g, pawns, now, rng);
    ok(g.summons.find((x) => x.to === thief)!.ignored, 'the Thief stayed away: ignored');
    park();
    const g3 = G.startSession(G.newLobby(now, 'judge'), ids.slice(0, 4), now, rng);
    const j3 = ids.slice(0, 4).find((id) => g3.roles[id] === 'judge')!;
    ok(g3.items[j3].summons === 1, 'no Trader: the Judge gets one summons on the house');
}

// ── group messages ─────────────────────────────────────────────────
{
    at(P(watch), [178, 182]);
    g = must(G.act(g, watch, P(watch), { k: 'call', to: { all: true }, text: 'Meera has been robbed!', money: 0 }, now), 'the Watchman posts to everyone');
    ok(!G.act({ ...g, busy: {} }, watch, P(watch), { k: 'call', to: { all: true }, text: 'x', money: 500 }, now).ok, 'no money to everyone');
    now += G.CALL_MS; g = G.tick(g, pawns, now, rng);
    const seen = G.viewFor(g, thief, P(thief), now).inbox.find((m) => m.all);
    ok(!!seen && seen.sign === 'watchman' && seen.text === 'Meera has been robbed!', 'everyone gets it, signed "the Watchman"');
    ok(ids.filter((id) => id !== watch).every((id) => G.viewFor(g, id, P(id), now).inbox.some((m) => m.all)), 'every phone shows it');
    at(P(thief), [178, 182]);
    g = must(G.act(g, thief, P(thief), { k: 'call', to: { all: true }, text: 'It was the Locksmith.', money: 0 }, now), 'the Thief posts too');
    now += G.CALL_MS; g = G.tick(g, pawns, now, rng);
    ok(G.viewFor(g, det, P(det), now).inbox.some((m) => m.all && m.sign === null && m.text.includes('Locksmith')), '…but unsigned: he can\u2019t pose as the Watchman');
    park();
}

// ── powder rubs off, and washes off ────────────────────────────────
{
    g = { ...g, dusted: { [thief]: 1 }, dustLeft: { ...g.dustLeft, [det]: 3 } };
    P(thief).x = CX + 250; P(thief).y = CY; P(trader).x = CX + 250 + PAWN_R * 2; P(trader).y = CY;
    g = G.tick(g, pawns, now, rng);
    ok(g.dusted[trader] === 2, 'a bump: the powder rubs off on them');
    ok(g.events.some((e) => e.to === det && e.text.includes(trader)), 'and the Detective is told who');
    P(smith).x = CX + 250 + PAWN_R * 4; P(smith).y = CY;
    g = G.tick(g, pawns, now, rng);
    ok(!g.dusted[smith], 'one step only: it doesn\u2019t spread from them again');
    P(trader).x += 40; now += 600; g = G.tick(g, pawns, now, rng);
    ok(G.printsFor(g, det, { ...P(trader) }, now).some((p) => p[3] === 2), 'their prints show in a second colour');
    now = g.endsAt; g = G.tick(g, pawns, now, rng);
    ok(g.phase === 'lit' && g.dusted[thief] === 1, 'still powdered while the lights are on (the Detective sees who)');
    now = g.endsAt; g = G.tick(g, pawns, now, rng);
    ok(g.phase === 'blackout' && Object.keys(g.dusted).length === 0, 'next blackout: the powder has washed off');
}

// ── lost and found ─────────────────────────────────────────────────
{
    const left = g.drops.reduce((a, d) => a + d.amount, 0);
    const tBefore = total(trader);
    park();
    now = g.endsAt; g = G.tick(g, pawns, now, rng);
    ok(left > 0 && total(trader) === tBefore + left && g.drops.length === 0, 'lights on: unclaimed envelopes go to the Trader');
    ok(g.events.some((e) => e.to === trader && e.text.includes('Lost and found')), 'he is told');
}

console.log(`cot-live props: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
