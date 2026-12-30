// npx tsx tests/content.test.ts — the online question bank (shared/content)
import { CHECKS, mergeById } from '../src/shared/content/packs';
import { applyQuizPack, getQuestionBank, quizQuestions } from '../src/shared/quiz';
import { applyMtfPack } from '../src/games/match-the-following/data/remote';
import { QUESTIONS } from '../src/games/match-the-following/data/questions';
import { DRAW_PROMPTS } from '../src/games/match-the-following/data/drawPrompts';
import { applyImposterPack } from '../src/games/imposter/data/remote';
import { wordBank, worldWordBank } from '../src/games/imposter/data/words';
import { applyBombPack } from '../src/games/pass-the-bomb/data/remote';
import { instructions } from '../src/games/pass-the-bomb/data/content';
import { applyTimerPack, generateQuestionForRound } from '../src/games/stop-the-timer/data/questions';

let pass = 0, fail = 0;
const check = (ok: boolean, what: string) => { if (ok) pass++; else { fail++; console.log('  ✗ ' + what); } };

// ── merge rules ──
{
    const m = mergeById([{ id: 'a', v: 1 }, { id: 'b', v: 1 }, { id: 'c', v: 1 }], [{ id: 'b', v: 2 }, { id: 'd', v: 2 }], ['c'], (x) => x.id);
    check(JSON.stringify(m.map((x) => x.id + x.v)) === JSON.stringify(['a1', 'b2', 'd2']), 'merge: fix in place, retire, add at end');
}

// ── 🧠 quiz ──
{
    const raw = {
        add: [
            { id: 'on-q1', category: 'india', difficulty: 'hard', level: 6, prompt: 'New question?', correctPool: ['Yes'], wrongPool: ['No', 'Maybe', 'Later'] },
            { id: 'on-q2', category: 'cooking', difficulty: 'easy', prompt: 'Bad category?', correctPool: ['x'], wrongPool: ['a', 'b', 'c'] },
            { id: 'on-q3', category: 'india', difficulty: 'easy', level: 6, prompt: 'Level on easy?', correctPool: ['x'], wrongPool: ['a', 'b', 'c'] },
            { id: 'on-q4', category: 'india', difficulty: 'easy', prompt: 'Too few wrong', correctPool: ['x'], wrongPool: ['a', 'b'] },
            { id: 'on-q5', category: 'india', difficulty: 'easy', prompt: 'Overlap', correctPool: ['x'], wrongPool: ['X', 'b', 'c'] },
            { id: quizQuestions[0].id, category: quizQuestions[0].category, difficulty: 'easy', prompt: 'A fixed version', correctPool: ['ok'], wrongPool: ['a', 'b', 'c'] },
            'nonsense',
        ],
        retire: [quizQuestions[1].id, '<bad id>'],
    };
    const { pack, problems } = CHECKS.quiz(raw);
    check(pack.add.length === 2 && problems.length === 5, `quiz: keeps the 2 good items, reports 5 problems (got ${pack.add.length}/${problems.length})`);
    check(pack.retire.length === 1, 'quiz: bad retire ids dropped');
    const before = getQuestionBank().length;
    applyQuizPack(pack);
    const bank = getQuestionBank();
    check(bank.length === before, 'quiz: +1 new −1 retired = same size');
    check(bank.some((q) => q.id === 'on-q1') && !bank.some((q) => q.id === quizQuestions[1].id), 'quiz: added and retired');
    check(bank.find((q) => q.id === quizQuestions[0].id)?.prompt === 'A fixed version', 'quiz: fix replaces the built-in one');
    applyQuizPack(pack);
    check(getQuestionBank().length === before, 'quiz: applying twice changes nothing');
    applyQuizPack({ add: [], retire: [] });
    check(getQuestionBank().length === quizQuestions.length, 'quiz: an empty pack = the built-in bank');
}

// ── ✏️ Match the Following ──
{
    const n = QUESTIONS.length, d = DRAW_PROMPTS.length;
    const { pack, problems } = CHECKS.mtf({
        situations: [
            { id: 'on-m1', spice: 3, text: 'New one?', presets: ['a', 'b', 'c', 'd'] },
            { id: 'on-m2', spice: 4, text: 'Bad spice', presets: ['a', 'b', 'c', 'd'] },
            { id: 'on-m3', spice: 1, text: 'Three presets', presets: ['a', 'b', 'c'] },
            { id: 'on-m4', spice: 1, text: 'Long preset', presets: ['a', 'b', 'c', 'x'.repeat(51)] },
        ],
        draw: [{ id: 'on-d1', spice: 1, text: 'Draw a thing', tricky: true }],
        retire: [QUESTIONS[0].id],
    });
    check(pack.situations.length === 1 && pack.draw.length === 1 && problems.length === 3, 'mtf: checks');
    const ref = QUESTIONS;
    applyMtfPack(pack);
    check(QUESTIONS === ref && QUESTIONS.length === n && DRAW_PROMPTS.length === d + 1, 'mtf: refilled in place (same list the game reads)');
    check(QUESTIONS.some((q) => q.id === 'on-m1') && DRAW_PROMPTS.some((q) => q.id === 'on-d1' && q.tricky), 'mtf: new situation and draw prompt are in');
    applyMtfPack(pack);
    check(QUESTIONS.length === n && DRAW_PROMPTS.length === d + 1, 'mtf: applying twice changes nothing');
    applyMtfPack({ situations: [], draw: [], retire: [] });
    check(QUESTIONS.length === n && DRAW_PROMPTS.length === d, 'mtf: empty pack restores the built-in lists');
}

// ── 🕵️ Imposter ──
{
    const i = wordBank.length, w = worldWordBank.length;
    const { pack, problems } = CHECKS.imposter({
        india: [{ word: 'Onam Sadya', category: 'Food', hint: 'served on a banana leaf' }, { word: 'Auto Rickshaw', category: 'Travel', hint: 'three wheels, one rickshaw' }],
        world: [{ word: 'Escalator', category: 'Things' }],
        retire: [wordBank[0].word.toUpperCase()],
    });
    check(pack.india.length === 1 && pack.world.length === 1 && problems.length === 1, 'imposter: a hint that gives the word away is dropped');
    applyImposterPack(pack);
    check(wordBank.length === i && worldWordBank.length === w + 1, 'imposter: added, and retired regardless of capital letters');
    applyImposterPack({ india: [], world: [], retire: [] });
    check(wordBank.length === i && worldWordBank.length === w, 'imposter: empty pack restores');
}

// ── 💣 Pass the Bomb ──
{
    const n = instructions.length;
    const firstId = instructions[0].id;
    const { pack, problems } = CHECKS.bomb({
        add: [
            { id: 'on-b1', text: 'Pass to the person who would survive longest without their phone', category: 'judgement', kind: 'vote' },
            { id: 'on-b2', text: 'Pass to someone wearing [MADE_UP_TOKEN]', category: 'observation' },
            { id: 'on-b3', text: 'Pass to someone', category: 'feelings' },
            { id: 'on-b4', text: 'Pass to the [HAIR_LENGTH] hair person', category: 'observation', fallback: 'interestingHair' },
        ],
        retire: [instructions[0].id],
    });
    check(pack.add.length === 2 && problems.length === 2, `bomb: unknown tokens and categories are dropped (${problems.join(' | ')})`);
    applyBombPack(pack);
    check(instructions.length === n + 1 && !instructions.some((x) => x.id === firstId), 'bomb: added and retired');
    applyBombPack({ add: [], retire: [] });
    check(instructions.length === n, 'bomb: empty pack restores');
}

// ── ⏱️ Stop the Timer ──
{
    const { pack, problems } = CHECKS.timer({
        facts: [{ label: 'players in a kabaddi team on the mat', value: 7 }, { label: 'bad', value: 300 }],
        riddles: [
            { id: 'on-r1', d: 'easy', q: 'ONLINE RIDDLE: 4 + 5 = ?', a: 9 },
            { id: 'on-r2', d: 'easy', q: 'Too big', a: 99 },
        ],
        retire: [],
    });
    check(pack.facts.length === 1 && pack.riddles.length === 1 && problems.length === 2, 'timer: answers must be 3–30 seconds');
    applyTimerPack(pack);
    let seen = false;
    for (let i = 0; i < 4000 && !seen; i++) seen = generateQuestionForRound(1, [], 'easy').question.startsWith('ONLINE RIDDLE');
    check(seen, 'timer: the online riddle comes up in play');
    applyTimerPack({ facts: [], riddles: [], retire: [] });
    let gone = true;
    for (let i = 0; i < 4000 && gone; i++) gone = !generateQuestionForRound(1, [], 'easy').question.startsWith('ONLINE RIDDLE');
    check(gone, 'timer: empty pack removes it again');
}

// ── garbage in: nothing breaks ──
for (const name of Object.keys(CHECKS) as (keyof typeof CHECKS)[]) {
    for (const junk of [null, 42, 'x', [], { add: 'x', situations: 7 }]) {
        let ok = true;
        try { CHECKS[name](junk); } catch { ok = false; }
        if (!ok) { check(false, `${name}: crashed on ${JSON.stringify(junk)}`); break; }
    }
}
check(true, 'junk packs never crash');

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
