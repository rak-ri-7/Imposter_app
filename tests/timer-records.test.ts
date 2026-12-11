// npx tsx tests/timer-records.test.ts — Stop the Timer counts a game, not a round, in records
import { addRoundToTally, tallyResultRows } from '../src/games/stop-the-timer/logic/records';

let pass = 0, fail = 0;
const check = (ok: boolean, what: string) => { if (ok) pass++; else { fail++; console.log('  ✗ ' + what); } };
const ids = ['a', 'b', 'c', 'd'];

// round 1: a closest (+3), b (+2), c (+1), d never stops
let t = addRoundToTally(undefined, ids, { a: 3, b: 2, c: 1 }, (id) => ({ a: 120, b: 400, c: 900 } as Record<string, number>)[id] ?? null);
// round 2: b closest (+3), a (+2), c (+1), d still nothing
t = addRoundToTally(t, ids, { b: 3, a: 2, c: 1 }, (id) => ({ a: 300, b: 80, c: 700 } as Record<string, number>)[id] ?? null);
check(t.rounds === 2 && t.points.a === 5 && t.points.b === 5 && t.points.c === 2, 'points add up over the game');
check(t.bestGap.a === 120 && t.bestGap.b === 80 && t.bestGap.c === 700 && t.bestGap.d === undefined, 'best stop of the game kept');

const rows = tallyResultRows(t, ids);
check(rows.length === 4, 'one row per player: the whole game is ONE result');
check(rows[0].id === 'b' && rows[0].rank === 1, 'level on points: the closer best stop wins (b, 0.08 s off)');
check(rows[1].id === 'a' && rows[1].rank === 2 && rows[1].score === 120, 'a second, best stop 0.12 s');
check(rows[3].id === 'd' && rows[3].noScore === true, 'never stopped: no score');

const t2 = { points: { a: 4, b: 4 }, bestGap: { a: 100, b: 100 }, rounds: 2 };
const r2 = tallyResultRows(t2, ['a', 'b']);
check(r2[0].rank === 1 && r2[1].rank === 1, 'level on points and best stop: a shared win');

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
