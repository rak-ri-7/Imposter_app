// Quiz Board fair play: 🤐 quiet fines and the 🎯 tie-breaker.
import { QUIET_FINE, QUIET_LIMIT, applyTiebreakPick, correctCounts, newTiebreak, quietStep, tiebreakPair, tiebreakQuestion } from '../src/games/quiz-board/logic/fairPlay';
import { standings } from '../src/games/quiz-board/logic/game';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
const ids = ['a', 'b', 'c'];
const r = (buzz: string[], extra: any = {}) => ({ buzzOrder: buzz, picks: {}, ...extra });

// ── quiet ─────────────────────────────────────────────
let q: Record<string, number> | undefined;
let fines: Record<string, number> = {};
for (let i = 1; i <= QUIET_LIMIT; i++) {
  const s = quietStep(q, r(['a']), ids)!;
  q = s.quiet; fines = s.fines;
  if (i < QUIET_LIMIT) ok(q.b === i && q.c === i && q.a === 0 && !Object.keys(fines).length, `streak ${i}`);
}
ok(fines.b === -QUIET_FINE && fines.c === -QUIET_FINE && !('a' in fines), '5th quiet question fines b and c');
ok(q!.b === 0 && q!.c === 0, 'streak restarts after a fine');
ok(quietStep({ b: 4 }, r([], { golden: true }), ids) === null, 'golden tile does not count');
ok(quietStep({ b: 4 }, r([]), ids) === null, 'nobody answered: does not count');
const opt = quietStep({ b: 4, c: 2 }, { buzzOrder: [], picks: { b: 1 } } as any, ids)!;
ok(opt.quiet.b === 0 && opt.quiet.c === 3, 'an options pick counts as answering');
ok(quietStep({ b: 3 }, r(['b']), ids)!.quiet.b === 0, 'a wrong buzz counts as answering');
// teams
const teams: any = [{ id: 'T1', name: 'Red', color: '', memberIds: ['a', 'b'] }, { id: 'T2', name: 'Blue', color: '', memberIds: ['c', 'd'] }];
const tq = quietStep({ T2: 4 }, r(['a']), ['a', 'b', 'c', 'd'], teams)!;
ok(tq.quiet.T1 === 0 && tq.fines.c === -QUIET_FINE && tq.quiet.T2 === 0, 'team mode: team streak, fine on first member');

// ── tie-breaker trigger ───────────────────────────────
const rounds: any = [
  { winnerId: 'b', correct: ['b'], deltas: {}, buzzOrder: ['c', 'b'] },
  { winnerId: 'b', correct: ['b'], deltas: {}, buzzOrder: ['b'] },
  { winnerId: null, correct: [], deltas: {}, buzzOrder: ['b'], voided: true },
];
ok(correctCounts(rounds).b === 2 && !correctCounts(rounds).a, 'correct counts skip voided');
ok(JSON.stringify(tiebreakPair({ money: { a: -5000, b: -20000, c: -30000 }, rounds }, ids)) === '["a","b"]', 'leader with 0 right vs 2nd');
ok(tiebreakPair({ money: { a: 1000, b: 9000, c: 0 }, rounds }, ids) === null, 'leader answered: no tie-breaker');
ok(tiebreakPair({ money: { a: 4000, b: 4000, c: 0 }, rounds }, ids) === null, 'tied at top, the one who answered sorts first');
ok(tiebreakPair({ money: { a: 0 }, rounds, teams }, ids) === null, 'team mode: none');
ok(tiebreakPair({ money: {}, rounds: [] }, ids) === null, 'nothing played: none');
// old rounds without `correct` fall back to winnerId
ok(correctCounts([{ winnerId: 'c', deltas: {}, buzzOrder: [] } as any]).c === 1, 'older rounds use winnerId');

// ── tie-breaker answers ───────────────────────────────
const qn = tiebreakQuestion([], new Set())!;
ok(!!qn && qn.options.length >= 2 && qn.options.filter((o) => o.correct).length === 1, 'question has one right option');
const right = qn.options.findIndex((o) => o.correct);
const wrong = qn.options.findIndex((o) => !o.correct);
let tb = newTiebreak(['a', 'b'], 1, qn);
ok(applyTiebreakPick(tb, 'c', right).kind === 'ignored', 'onlookers cannot answer');
let s1 = applyTiebreakPick(tb, 'a', wrong);
ok(s1.kind === 'wait', 'one wrong: wait for the other');
if (s1.kind === 'wait') {
  ok(applyTiebreakPick(s1.tb, 'a', right).kind === 'ignored', 'one answer each');
  const s2 = applyTiebreakPick(s1.tb, 'b', wrong);
  ok(s2.kind === 'next', 'both wrong: next question');
  if (s2.kind === 'next') {
    const tb2 = newTiebreak(s2.tb.players, 2, tiebreakQuestion([], new Set(s2.tb.seen))!, s2.tb);
    ok(tb2.n === 2 && tb2.last?.n === 1 && Object.keys(tb2.picks).length === 0 && tb2.seen!.length === 2, '#2 carries #1 answer');
    ok(tb2.questionId !== tb.questionId, 'new question');
  }
}
const w = applyTiebreakPick(tb, 'b', right);
ok(w.kind === 'won' && w.tb.winnerId === 'b', 'first right answer wins');

// ── standings with the winner on top ──────────────────
const P = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const st = standings({ a: -5000, b: -20000, c: -30000 }, P, true, 'b');
ok(st[0].playerId === 'b' && st[0].rank === 1 && st[0].points === 10, 'tie-breaker winner 1st, 10 pts');
ok(st[1].playerId === 'a' && st[1].rank === 2 && st[1].points === 5, 'loser 2nd, 5 pts');
ok(st[2].rank === 3 && st[2].points === 2, '3rd unchanged');
const st2 = standings({ a: 0, b: 0, c: -1 }, P, true, 'b');
ok(st2[0].playerId === 'b' && st2[1].rank === 2, 'winner on equal money still placed 1st alone');
ok(standings({ a: 5, b: 1 }, [{ id: 'a' }, { id: 'b' }])[0].playerId === 'a', 'no winner: by money');

console.log(`quiz-fairplay: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
