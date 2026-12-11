// npx tsx tests/pause.test.ts
import { Timestamp } from 'firebase/firestore';
import { shiftTimes } from '../src/shared/utils/shiftTimes';

let pass = 0, fail = 0;
const check = (ok: boolean, what: string) => {
    if (ok) pass++; else { fail++; console.log('  ✗ ' + what); }
};

const at = 1_800_000_000_000; // the pause moment
const by = 95_000;            // it lasted 95 s
const gs = {
    phase: 'question',
    endsAt: at + 12_000,          // a deadline 12 s away
    startedAt: at - 30_000,       // a timer started 30 s before
    score: { a: 1500, b: -200 },  // not times
    round: 3,
    seq: 17,
    stops: { a: Timestamp.fromMillis(at - 5000) },
    old: at - 3 * 24 * 3600_000,  // days ago: left alone
    list: [at + 1, 'x', null, true],
    nested: { deep: { revealAt: at + 4000 } },
    text: 'ends at ' + at,
};
const out = shiftTimes(gs, at, by);
check(out.endsAt === gs.endsAt + by, 'deadline moved by the pause');
check(out.endsAt - (at + by) === 12_000, 'time left after resume is what was left at pause');
check(out.startedAt === gs.startedAt + by, 'start time moved too (elapsed leaves the pause out)');
check(out.score.a === 1500 && out.score.b === -200 && out.round === 3 && out.seq === 17, 'scores and counts untouched');
check(out.stops.a instanceof Timestamp && out.stops.a.toMillis() === at - 5000 + by, 'server timestamps moved');
check(out.old === gs.old, 'old times left alone');
check(out.list[0] === at + 1 + by && out.list[1] === 'x' && out.list[2] === null && out.list[3] === true, 'arrays');
check(out.nested.deep.revealAt === at + 4000 + by, 'nested');
check(out.text === gs.text, 'strings untouched');
check(gs.endsAt === at + 12_000, 'the original is not changed');

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
