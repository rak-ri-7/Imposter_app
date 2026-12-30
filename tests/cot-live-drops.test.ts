// tests/cot-live-drops.test.ts — cash on the floor, and the Thief's tools against a patrol
import { newPawn, movePawn, CX, CY, NIGHT_R, type Pawn } from '../src/games/cot-live/sim/world';
import * as G from '../src/games/cot-live/sim/game';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
let seed = 3; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const must = (r: G.ActResult, m: string): G.Game => { ok(r.ok, m); if (!r.ok) console.log('   reason:', r.reason); return r.ok ? r.g : (null as never); };
const at = (p: Pawn, arc: [number, number]) => { const s = G.spotFor(arc); p.x = s.x; p.y = s.y; };
const ids = ['p_ann', 'p_bob', 'p_cat', 'p_dan', 'p_eve'];
let now = 4_000_000;
let g = G.startSession(G.newLobby(now, 'locksmith'), ids, now, rng);
const pawns = new Map(ids.map((id) => [id, newPawn(id, g.roles[id])]));
const role = (r: string) => ids.find((id) => g.roles[id] === r)!;
const [thief, watch, det] = ['thief', 'watchman', 'detective'].map(role);
const P = (id: string) => pawns.get(id)!;
// park everyone at their lockers, out of the way of the envelopes
for (const id of ids) if (g.lockerOf[id] === G.CHAMBER) { P(id).x = CX; P(id).y = CY + 60; } else at(P(id), G.LOCKER_ARCS[g.lockerOf[id]]);
g = { ...g, ready: Object.fromEntries(ids.map((id) => [id, true as const])) };
g = G.tick(g, pawns, now, rng);
ok(g.phase === 'blackout' && g.drops.length === 8, 'the long first blackout puts the most envelopes on the floor (1.5 per player)');
ok(g.endsAt - now === 120_000 && G.blackoutMs(2) === 90_000 && G.blackoutMs(3) === 75_000, 'blackouts shrink: 2:00, 1:30, 1:15');
ok(g.drops.every((d) => { const r = Math.hypot(d.x - CX, d.y - CY); return r > 140 && r < 360; }), 'they lie in the hall, not in the chamber or against the wall');
ok(g.drops.every((d) => d.amount >= G.DROP_MIN && d.amount <= G.DROP_MAX), 'each holds ₹300–800');
const d = g.drops[0];
// who can see it
P(det).x = d.x + 25; P(det).y = d.y;
P(thief).x = d.x + NIGHT_R - 10; P(thief).y = d.y;
P(watch).x = d.x + 60; P(watch).y = d.y;
ok(G.dropsFor(g, det, P(det)).length >= 1, 'you see an envelope right at your feet');
ok(!G.dropsFor(g, watch, P(watch)).some(([x, y]) => x === d.x && y === d.y), 'not from two tiles away');
ok(!G.dropsFor(g, thief, P(thief)).some(([x, y]) => x === d.x && y === d.y), 'the Thief sees them no farther than anyone');
g = { ...g, lantern: { ...g.lantern, [thief]: g.blackout } };
ok(G.dropsFor(g, thief, P(thief)).some(([x, y]) => x === d.x && y === d.y), 'with a lantern, anyone spots them from farther');
// picking it up
P(thief).x = CX - 300; P(thief).y = CY + 200;
P(det).x = d.x + 6;
g = G.tick(g, pawns, now, rng);
ok(g.carry[det].real === d.amount && !g.drops.some((q) => q.id === d.id), 'walking onto it picks it up');
ok(g.events.some((e) => e.to === det && e.text.includes('found')), 'and tells you');
// banking it: same animation as anyone at a locker
at(P(det), G.LOCKER_ARCS[g.lockerOf[det]]);
g = must(G.act(g, det, P(det), { k: 'deposit', bag: 0 }, now), 'anyone can bank what they carry');
now += G.DEPOSIT_MS; g = G.tick(g, pawns, now, rng);
ok(g.carry[det].real === 0 && G.lockerTotal(g.lockers[g.lockerOf[det]]) === 5000 + d.amount, 'it\u2019s in the locker');

// the quiet rob
at(P(thief), G.LOCKER_ARCS[g.lockerOf[watch]]);
g = must(G.act(g, thief, P(thief), { k: 'rob', bag: 0, quiet: true }, now), 'a quiet rob');
ok(g.busy[thief].quiet === true && g.busy[thief].until - now === G.ROB_QUIET_MS, 'takes longer, marked quiet (no busy hands for others)');
now += G.ROB_QUIET_MS; g = G.tick(g, pawns, now, rng);
ok(g.carry[thief].real === 5000, 'still gets the bag');

// the rattle
ok(!G.act(g, watch, P(watch), { k: 'rattle', locker: 0 }, now).ok, 'only the Thief has a rattle');
ok(G.viewFor(g, thief, P(thief), now).rattles === G.RATTLES, `the Thief has ${G.RATTLES} rattles this blackout`);
g = { ...g, lockers: g.lockers.map((l, i) => (i === g.lockerOf[watch] ? { ...l, bell: true } : l)) };
g = must(G.act(g, thief, P(thief), { k: 'rattle', locker: g.lockerOf[watch] }, now), 'rattle a locker from anywhere');
ok(g.pings.length === 1 && g.events.some((e) => e.to === watch && e.text.includes('Ding')), 'a ring is heard there, and its doorbell owner thinks it was opened');
g = must(G.act(g, thief, P(thief), { k: 'rattle', locker: g.lockerOf[det] }, now), 'second rattle');
ok(!G.act(g, thief, P(thief), { k: 'rattle', locker: g.lockerOf[det] }, now).ok, 'then no more this blackout');
const far = newPawn('far', 'plain'); far.x = g.pings[0].x + 380; far.y = g.pings[0].y;
ok(G.viewFor(g, watch, far as Pawn, now).pings.length >= 1, 'a ring carries across the hall');

// sabotage
P(watch).battery = 0.8;
ok(!G.act(g, thief, P(thief), { k: 'sabotage' }, now).ok, 'you have to be at the inverter');
P(thief).x = G.INVERTER.x; P(thief).y = G.INVERTER.y;
ok(G.viewFor(g, thief, P(thief), now).inverter, 'standing at the inverter, in the chamber');
g = must(G.act(g, thief, P(thief), { k: 'sabotage' }, now), 'tamper with it');
now += G.SABOTAGE_MS; g = G.tick(g, pawns, now, rng);
ok(Math.abs(P(watch).battery - 0.4) < 1e-9, 'the Watchman\u2019s battery is halved');
ok(g.events.some((e) => e.to === watch && e.text.includes('inverter')), 'and he knows someone was at the inverter');
ok(!G.act(g, thief, P(thief), { k: 'sabotage' }, now).ok, 'once a blackout');

// next blackout: new envelopes, rattles back, inverter mended
now = g.endsAt; g = G.tick(g, pawns, now, rng);
now = g.endsAt; g = G.tick(g, pawns, now, rng);
ok(g.phase === 'blackout' && g.blackout === 2 && g.rattles[thief] === G.RATTLES && !g.sabotaged, 'next blackout: rattles back, inverter mended');
ok(g.dropped > 0 && g.drops.length >= 5, 'more envelopes');
void movePawn;
console.log(`cot-live drops: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
