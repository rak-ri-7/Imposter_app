import type {
    QuizQuestion,
    QuizOption,
    QuizInstance,
    QuizDifficulty,
    QuizLevel,
    QuestionFilter,
} from './types';
import { QUIZ_CATEGORIES } from './types';
import { quizQuestions } from './bank';
import { mergeById } from '../content/merge';

export * from './types';
export { quizQuestions };

// The bank games draw from. Built into the app today; call setQuestionBank()
// at startup to swap in a downloaded bank later — nothing else changes.
let activeBank: QuizQuestion[] = quizQuestions;
export const setQuestionBank = (questions: QuizQuestion[]): void => {
    if (questions.length > 0) activeBank = questions;
};
export const getQuestionBank = (): QuizQuestion[] => activeBank;

// 🌐 The online bank's quiz pack: built-in questions, minus retired ones,
// with fixes swapped in and new questions added (see shared/content).
export const applyQuizPack = (pack: { add: QuizQuestion[]; retire: string[] }): void => {
    activeBank = mergeById(quizQuestions, pack.add, pack.retire, (q) => q.id);
};

// Fisher-Yates — every ordering is equally likely
const shuffle = <T,>(arr: T[]): T[] => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
};

const pickRandomSample = <T,>(pool: T[], n: number): T[] =>
    shuffle(pool).slice(0, Math.min(n, pool.length));

// 🔁 Wrong answers take turns. Each question's wrong answers sit in a fixed
// order (shuffled once, by the question's id); the first time a group gets
// the question it sees the first 3, the next time the next 3, and so on,
// wrapping round. With 5 wrong answers, a question that comes back shows
// different wrong options. `turn` = how many times this group has had the
// question before (see quizTurnOf); without it the 3 are picked at random.
const hashId = (s: string): number => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
};
const seededOrder = <T,>(arr: T[], seed: string): T[] => {
    let a = hashId(seed) || 1;
    const rand = () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
};
export const wrongsForTurn = (pool: string[], questionId: string, turn: number, n = 3): string[] => {
    if (pool.length <= n) return [...pool];
    const order = seededOrder(pool, questionId);
    const start = (Math.max(0, Math.floor(turn)) * n) % order.length;
    return Array.from({ length: n }, (_, i) => order[(start + i) % order.length]);
};

// How many times a group has had each question (kept on the group doc).
// Trimmed to `recent`, the group's seen list (newest last): an array keeps its
// order in Firestore, while a map's keys come back sorted by name, so the map
// itself can't say which entries are oldest. Without `recent`, the lowest
// counts go first.
export const QUIZ_TURNS_LIMIT = 800;
export const quizTurnOf = (turns: Record<string, number> | undefined, questionId: string): number => turns?.[questionId] ?? 0;
export const bumpQuizTurns = (turns: Record<string, number> | undefined, questionIds: string[], recent?: string[]): Record<string, number> => {
    const next = { ...(turns ?? {}) };
    for (const id of questionIds) next[id] = (next[id] ?? 0) + 1;
    if (recent) {
        const keep = new Set([...recent.slice(-QUIZ_TURNS_LIMIT), ...questionIds]);
        for (const k of Object.keys(next)) if (!keep.has(k)) delete next[k];
    }
    const keys = Object.keys(next);
    if (keys.length > QUIZ_TURNS_LIMIT) {
        const fresh = new Set(questionIds);
        const old = keys.filter((k) => !fresh.has(k)).sort((a, b) => next[a] - next[b]);
        for (const k of old.slice(0, keys.length - QUIZ_TURNS_LIMIT)) delete next[k];
    }
    return next;
};

export const generateSingleCorrectInstance = (question: QuizQuestion, turn?: number): QuizInstance => {
    const { resolvedPrompt, isNegative } = resolvePromptPlaceholders(question.prompt);

    const effectiveCorrectPool = isNegative ? question.wrongPool : question.correctPool;
    const effectiveWrongPool = isNegative ? question.correctPool : question.wrongPool;

    const correct = pickRandomSample(effectiveCorrectPool, 1)[0];
    const wrongPicks = typeof turn === 'number' ? wrongsForTurn(effectiveWrongPool, question.id, turn) : pickRandomSample(effectiveWrongPool, 3);

    const options = shuffle([
        { text: correct, correct: true },
        ...wrongPicks.map((text) => ({ text, correct: false })),
    ]);

    return {
        questionId: question.id,
        prompt: resolvedPrompt,
        options,
    };
};

// ── PROMPT PLACEHOLDERS ─────────────────────────────────────────────
// 1. Flavor tokens (e.g. [PERCENTAGE]) — text substitution only.
// 2. Polarity tokens (e.g. [IS_OR_IS_NOT]) — if a negative value is
//    rolled, correctPool/wrongPool swap for that instance.
//    RULE: any question using a polarity token needs BOTH pools to have
//    >= 3 entries, and every entry must be unambiguously true or false.
export type PromptPlaceholder = {
    token: string;
    values: string[];
    negativeValues?: string[];
};

export const promptPlaceholders: Record<string, PromptPlaceholder> = {
    '[NOT_A]': {
        token: '[NOT_A]',
        values: ['A', 'Not a'],
        negativeValues: ['Not a'],
    },
    '[NOT_AN]': {
        token: '[NOT_AN]',
        values: ['An', 'Not an'],
        negativeValues: ['Not an'],
    },
    '[IS_OR_IS_NOT]': {
        token: '[IS_OR_IS_NOT]',
        values: ['is', 'is not'],
        negativeValues: ['is not'],
    },
    '[NOT_BLANK]': {
        token: '[NOT_BLANK]',
        values: ['', 'not '],
        negativeValues: ['not '],
    },
    '[CAN_CANNOT]': {
        token: '[CAN_CANNOT]',
        values: ['can', 'cannot'],
        negativeValues: ['cannot'],
    },
    '[HAVE_DO_NOT]': {
        token: '[HAVE_DO_NOT]',
        values: ['have', 'do not have'],
        negativeValues: ['do not have'],
    },
    // flavor only — never trigger a pool swap
    '[PERCENTAGE]': {
        token: '[PERCENTAGE]',
        values: ['10%', '20%', '25%', '30%', '40%', '50%', '60%', '75%'],
    },
    '[COLOR]': {
        token: '[COLOR]',
        values: ['red', 'blue', 'green', 'yellow'],
    },
};

const TOKEN_REGEX = /\[[A-Z_]+\]/g;

const resolvePromptPlaceholders = (
    prompt: string
): { resolvedPrompt: string; isNegative: boolean } => {
    let isNegative = false;
    const resolvedPrompt = prompt.replace(TOKEN_REGEX, (token) => {
        const def = promptPlaceholders[token];
        if (!def) return token;
        const value = def.values[Math.floor(Math.random() * def.values.length)];
        if (def.negativeValues?.includes(value)) isNegative = true;
        return value;
    });
    return { resolvedPrompt, isNegative };
};

const CORRECT_COUNT_WEIGHTS = [2, 2, 2, 3, 3, 3, 1];

export const generateQuizInstance = (question: QuizQuestion): QuizInstance => {
    const { resolvedPrompt, isNegative } = resolvePromptPlaceholders(question.prompt);

    const effectiveCorrectPool = isNegative ? question.wrongPool : question.correctPool;
    const effectiveWrongPool = isNegative ? question.correctPool : question.wrongPool;

    let correctCount =
        CORRECT_COUNT_WEIGHTS[Math.floor(Math.random() * CORRECT_COUNT_WEIGHTS.length)];

    correctCount = Math.min(correctCount, effectiveCorrectPool.length, 3);
    correctCount = Math.max(correctCount, 1);

    let wrongCount = 4 - correctCount;
    if (wrongCount > effectiveWrongPool.length) {
        wrongCount = Math.max(1, effectiveWrongPool.length);
        correctCount = Math.min(4 - wrongCount, effectiveCorrectPool.length);
    }

    const correctPicks: QuizOption[] = pickRandomSample(effectiveCorrectPool, correctCount)
        .map((text) => ({ text, correct: true }));
    const wrongPicks: QuizOption[] = pickRandomSample(effectiveWrongPool, wrongCount)
        .map((text) => ({ text, correct: false }));

    return {
        questionId: question.id,
        prompt: resolvedPrompt,
        options: shuffle([...correctPicks, ...wrongPicks]),
    };
};


const difficultyMatches = (q: QuizQuestion, d?: QuizDifficulty | QuizDifficulty[]) =>
    !d || (Array.isArray(d) ? d.includes(q.difficulty) : q.difficulty === d);

// ── SESSION MEMORY ─────────────────────────────────────────────────
// Every question handed out by getRandomQuestion is remembered for the life
// of the app session, across ALL trivia games, so nothing repeats until every
// question that fits the current filter has been asked. Only then does that
// pool start over (other pools keep their history).
const askedThisSession = new Set<string>();
let lastAskedId: string | null = null;

export const resetQuizSession = (): void => {
    askedThisSession.clear();
    lastAskedId = null;
};

// Picks a question matching the filter that hasn't been asked yet — neither in
// this game (usedIds) nor earlier this session. If nothing fresh is left, the
// session history for the matching questions is cleared and the pool starts
// over (never repeating the question just asked). If nothing matches at all,
// the category is dropped first, then the difficulty — so a game never runs dry.
export const getRandomQuestion = (usedIds: string[], filter: QuestionFilter = {}): QuizQuestion => {
    const matching = (f: QuestionFilter) =>
        activeBank.filter(
            (q) => difficultyMatches(q, f.difficulty) && (!f.category || q.category === f.category)
        );
    let candidates = matching(filter);
    if (candidates.length === 0) candidates = matching({ difficulty: filter.difficulty });
    if (candidates.length === 0) candidates = activeBank;

    const fresh = (q: QuizQuestion) => !askedThisSession.has(q.id) && !usedIds.includes(q.id);
    let pool = candidates.filter(fresh);
    if (pool.length === 0) {
        // Pool exhausted: forget these questions and go round again.
        for (const q of candidates) askedThisSession.delete(q.id);
        pool = candidates.filter((q) => !usedIds.includes(q.id) && q.id !== lastAskedId);
        if (pool.length === 0) pool = candidates.filter((q) => q.id !== lastAskedId);
        if (pool.length === 0) pool = candidates;
    }

    const picked = pool[Math.floor(Math.random() * pool.length)];
    askedThisSession.add(picked.id);
    lastAskedId = picked.id;
    return picked;
};

// ── DEV VALIDATION ─────────────────────────────────────────────────
// Call once in dev / a unit test. Returns a list of problems (empty = OK).
export const validateQuestionBank = (questions: QuizQuestion[] = activeBank): string[] => {
    const problems: string[] = [];
    const seenIds = new Set<string>();
    const seenPrompts = new Set<string>();

    for (const q of questions) {
        if (seenIds.has(q.id)) problems.push(`${q.id}: duplicate id`);
        seenIds.add(q.id);
        if (seenPrompts.has(q.prompt)) problems.push(`${q.id}: duplicate prompt "${q.prompt}"`);
        seenPrompts.add(q.prompt);

        const tokens = q.prompt.match(TOKEN_REGEX) ?? [];
        const unknown = tokens.filter((t) => !promptPlaceholders[t]);
        if (unknown.length) problems.push(`${q.id}: unknown token(s) ${unknown.join(', ')}`);

        const hasPolarity = tokens.some((t) => promptPlaceholders[t]?.negativeValues?.length);
        if (hasPolarity && q.correctPool.length < 3)
            problems.push(`${q.id}: polarity question needs >= 3 in correctPool (has ${q.correctPool.length})`);
        if (q.wrongPool.length < 3)
            problems.push(`${q.id}: wrongPool needs >= 3 (has ${q.wrongPool.length})`);

        if (!['easy', 'medium', 'hard'].includes(q.difficulty))
            problems.push(`${q.id}: difficulty must be 'easy', 'medium' or 'hard'`);
        if (!QUIZ_CATEGORIES[q.category]) problems.push(`${q.id}: unknown category '${q.category}'`);

        const overlap = q.correctPool.filter((c) => q.wrongPool.includes(c));
        if (overlap.length) problems.push(`${q.id}: in both pools: ${overlap.join(', ')}`);
    }
    return problems;
};

// ── QUESTION BANK ─────────────────────────────────────────────────

// ── PRIZE MONEY (Jeopardy-style boards) ─────────────────────────────
// Six board rows, two per difficulty. The second round doubles them.
export const QUIZ_LEVELS: QuizLevel[] = [1, 2, 3, 4, 5, 6];

export const LEVEL_VALUES: Record<QuizLevel, number> = {
    1: 1000,
    2: 2000,
    3: 3000,
    4: 4000,
    5: 5000,
    6: 6000,
};
// Which difficulty fills each row.
export const LEVEL_DIFFICULTY: Record<QuizLevel, QuizDifficulty> = {
    1: 'easy',
    2: 'easy',
    3: 'medium',
    4: 'medium',
    5: 'hard',
    6: 'hard',
};

// A tagged question fits only its own row; an untagged one fits either row
// of its difficulty.
export const fitsLevel = (q: QuizQuestion, level: QuizLevel): boolean =>
    q.level ? q.level === level : q.difficulty === LEVEL_DIFFICULTY[level];

// Fallback difficulties for a row, best first — used only if a category has
// nothing left at the row's own difficulty.
export const LEVEL_FALLBACK: Record<QuizLevel, QuizDifficulty[]> = {
    1: ['easy', 'medium'],
    2: ['easy', 'medium'],
    3: ['medium', 'easy', 'hard'],
    4: ['medium', 'hard', 'easy'],
    5: ['hard', 'medium'],
    6: ['hard', 'medium'],
};

// ₹1,00,000 style (Indian digit grouping), without relying on Intl.
export const formatRupees = (amount: number): string => {
    const sign = amount < 0 ? '-' : '';
    const digits = String(Math.round(Math.abs(amount)));
    if (digits.length <= 3) return `${sign}₹${digits}`;
    const last3 = digits.slice(-3);
    const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    return `${sign}₹${rest},${last3}`;
};

// ── OPTIONS-ONLY QUESTIONS ──────────────────────────────────────────
// Questions that only make sense with the choices shown: polarity tokens
// ("[NOT_A] mammal?") or wording like "Which of these…". Games that ask
// without options (Quiz Board's buzzer mode) leave them out.
const CHOICE_TOKENS = /\[(NOT_A|NOT_AN|IS_OR_IS_NOT|NOT_BLANK|CAN_CANNOT|HAVE_DO_NOT)\]/;
const CHOICE_WORDING =
    /\b(which|what|who)\s+(one\s+)?(of|among)\s+(these|the following|them)\b|\bthe following\b|\bof these\b|\bamong these\b|\bthese\b/i;

export const needsOptions = (q: QuizQuestion): boolean =>
    !!q.optionsOnly || CHOICE_TOKENS.test(q.prompt) || CHOICE_WORDING.test(q.prompt);

// Every right answer to a question asked without options (e.g. "Which
// mammal lays eggs?" → Platypus, Echidna). Empty for options-only ones.
export const acceptedAnswers = (q: QuizQuestion): string[] =>
    needsOptions(q) ? [] : [...q.correctPool];
