// Quiz bank: every question has 5 wrong answers, and the wrong answers
// rotate each time a group gets the same question again.
import { QUIZ_CATEGORIES, bumpQuizTurns, generateSingleCorrectInstance, getQuestionBank, quizTurnOf, wrongsForTurn } from '../src/shared/quiz';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
const bank = getQuestionBank();
const norm = (s: string) => s.toLowerCase().replace(/[−-](?=\d)/g, 'minus ').replace(/[^a-z0-9]+/g, ' ').trim();

// ── the bank ──────────────────────────────────────────
ok(bank.every((q) => q.wrongPool.length >= 5), 'every question has at least 5 wrong answers');
ok(bank.every((q) => !q.wrongPool.some((w) => q.correctPool.map(norm).includes(norm(w)))), 'no wrong answer matches a right one');
ok(bank.every((q) => new Set(q.wrongPool.map(norm)).size === q.wrongPool.length), 'no repeated wrong answers inside a question');
ok(new Set(bank.map((q) => q.id)).size === bank.length, 'question ids are unique');
for (const c of Object.keys(QUIZ_CATEGORIES)) ok(bank.filter((q) => q.category === c).length >= 150, `${c} has plenty of questions`);
ok(QUIZ_CATEGORIES.logic.label === 'Riddles & Puzzles', 'logic is shown as Riddles & Puzzles');
ok(QUIZ_CATEGORIES.everyday.label === 'Things Around Us', 'Things Around Us exists');
for (const c of ['logic', 'everyday'] as const) {
  const qs = bank.filter((q) => q.category === c);
  ok(['easy', 'medium', 'hard'].every((d) => qs.some((q) => q.difficulty === d)), `${c} has all three difficulties`);
  ok(qs.filter((q) => q.difficulty === 'hard').every((q) => q.level === 5 || q.level === 6), `${c} hard questions sit on rows 5–6`);
}

// ── rotation ──────────────────────────────────────────
const pool = ['a', 'b', 'c', 'd', 'e'];
const t0 = wrongsForTurn(pool, 'q1', 0), t1 = wrongsForTurn(pool, 'q1', 1);
ok(t0.length === 3 && new Set(t0).size === 3, 'three different wrong answers a turn');
ok(t1.filter((x) => !t0.includes(x)).length === 2, 'second visit brings in the two unseen wrong answers');
ok(JSON.stringify(wrongsForTurn(pool, 'q1', 0)) === JSON.stringify(t0), 'same group, same turn: same wrong answers');
const seen = new Set<string>();
for (let t = 0; t < 2; t++) wrongsForTurn(pool, 'q1', t).forEach((x) => seen.add(x));
ok(seen.size === 5, 'all 5 wrong answers are used within two visits');
ok(JSON.stringify(wrongsForTurn(['x', 'y', 'z'], 'q', 4)) === JSON.stringify(['x', 'y', 'z']), 'a pool of 3 is shown as is');

const q = bank.find((x) => !x.prompt.startsWith('['))!;
for (let t = 0; t < 4; t++) {
  const inst = generateSingleCorrectInstance(q, t);
  ok(inst.options.length === 4 && inst.options.filter((o) => o.correct).length === 1, `turn ${t}: 4 options, 1 right`);
  ok(q.correctPool.includes(inst.options.find((o) => o.correct)!.text), `turn ${t}: right answer kept`);
}
ok(generateSingleCorrectInstance(q).options.length === 4, 'no turn given: still 4 options');

// ── turn counts on the group ──────────────────────────
let turns = bumpQuizTurns(undefined, ['q1']);
turns = bumpQuizTurns(turns, ['q1', 'q2']);
ok(quizTurnOf(turns, 'q1') === 2 && quizTurnOf(turns, 'q2') === 1 && quizTurnOf(turns, 'q9') === 0, 'turn counts add up');
let big: Record<string, number> = {};
for (let i = 0; i < 900; i++) big = bumpQuizTurns(big, ['k' + i]);
ok(Object.keys(big).length <= 800, 'turn counts stay trimmed');
// trimming follows the seen list, not key order (Firestore sorts map keys)
const seenList = ['zz', 'aa', 'mm'];
const kept = bumpQuizTurns({ aa: 3, zz: 1, old: 9 }, ['mm'], seenList);
ok(!('old' in kept) && kept.aa === 3 && kept.zz === 1 && kept.mm === 1, 'a question no longer in the seen list is dropped, replays are kept');
const many: Record<string, number> = { hot: 50 };
for (let i = 0; i < 800; i++) many['k' + i] = 1;
const trimmed = bumpQuizTurns(many, ['new']);
ok(trimmed.hot === 50 && trimmed.new === 1 && Object.keys(trimmed).length === 800, 'without a seen list, an often-replayed question outlives ones seen once');

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
