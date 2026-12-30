// Court of Thieves with 3 players: Thief, Police and Judge, no Advocate.
import * as E from '../src/games/court-of-thieves/logic/engine';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
const ids = ['a', 'b', 'c'];
ok(E.MIN_PLAYERS === 3, 'minimum is 3');
ok(E.rolesFor(3).join() === 'thief,police,judge', '3 players get Thief, Police, Judge');
let crashes = 0, rounds = 0, policeJudged = 0, selfJudged = 0, guiltyRight = 0, noTrial = 0, judgeArrests = 0;
for (let s = 1; s <= 60; s++) {
  let seed = s * 7919; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  try {
    let now = 1_000_000;
    let g = E.newGame(ids, 3, E.DEFAULT_DEAL_MS, now, rng);
    while (g.phase !== 'over') {
      now += 1000;
      if (g.phase === 'roles') g = E.hostSkip(g, now)!;
      else if (g.phase === 'outage') { now = g.lightsAt! + 10; g = E.resolveOutage(g, now); }
      else if (g.phase === 'lights' || g.phase === 'deals') g = E.hostSkip(g, now) ?? E.endDeals(g, now);
      else if (g.phase === 'arrest') {
        const police = E.policeOf(g)!;
        const others = g.seats.filter((x) => x !== police);
        const pick = others[s % others.length];          // sometimes the Thief, sometimes the Judge
        if (g.roles[pick] === 'judge') judgeArrests++;
        g = E.closeArrest({ ...g, picks: { [police]: pick } }, now);
        if (g.phase === 'roundEnd' && g.last?.notes.includes('no-trial')) {
          noTrial++;
          ok(g.roles[g.last.accused!] === 'judge' && !g.last.guilty, 'no trial only when the Judge is arrested, and they walk free');
        }
      } else if (g.phase === 'trial') {
        if (g.trial!.judgeId === g.trial!.policeId) policeJudged++;
        if (g.trial!.judgeId === g.trial!.accused) selfJudged++;
        g = E.endTurn(g, g.trial!.turn, now);
      } else if (g.phase === 'verdict') {
        const guilty = g.trial!.accused === E.thiefOf(g);
        const r = E.decide(g, g.trial!.judgeId, guilty, now);
        ok(r.ok, 'the judge can rule');
        if (r.ok) { g = r.gs; if (guilty) guiltyRight++; }
      } else if (g.phase === 'roundEnd') { rounds++; g = E.nextRound(g, ids, now, rng); }
      else { ok(false, 'unexpected phase ' + g.phase); break; }
    }
    const st = E.standings(g, ids);
    ok(st.length === 3, 'final standings list all three');
  } catch (e) { crashes++; console.log('crash', s, e); }
}
ok(crashes === 0, `no crashes in 60 three-player games (${crashes})`);
ok(rounds === 180, `every game plays its 3 rounds (${rounds})`);
ok(policeJudged === 0, `the Police never rules on their own arrest (${policeJudged})`);
ok(selfJudged === 0, `nobody rules on their own trial (${selfJudged})`);
ok(judgeArrests > 0 && noTrial === judgeArrests, `every Judge arrest with 3 players ends with no trial (${noTrial} of ${judgeArrests})`);
// with 4 players the Advocate stands in for an arrested Judge
{
  let seed = 42; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let now = 2_000_000;
  let g = E.newGame(['a', 'b', 'c', 'd'], 1, E.DEFAULT_DEAL_MS, now, rng);
  while (g.phase !== 'arrest') {
    now += 1000;
    if (g.phase === 'roles') g = E.hostSkip(g, now)!;
    else if (g.phase === 'outage') { now = g.lightsAt! + 10; g = E.resolveOutage(g, now); }
    else g = E.hostSkip(g, now) ?? E.endDeals(g, now);
  }
  const police = E.policeOf(g)!;
  const judge = g.seats.find((x) => g.roles[x] === 'judge')!;
  const adv = g.seats.find((x) => g.roles[x] === 'advocate')!;
  g = E.closeArrest({ ...g, picks: { [police]: judge } }, now);
  ok(g.phase === 'trial' && g.trial!.judgeId === adv, '4 players: the Advocate rules when the Judge is arrested');
}
console.log(`  ${rounds} rounds; ${guiltyRight} correct convictions; ${noTrial} Judge arrests with no trial`);
console.log(`cot three players: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
