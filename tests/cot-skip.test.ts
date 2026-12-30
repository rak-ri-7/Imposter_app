// Host skip in Court of Thieves: each phase moves on exactly as its timer would.
import * as E from '../src/games/court-of-thieves/logic/engine';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
const ids = ['a', 'b', 'c', 'd', 'e'];
let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const t0 = 1_000_000;
const g = E.newGame(ids, 3, E.DEFAULT_DEAL_MS, t0, rng);
ok(g.phase === 'roles', 'starts on roles');
ok(E.canHostSkip(g), 'roles skippable');

// roles → outage, with the blackout brought forward by the time saved
const now = t0 + 2000;
const saved = g.phaseEndsAt! - now;
const o = E.hostSkip(g, now)!;
ok(o.phase === 'outage', 'roles → outage');
ok(o.outageAt === g.outageAt! - saved && o.outageAt === now + E.OUTAGE_LEAD_MS, 'lights go out 3 s after the skip');
ok(o.lightsAt! - o.outageAt! === g.lightsAt! - g.outageAt!, 'blackout keeps its length');
ok((o.flashes ?? []).every((f, i) => f === g.flashes![i] - saved), 'flashes move with it');
ok(o.seq === g.seq + 1, 'seq bumps');
ok(!E.canHostSkip(o) && E.hostSkip(o, now) === null, 'blackout not skippable');

// lights → deals
const lit: any = { ...o, phase: 'lights', phaseEndsAt: now + 9000 };
const d = E.hostSkip(lit, now)!;
ok(d.phase === 'deals' && d.phaseEndsAt === now + lit.dealMs, 'lights → deals');

// deals → arrest
const a = E.hostSkip(d, now)!;
ok(a.phase === 'arrest', 'deals → arrest');

// arrest with no Police pick → no arrest, round ends
const r0 = E.hostSkip(a, now)!;
ok(r0.phase === 'roundEnd', 'arrest skipped with no Police pick: no arrest');

// arrest with a Police pick → trial
const police = E.policeOf(a)!;
const suspect = a.seats.find((x) => x !== police)!;
const t = E.hostSkip({ ...a, picks: { [police]: suspect } }, now)!;
ok(t.phase === 'trial' && t.trial?.accused === suspect, 'arrest skipped after Police picked: trial');

// trial: skip each speaker, then the verdict (not skippable)
let s: any = t;
const n = t.trial!.speakers.length;
for (let i = 0; i < n; i++) { ok(s.phase === 'trial' && s.trial.turn === i, `speaker ${i} on the floor`); s = E.hostSkip(s, now); }
ok(s.phase === 'verdict', 'last speaker skipped → verdict');
ok(!E.canHostSkip(s) && E.hostSkip(s, now) === null, 'verdict not skippable');
ok(!E.canHostSkip(r0) , 'round summary uses its own button');

console.log(`cot-skip: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
