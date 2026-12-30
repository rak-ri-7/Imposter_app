// 🏆 One leaderboard rule for every game. Run: npx tsx tests/scoring.test.ts
import { placePoints, placesBy, LEADERBOARD } from '../src/shared/utils/leaderboard';
import { timerStandings } from '../src/games/stop-the-timer/logic/records';
import * as IM from '../src/games/imposter/logic/match';
import { standingsOrder } from '../src/games/pass-the-bomb/logic/timer/placings';
import { POINTS as RRF } from '../src/games/roof-race/logic/engine';

let passed = 0, failed = 0;
const check = (c: unknown, name: string) => { if (c) passed++; else { failed++; console.error('FAIL ', name); } };

// ── The rule ───────────────────────────────────────────────────────
check(LEADERBOARD.win === 10 && LEADERBOARD.runnerUp === 5 && LEADERBOARD.played === 2, '10 / 5 / 2');
check([1, 2, 3, 4, 5, 6].map((r) => placePoints(r, { sides: 6 })).join() === '10,5,2,2,2,2', '6 players: 10, 5, then 2 each');
check(placePoints(1, { sides: 2 }) === 6 && placePoints(2, { sides: 2 }) === 2, 'one-on-one: 6 / 2');
check(placePoints(1, { sides: 2, players: 8 }) === 10 && placePoints(2, { sides: 2, players: 8 }) === 2, 'two teams: winners 10, losers 2');
check(placePoints(1, { sides: 3, players: 9 }) === 10 && placePoints(2, { sides: 3, players: 9 }) === 5, 'three teams: 10 / 5 / 2');
check(placePoints(1, { sides: 6, full: false }) === 10 && placePoints(2, { sides: 6, full: false }) === 0 && placePoints(6, { sides: 6, full: false }) === 0, 'ended early: the leader only');
check(placePoints(1, { sides: 1 }) === 0, 'no points playing alone');
const pl = placesBy(['a', 'b', 'c', 'd'], (x) => ({ a: 5, b: 9, c: 9, d: 1 })[x]!);
check(pl.map((p) => `${p.item}${p.rank}`).join() === 'b1,c1,a3,d4', 'ties share a place (1, 1, 3)');
check(placePoints(1, { sides: 4 }) === 10 && placePoints(3, { sides: 4 }) === 2, 'tied leaders both get 10, the next is 3rd');

// ── Stop the Timer: round points stay in the game ──────────────────
{
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const tally = { points: { a: 40, b: 33, c: 33, d: 10, e: 2, f: 0 }, bestGap: {}, rounds: 10 };
    const s = timerStandings(tally, ids, null, true);
    const by = (id: string) => s.find((x) => x.id === id)!;
    check(by('a').points === 10 && by('b').points === 5 && by('c').points === 5 && by('d').points === 2 && by('f').points === 2, 'a big round-points win is still just 10');
    check(by('a').total === 40, 'the game keeps its own round points');
    const early = timerStandings(tally, ids, null, false);
    check(early.filter((x) => x.points > 0).map((x) => x.id).join() === 'a', 'ended early: leader only');
    const teams = [{ id: 't1', name: 'Red', color: '#f00', memberIds: ['a', 'b', 'c'] }, { id: 't2', name: 'Blue', color: '#00f', memberIds: ['d', 'e', 'f'] }];
    const tt = timerStandings({ points: { a: 20, b: 20, c: 20, d: 12, e: 12, f: 12 }, bestGap: {}, rounds: 10 }, ids, teams as never, true);
    check(tt.filter((x) => x.points === 10).length === 3 && tt.filter((x) => x.points === 2).length === 3, 'team mode: winning team 10 each, the others 2');
    check(timerStandings(undefined, ids, null, true).length === 0, 'nothing played, nothing paid');
}

// ── Imposter: a match of rounds ────────────────────────────────────
{
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const base = { word: 'Mango', category: 'Food', votes: {}, currentTurn: 0, settings: { imposterCount: 1, hintsEnabled: true, rounds: 3 }, votingRound: 2, hintUsed: false };
    let gs: any = { ...base, imposterIds: ['a'], eliminatedPlayers: ['a'], match: IM.newMatch(3, 'Mango') };
    let m = IM.withRound(gs, ids);
    check(m.points.b === 1 && m.points.e === 1 && !m.points.a, 'round 1: crew caught the imposter, +1 each');
    check(IM.withRound({ ...gs, match: m }, ids).points.b === 1, 'a round is never counted twice');
    gs = { ...base, imposterIds: ['b'], eliminatedPlayers: ['c'], match: { ...m, round: 2 } };
    m = IM.withRound(gs, ids);
    check(m.points.b === 3, 'round 2: the imposter escaped, +2');
    gs = { ...base, imposterIds: ['c'], eliminatedPlayers: ['c'], imposterGuessCorrect: true, match: { ...m, round: 3 } };
    m = IM.withRound(gs, ids);
    check(m.points.c === 2 && m.points.b === 4, 'round 3: caught but guessed the word, +1 (on top of round 1)');
    check(IM.isLastRound(m), 'round 3 of 3 is the last');
    const st = IM.matchStandings(m, ids, true);
    check(st[0].id === 'b' && st[0].points === 10, 'the match winner gets 10');
    check(st.filter((x) => x.points === 5).every((x) => x.rank === 2), 'second place gets 5');
    check(IM.matchStandings(m, ids, false).filter((x) => x.points > 0).length === 1, 'ended early: leader only');
    check((m.counts.b.imposter ?? 0) === 1 && (m.counts.b.escaped ?? 0) === 1, 'records add up over the match');
}

// ── Pass the Bomb: the order players went out ──────────────────────
{
    const order = standingsOrder(['a', 'b', 'c', 'd'], 'c', ['a', 'd', 'b'], {});
    check(order.join() === 'c,b,d,a', 'winner, then last out first');
    check(order.map((_, i) => placePoints(i + 1, { sides: 4 })).join() === '10,5,2,2', 'bomb: 10 / 5 / 2 by place');
}

// ── Race Before the Roof Falls: two teams ──────────────────────────
{
    check(RRF.win === 10 && RRF.lose === 2, 'roof race: winners 10, losers 2');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
