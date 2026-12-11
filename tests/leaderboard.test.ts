// npx tsx tests/leaderboard.test.ts — the All-time board's name merging
import { mergeProfiles } from '../src/shared/firebase/profiles';

let pass = 0, fail = 0;
const check = (ok: boolean, what: string) => { if (ok) pass++; else { fail++; console.log('  ✗ ' + what); } };
const P = (uid: string, name: string, total: number, circle: string[] = [], extra = {}) =>
    ({ uid, realName: name, nameKey: name.toLowerCase(), total, games: {}, circle: Object.fromEntries(circle.map((c) => [c, 1])), ...extra }) as any;

const rows = mergeProfiles([
    P('me', 'Raki', 10, ['r1', 'r2', 'x']),
    P('r1', 'Rahul', 5, ['me', 'r2']),
    P('r2', 'Rahul', 7, ['me', 'r1']),   // played WITH the other Rahul: a different person
    P('x', 'Lachu', 3, ['me']),
    P('x2', 'Lachu', 4, []),             // Lachu's second phone
    P('old', 'Raki', 99, [], { movedTo: 'me' }),
], 'me');
const by = (name: string) => rows.filter((r) => r.name === name);
check(by('Rahul').length === 2, 'two Rahuls who have played together stay two rows');
check(by('Lachu').length === 1 && by('Lachu')[0].total === 7 && by('Lachu')[0].phones === 2, "one person's two phones still share a row");
check(by('Raki').length === 1 && by('Raki')[0].total === 10 && by('Raki')[0].isMe, 'moved records are not counted twice');
check(new Set(rows.map((r) => r.key)).size === rows.length, 'every row has its own key');

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
