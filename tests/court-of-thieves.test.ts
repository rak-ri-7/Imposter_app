// tests/court-of-thieves.test.ts — from the live game's final count to
// leaderboard points.
import { MIN_PEOPLE_FOR_POINTS, cotResults, sessionKey } from '../src/games/court-of-thieves/logic/results';
import { isCotState } from '../src/games/court-of-thieves/logic/game';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));

const group = ['a', 'b', 'c', 'd', 'e'];
const totals = { a: 9200, b: 4300, c: 7000, d: 4300, e: 2500, 'bot-1': 12000 };

// ── ranking and points ─────────────────────────────────────────────
const r = cotResults(totals, group);
ok(r.length === 5 && !r.some((x) => x.playerId === 'bot-1'), 'bots are not ranked');
ok(r[0].playerId === 'a' && r[0].rank === 1 && r[0].points === 10, 'most real money wins: 10 points');
ok(r[1].playerId === 'c' && r[1].points === 5, 'second: 5 points');
ok(r.filter((x) => x.real === 4300).every((x) => x.rank === 3 && x.points === 2), 'a tie shares the place');
ok(r[4].playerId === 'e' && r[4].rank === 5 && r[4].points === 2, 'everyone else who played: 2');
const left = cotResults(totals, ['a', 'b', 'c', 'd']);
ok(left.length === 4 && left.map((x) => x.rank).join() === '1,2,3,3', 'someone who left is not ranked and leaves no gap');
ok(MIN_PEOPLE_FOR_POINTS === 3, 'points need 3 people');
const pair = cotResults({ a: 6000, b: 4000, 'bot-1': 9000, 'bot-2': 1 }, ['a', 'b']);
ok(pair.length === 2 && pair.every((x) => x.points === 0), 'two people and bots: ranked, no points');
ok(cotResults({ a: 1, b: 2, c: 3 }, ['a', 'b', 'c']).every((x) => x.points > 0), 'three people: everyone scores');

// ── one payment per session ────────────────────────────────────────
const k1 = sessionKey(['b', 'a', 'c'], { a: 1, b: 2, c: 3 });
ok(k1 === sessionKey(['a', 'c', 'b'], { c: 3, b: 2, a: 1 }), 'every phone makes the same key');
ok(k1 !== sessionKey(['a', 'b', 'c'], { a: 1, b: 2, c: 4 }), 'a different count is a different session');
ok(k1 !== sessionKey(['a', 'b', 'd'], { a: 1, b: 2, d: 3 }), 'different players, different session');
ok(isCotState({ game: 'court-of-thieves', awarded: [] }) && !isCotState({ game: 'quiz-board' }) && !isCotState(null), 'recognises its own record');

console.log(`court-of-thieves: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
