// tests/cot-live-court.test.ts — stage 4 of the live Court of Thieves: the court
import { newPawn, CX, CY } from '../src/games/cot-live/sim/world';
import * as G from '../src/games/cot-live/sim/game';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
let seed = 5; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const money = (g: G.Game) => g.lockers.reduce((t, l) => t + G.lockerTotal(l), 0) + Object.values(g.carry).reduce((t, m) => t + m.real + m.fake, 0)
    + Object.values(g.stakes ?? {}).reduce((t, m) => t + m.real + m.fake, 0);
const real = (g: G.Game, id: string) => g.lockers[g.lockerOf[id]].bags.reduce((a, m) => a + m.real, 0);
const ids = ['p_ann', 'p_bob', 'p_cat', 'p_dan', 'p_eve', 'p_fay'];

function toCourt(pick: G.Pick, n = 6) {
    let now = 3_000_000;
    let g = G.startSession(G.newLobby(now, pick), ids.slice(0, n), now, rng);
    const pawns = new Map(ids.slice(0, n).map((id) => [id, newPawn(id, g.roles[id])]));
    for (const [id, p] of pawns) if (g.roles[id] === 'judge') { p.x = CX; p.y = CY + 60; }
    g = { ...g, phase: 'lit', blackout: G.BLACKOUTS, endsAt: now };
    g = G.tick(g, pawns, now);
    return { g, now, pawns };
}
const must = (r: G.ActResult, m: string): G.Game => { ok(r.ok, m); if (!r.ok) console.log('   reason:', r.reason); return r.ok ? r.g : (null as never); };
const A = (g: G.Game, who: string, a: G.Act, now: number) => G.act(g, who, null as never, a, now);

// ── a full court with a corrupt Judge ──────────────────────────────
{
    let { g, now, pawns } = toCourt('judge');
    const role = (r: string) => ids.find((id) => g.roles[id] === r)!;
    const [thief, watch, det, judge, smith, trader] = ['thief', 'watchman', 'detective', 'judge', 'locksmith', 'trader'].map(role);
    const start = money(g);
    ok(g.phase === 'court' && g.court!.step === 'accuse' && g.court!.ruler === judge, 'after the last blackout: court, the Judge rules');
    ok(G.viewFor(g, watch, pawns.get(watch), now).left !== null, 'everyone sees the court timer');
    ok(!A(g, judge, { k: 'accuse', who: thief }, now).ok, 'the Judge can\u2019t accuse');
    ok(!A(g, watch, { k: 'accuse', who: watch }, now).ok && !A(g, watch, { k: 'accuse', who: judge }, now).ok, 'you can\u2019t accuse yourself or the Judge');
    g = must(A(g, det, { k: 'accuse', who: thief }, now), 'Detective accuses the Thief');
    g = must(A(g, watch, { k: 'accuse', who: thief }, now), 'Watchman accuses the Thief');
    g = must(A(g, thief, { k: 'accuse', who: smith }, now), 'the Thief accuses the Locksmith');
    g = must(A(g, smith, { k: 'accuse', who: null }, now), 'the Locksmith accuses nobody');
    g = G.tick(g, pawns, now);
    ok(g.court!.step === 'accuse', 'waits for everyone to decide');
    g = must(A(g, trader, { k: 'accuse', who: null }, now), 'last one decides');
    g = G.tick(g, pawns, now);
    ok(g.court!.step === 'verdict' && g.court!.cases.length === 2, 'everyone decided: on to the verdicts, two cases');
    const tc = G.viewFor(g, watch, pawns.get(watch), now).court!.cases.find((c) => c.who === thief)!;
    ok(tc.accusers === 2 && tc.byMe, 'you see how many accused them, and whether you did');
    ok(!A(g, watch, { k: 'rule', who: thief, guilty: true }, now).ok, 'only the Judge rules');
    g = must(A(g, judge, { k: 'rule', who: thief, guilty: true }, now), 'Thief: guilty');
    g = must(A(g, judge, { k: 'rule', who: smith, guilty: true }, now), 'Locksmith: guilty (a bought verdict)');
    ok(g.events.some((e) => e.to === 'all' && e.text.includes('GUILTY')), 'verdicts are announced');
    g = G.tick(g, pawns, now);
    ok(g.court!.step === 'appeal', 'all ruled: appeals');
    ok(!A(g, watch, { k: 'appeal', who: smith }, now).ok, 'only someone the verdict went against can appeal');
    const smithBefore = G.lockerTotal(g.lockers[g.lockerOf[smith]]);
    g = must(A(g, smith, { k: 'appeal', who: smith }, now), 'the Locksmith appeals');
    ok(G.lockerTotal(g.lockers[g.lockerOf[smith]]) === smithBefore - G.APPEAL_STAKE, 'staking ₹1,000');
    ok(money(g) === start, '(the stake is held, not lost)');
    g = G.tick(g, pawns, now);
    ok(g.court!.step === 'appeal', 'appeals stay open for their time');
    now = g.endsAt; g = G.tick(g, pawns, now);
    ok(g.court!.step === 'vote', 'then the vote');
    ok(!A(g, judge, { k: 'vote', who: smith, rigged: false }, now).ok && !A(g, smith, { k: 'vote', who: smith, rigged: true }, now).ok, 'the Judge and the appellant don\u2019t vote');
    for (const v of [watch, det, trader]) g = must(A(g, v, { k: 'vote', who: smith, rigged: true }, now), 'vote rigged');
    g = must(A(g, thief, { k: 'vote', who: smith, rigged: false }, now), 'the Thief votes fair');
    const judgeReal = real(g, judge), thiefReal = real(g, thief), watchReal = real(g, watch);
    g = G.tick(g, pawns, now);
    ok(g.phase === 'court' && g.court!.step === 'guess', 'everyone voted: who was who?');
    const cases = g.court!.cases;
    ok(cases.find((c) => c.who === smith)!.final === false && cases.find((c) => c.who === smith)!.rigged === true, 'rigged: the Locksmith\u2019s verdict is reversed');
    ok(real(g, judge) === judgeReal - G.JUDGE_FINE, 'the corrupt Judge pays the fine');
    ok(G.lockerTotal(g.lockers[g.lockerOf[smith]]) === smithBefore + G.JUDGE_FINE, 'the Locksmith gets the stake back plus the fine');
    const half = Math.floor((thiefReal * G.GUILTY_SHARE) / 100) * 100;
    const each = Math.min(G.ACCUSER_CAP, Math.floor(half / 2 / 100) * 100);
    ok(real(g, thief) === thiefReal - half && real(g, watch) === watchReal + each, `the guilty Thief loses half (${half}), shared by the two accusers`);
    ok(money(g) === start - g.confiscated, 'nothing appears or vanishes except what is confiscated');
    // who was who: the Watchman guesses two right and one wrong; nobody guesses the Trader
    ok(!A(g, watch, { k: 'guess', who: watch, role: 'watchman' }, now).ok, 'you can\u2019t guess yourself');
    g = must(A(g, watch, { k: 'guess', who: thief, role: 'thief' }, now), 'guess the Thief');
    g = must(A(g, watch, { k: 'guess', who: judge, role: 'judge' }, now), 'guess the Judge');
    g = must(A(g, watch, { k: 'guess', who: smith, role: 'trader' }, now), 'a wrong guess');
    g = must(A(g, det, { k: 'guess', who: watch, role: 'watchman' }, now), 'the Detective spots the Watchman');
    for (const id of ids) g = must(A(g, id, { k: 'guess', who: null }, now), 'done guessing');
    const before = Object.fromEntries(ids.map((id) => [id, real(g, id)]));
    g = G.tick(g, pawns, now);
    ok(g.phase === 'over', 'everyone done: the final count');
    const b = (id: string) => real(g, id) - before[id];
    ok(b(trader) === G.HIDDEN_PAY && b(smith) === G.HIDDEN_PAY, 'nobody guessed them: ₹1,000 each');
    ok(b(thief) === 0, 'the Thief was guessed: no hiding bonus');
    ok(b(watch) === 2 * G.GUESS_PAY + G.BOUNTY_CATCH, 'the Watchman: two right guesses, plus the bounty for a guilty Thief (and he was spotted)');
    ok(b(det) === G.GUESS_PAY + G.BOUNTY_CATCH + G.BOUNTY_RIGHT + G.HIDDEN_PAY, 'the Detective: one right guess, the bounty, his own accusation was right, and nobody guessed him');
    ok(money(g) === start + g.bonus - g.confiscated, 'bonuses are the only new money, confiscations the only money gone');
    const v = G.viewFor(g, watch, pawns.get(watch), now);
    ok(!!v.court!.fines && v.court!.fines.some((f) => f.why === 'guilty') && !!v.roles && !!v.court!.bonuses?.length, 'the final count shows every fine, bonus and role');
}

// ── an appeal that fails; nobody rules in time; no Judge ──────────
{
    let { g, now, pawns } = toCourt('judge');
    const role = (r: string) => ids.find((id) => g.roles[id] === r)!;
    const [thief, watch, det, judge] = ['thief', 'watchman', 'detective', 'judge'].map(role);
    for (const id of ids) if (id !== judge) g = must(A(g, id, { k: 'accuse', who: id === watch ? det : watch }, now), 'accuse');
    g = G.tick(g, pawns, now);
    g = must(A(g, judge, { k: 'rule', who: watch, guilty: false }, now), 'one ruling');
    now = g.endsAt; g = G.tick(g, pawns, now);
    ok(g.court!.cases.every((c) => c.guilty !== null) && g.court!.cases.find((c) => c.who === det)!.guilty === false, 'no ruling in time: not guilty');
    const accuser = ids.find((id) => id !== judge && id !== watch)!;
    const judgeBefore = G.lockerTotal(g.lockers[g.lockerOf[judge]]);
    g = must(A(g, accuser, { k: 'appeal', who: watch }, now), 'an accuser appeals an acquittal');
    now = g.endsAt; g = G.tick(g, pawns, now);
    for (const id of ids) if (id !== judge && id !== accuser) { const r = A(g, id, { k: 'vote', who: watch, rigged: false }, now); if (r.ok) g = r.g; }
    g = G.tick(g, pawns, now);
    ok(g.court!.step === 'guess' && G.lockerTotal(g.lockers[g.lockerOf[judge]]) === judgeBefore + G.APPEAL_STAKE, 'a failed appeal: the stake goes to the Judge');
    void thief;
}
{
    let { g, now, pawns } = toCourt('locksmith', 4);
    const det = ids.slice(0, 4).find((id) => g.roles[id] === 'detective')!;
    ok(g.court!.ruler === det, 'no Judge: the Detective rules');
    for (const id of ids.slice(0, 4)) if (id !== det) g = must(A(g, id, { k: 'accuse', who: null }, now), 'pass');
    g = G.tick(g, pawns, now);
    ok(g.court!.step === 'guess', 'nobody accused: straight to who was who');
    now = g.endsAt; g = G.tick(g, pawns, now);
    ok(g.phase === 'over', 'then the final count, when time runs out');
}

// ── accomplices: took phone money from someone found guilty ───────
{
    let { g, now, pawns } = toCourt('judge');
    const role = (r: string) => ids.find((id) => g.roles[id] === r)!;
    const [thief, watch, det, judge, smith, trader] = ['thief', 'watchman', 'detective', 'judge', 'locksmith', 'trader'].map(role);
    // the Thief paid the Judge ₹1,000 and the Trader ₹500 earlier
    g = { ...g, msgs: [
        { id: 1, at: now, to: judge, from: thief, text: 'bribe', money: 1000, via: 'booth', replyTo: null },
        { id: 2, at: now, to: trader, from: thief, text: 'tip', money: 500, via: 'booth', replyTo: null },
    ] };
    for (const id of ids) if (id !== judge) g = must(A(g, id, { k: 'accuse', who: id === thief ? null : thief }, now), 'accuse the Thief');
    g = G.tick(g, pawns, now);
    g = must(A(g, judge, { k: 'rule', who: thief, guilty: true }, now), 'guilty');
    g = G.tick(g, pawns, now);                    // all ruled: on to appeals
    const jBefore = real(g, judge), tBefore = real(g, trader);
    now = g.endsAt; g = G.tick(g, pawns, now);    // nobody appeals
    ok(g.court!.step === 'guess', 'settled');
    const paidBy = (id: string) => g.court!.fines.filter((f) => f.why === 'accomplice' && f.from === id).reduce((a, f) => a + f.amount, 0);
    ok(real(g, judge) === jBefore - 2000 && paidBy(judge) === 2000 && paidBy(trader) === 1000, 'the Judge pays back double his ₹1,000 bribe, the Trader double his ₹500 (accomplices)');
    ok(!g.court!.fines.some((f) => f.why === 'accomplice' && f.from === trader && f.to === trader), '(an accomplice who also accused doesn\u2019t pay himself)');
    const acc = g.court!.fines.filter((f) => f.why === 'accomplice');
    ok(acc.length > 0 && acc.every((f) => f.of === thief) && acc.reduce((a, f) => a + f.amount, 0) === 3000, 'it goes to the accusers, and the record says who they took it from');
    void watch; void det; void smith;
}

// ── stolen money goes back first; a lone accuser is capped ─────────
{
    let { g, now, pawns } = toCourt('judge');
    const role = (r: string) => ids.find((id) => g.roles[id] === r)!;
    const [thief, watch, det, judge, smith, trader] = ['thief', 'watchman', 'detective', 'judge', 'locksmith', 'trader'].map(role);
    // the Thief took ₹5,000 from the Watchman and ₹3,000 from the Trader, and still has it all (plus ₹12,000 more)
    g = { ...g, stolen: { [thief]: { [watch]: 5000, [trader]: 3000 } },
        lockers: g.lockers.map((l, i) => (i === g.lockerOf[thief] ? { ...l, bags: [{ real: 20000, fake: 3000 }] } : i === g.lockerOf[watch] ? { ...l, bags: [{ real: 0, fake: 0 }] } : l)) };
    for (const id of ids) if (id !== judge) g = must(A(g, id, { k: 'accuse', who: id === det ? thief : null }, now), 'only the Detective accuses');
    g = G.tick(g, pawns, now);
    g = must(A(g, judge, { k: 'rule', who: thief, guilty: true }, now), 'guilty');
    g = G.tick(g, pawns, now);
    const before = Object.fromEntries(ids.map((id) => [id, real(g, id)]));
    now = g.endsAt; g = G.tick(g, pawns, now);
    const d = (id: string) => real(g, id) - before[id];
    ok(d(watch) === 5000 && d(trader) === 3000, 'the Watchman and the Trader get back exactly what was stolen from them');
    ok(d(det) === G.ACCUSER_CAP, `a lone accuser gets at most ${G.ACCUSER_CAP} (half of the ₹12,000 left would be ₹6,000)`);
    ok(real(g, thief) === 6000 && g.confiscated === 3000, 'the Thief keeps the other half (₹6,000); the ₹3,000 over the cap is confiscated');
    ok(g.court!.cases[0].returned === 8000, 'the record shows ₹8,000 given back');
    void smith;
}
// ── an innocent found guilty has stolen nothing: they only lose half ──
{
    let { g, now, pawns } = toCourt('judge');
    const role = (r: string) => ids.find((id) => g.roles[id] === r)!;
    const [watch, det, judge] = ['watchman', 'detective', 'judge'].map(role);
    for (const id of ids) if (id !== judge) g = must(A(g, id, { k: 'accuse', who: id === det ? watch : null }, now), 'accuse the Watchman');
    g = G.tick(g, pawns, now);
    g = must(A(g, judge, { k: 'rule', who: watch, guilty: true }, now), 'wrongly guilty');
    g = G.tick(g, pawns, now);
    const w0 = real(g, watch);
    now = g.endsAt; g = G.tick(g, pawns, now);
    ok(real(g, watch) === w0 - Math.floor(w0 / 2 / 100) * 100 && real(g, watch) > 0, `a wrongly convicted innocent loses half (${w0} → ${real(g, watch)}), not everything`);
}

console.log(`cot-live court: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
