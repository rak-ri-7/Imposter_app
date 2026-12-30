// Pass mode prompt cards: when a done prompt passes.
import { promptPassDue, isPromptTurn, PROMPT_OBJECT_MS, PROMPT_CALLOUT_HOLD_MS, PASS_CARDS } from '../src/games/pass-the-bomb/logic/pass/passGame';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
const t: any = { seq: 3, targetId: 'b', question: { questionId: 'prompt:pn1', prompt: 'Name 3 fruits', options: [], kind: 'prompt' }, wrongPicks: [] };
ok(isPromptTurn(t) && !isPromptTurn({ ...t, question: { ...t.question, kind: undefined } }), 'prompt vs quiz turn');
ok(!promptPassDue(t, false, 99999), 'not done yet: no pass');
const d = { ...t, doneAt: 1000 };
ok(!promptPassDue(d, false, 1000 + PROMPT_OBJECT_MS - 1), 'inside the call-out window');
ok(promptPassDue(d, false, 1000 + PROMPT_OBJECT_MS), 'window over: passes');
ok(!promptPassDue(d, true, 1000 + PROMPT_OBJECT_MS + 1), 'live callout holds it');
ok(promptPassDue(d, true, 1000 + PROMPT_CALLOUT_HOLD_MS), 'but not forever');
ok(!promptPassDue({ ...d, question: { ...d.question, kind: 'quiz' } }, false, 99999), 'quiz turns never auto-pass');
ok(Object.keys(PASS_CARDS).join() === 'quiz,prompts,mix', 'three card settings');
console.log(`bomb-pass-prompts: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
