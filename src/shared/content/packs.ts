// src/shared/content/packs.ts
// 🌐 The online question bank: what each game's pack looks like, and the
// checks every downloaded item must pass before a game may use it.
//
// Each game keeps its built-in bank (so it always works offline). A pack
// can ADD items, FIX a built-in one (same id = replaces it) and RETIRE
// built-in ones (by id). Anything that fails a check is dropped on its
// own, so one bad line never breaks the rest of the pack.
//
// Pure TypeScript: the app, the publish tool (tools/content-publish.ts)
// and the tests all use these same checks.
import type { QuizQuestion, QuizCategory, QuizDifficulty, QuizLevel } from '../quiz/types';
import { QUIZ_CATEGORIES } from '../quiz/types';
import { promptPlaceholders } from '../quiz';
import type { MtfQuestion } from '../../games/match-the-following/data/questions';
import type { WordEntry } from '../../games/imposter/data/words';
import type { Instruction } from '../../games/pass-the-bomb/data/content';
import { TASTES, fallbacks, dynamicOptions, instructions as BUILTIN_INSTRUCTIONS } from '../../games/pass-the-bomb/data/content';

export const PACK_NAMES = ['quiz', 'mtf', 'timer', 'imposter', 'bomb'] as const;
export type PackName = (typeof PACK_NAMES)[number];

export type QuizPack = { add: QuizQuestion[]; retire: string[] };
export type MtfPack = { situations: MtfQuestion[]; draw: MtfQuestion[]; retire: string[] };
export type TimerFact = { label: string; value: number };
export type TimerRiddle = { id: string; d: 'easy' | 'medium' | 'hard'; q: string; a: number };
export type TimerPack = { facts: TimerFact[]; riddles: TimerRiddle[]; retire: string[] };
export type ImposterPack = { india: WordEntry[]; world: WordEntry[]; retire: string[] };
export type BombPack = { add: Instruction[]; retire: string[] };
export type PackOf = { quiz: QuizPack; mtf: MtfPack; timer: TimerPack; imposter: ImposterPack; bomb: BombPack };

export type Checked<T> = { pack: T; problems: string[] };

// ── small helpers ────────────────────────────────────────────────────
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const ID = /^[A-Za-z0-9_.:-]{1,48}$/;
const okId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ids = (v: unknown): string[] => list(v).filter(okId);
const strings = (v: unknown, max: number): string[] | null => {
    if (!Array.isArray(v) || !v.every((s) => str(s, max))) return null;
    return (v as string[]).map((s) => s.trim());
};
const uniqueBy = <T>(items: T[], key: (t: T) => string, problems: string[], what: string): T[] => {
    const seen = new Set<string>();
    return items.filter((t) => {
        const k = key(t);
        if (seen.has(k)) {
            problems.push(`${what} ${k}: listed twice, kept the first`);
            return false;
        }
        seen.add(k);
        return true;
    });
};
const each = <T>(raw: unknown, what: string, problems: string[], check: (v: Record<string, unknown>) => T | string): T[] => {
    const out: T[] = [];
    list(raw).forEach((v, i) => {
        const r = isObj(v) ? check(v) : 'not an object';
        if (typeof r === 'string') problems.push(`${what} #${i + 1}${isObj(v) && typeof v.id === 'string' ? ` (${v.id})` : ''}: ${r}`);
        else out.push(r);
    });
    return out;
};

// ── 🧠 Quiz Board ─────────────────────────────────────────────────────
const QUIZ_TOKEN = /\[[A-Z_]+\]/g;
export const checkQuizPack = (raw: unknown): Checked<QuizPack> => {
    const problems: string[] = [];
    const r = isObj(raw) ? raw : {};
    const add = each<QuizQuestion>(r.add, 'quiz', problems, (q) => {
        if (!okId(q.id)) return 'id: letters, digits, - _ . : only';
        if (typeof q.category !== 'string' || !(q.category in QUIZ_CATEGORIES)) return `unknown category '${String(q.category)}'`;
        if (!['easy', 'medium', 'hard'].includes(q.difficulty as string)) return "difficulty must be 'easy', 'medium' or 'hard'";
        if (q.level !== undefined && !(q.difficulty === 'hard' && (q.level === 5 || q.level === 6)))
            return 'level is only for hard questions: 5 or 6';
        if (!str(q.prompt, 300)) return 'prompt missing or longer than 300';
        const unknown = ((q.prompt as string).match(QUIZ_TOKEN) ?? []).filter((t) => !promptPlaceholders[t]);
        if (unknown.length) return `unknown token(s) ${unknown.join(', ')}`;
        const correct = strings(q.correctPool, 80);
        const wrong = strings(q.wrongPool, 80);
        if (!correct || correct.length < 1) return 'correctPool needs at least 1 answer';
        if (!wrong || wrong.length < 3) return 'wrongPool needs at least 3 answers';
        const low = new Set(wrong.map((w) => w.toLowerCase()));
        if (correct.some((c) => low.has(c.toLowerCase()))) return 'an answer is in both pools';
        return {
            id: q.id,
            category: q.category as QuizCategory,
            difficulty: q.difficulty as QuizDifficulty,
            ...(q.level !== undefined ? { level: q.level as QuizLevel } : {}),
            ...(q.optionsOnly === true ? { optionsOnly: true } : {}),
            prompt: (q.prompt as string).trim(),
            correctPool: correct,
            wrongPool: wrong,
        };
    });
    return { pack: { add: uniqueBy(add, (q) => q.id, problems, 'quiz'), retire: ids(r.retire) }, problems };
};

// ── ✏️ Match the Following ─────────────────────────────────────────────
const spiceOk = (v: unknown): v is 1 | 2 | 3 => v === 1 || v === 2 || v === 3;
export const checkMtfPack = (raw: unknown): Checked<MtfPack> => {
    const problems: string[] = [];
    const r = isObj(raw) ? raw : {};
    const situations = each<MtfQuestion>(r.situations, 'situation', problems, (q) => {
        if (!okId(q.id)) return 'id: letters, digits, - _ . : only';
        if (!spiceOk(q.spice)) return 'spice must be 1, 2 or 3';
        if (!str(q.text, 200)) return 'text missing or longer than 200';
        const presets = strings(q.presets, 50);
        if (!presets || presets.length !== 4) return 'needs exactly 4 presets, each up to 50 characters';
        if (new Set(presets.map((p) => p.toLowerCase())).size !== 4) return 'two presets are the same';
        return { id: q.id, spice: q.spice, text: (q.text as string).trim(), presets: presets as [string, string, string, string], ...(q.tricky === true ? { tricky: true } : {}) };
    });
    const draw = each<MtfQuestion>(r.draw, 'draw prompt', problems, (q) => {
        if (!okId(q.id)) return 'id: letters, digits, - _ . : only';
        if (!spiceOk(q.spice)) return 'spice must be 1, 2 or 3';
        if (!str(q.text, 120)) return 'text missing or longer than 120';
        return { id: q.id, spice: q.spice, text: (q.text as string).trim(), presets: [], ...(q.tricky === true ? { tricky: true } : {}) };
    });
    return {
        pack: {
            situations: uniqueBy(situations, (q) => q.id, problems, 'situation'),
            draw: uniqueBy(draw, (q) => q.id, problems, 'draw prompt'),
            retire: ids(r.retire),
        },
        problems,
    };
};

// ── ⏱️ Stop the Timer ──────────────────────────────────────────────────
export const TIMER_MIN = 3;
export const TIMER_MAX = 30;
export const checkTimerPack = (raw: unknown): Checked<TimerPack> => {
    const problems: string[] = [];
    const r = isObj(raw) ? raw : {};
    const facts = each<TimerFact>(r.facts, 'fact', problems, (f) => {
        if (!str(f.label, 80)) return 'label missing or longer than 80';
        if (typeof f.value !== 'number' || !Number.isInteger(f.value) || f.value < 1 || f.value > 30)
            return 'value must be a whole number from 1 to 30';
        return { label: (f.label as string).trim(), value: f.value };
    });
    const riddles = each<TimerRiddle>(r.riddles, 'riddle', problems, (q) => {
        if (!okId(q.id)) return 'id: letters, digits, - _ . : only';
        if (!['easy', 'medium', 'hard'].includes(q.d as string)) return "d must be 'easy', 'medium' or 'hard'";
        if (!str(q.q, 160)) return 'q missing or longer than 160';
        if (typeof q.a !== 'number' || !Number.isInteger(q.a) || q.a < TIMER_MIN || q.a > TIMER_MAX)
            return `a must be a whole number from ${TIMER_MIN} to ${TIMER_MAX} (it's a number of seconds)`;
        return { id: q.id, d: q.d as TimerRiddle['d'], q: (q.q as string).trim(), a: q.a };
    });
    return {
        pack: {
            facts: uniqueBy(facts, (f) => f.label.toLowerCase(), problems, 'fact'),
            riddles: uniqueBy(riddles, (q) => q.id, problems, 'riddle'),
            retire: ids(r.retire),
        },
        problems,
    };
};

// ── 🕵️ Imposter ────────────────────────────────────────────────────────
// A hint must not give away the word (or any real part of it).
export const hintLeaks = (hint: string, word: string): boolean => {
    const h = hint.toLowerCase();
    const parts = word.toLowerCase().split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !['the', 'and', 'for'].includes(p));
    return h.includes(word.toLowerCase()) || parts.some((p) => h.includes(p));
};
const checkWords = (raw: unknown, what: string, problems: string[]): WordEntry[] => {
    const words = each<WordEntry>(raw, what, problems, (w) => {
        if (!str(w.word, 40)) return 'word missing or longer than 40';
        if (!str(w.category, 40)) return 'category missing or longer than 40';
        if (w.hint !== undefined && !str(w.hint, 120)) return 'hint longer than 120';
        if (typeof w.hint === 'string' && hintLeaks(w.hint, w.word as string)) return `hint gives away "${w.word as string}"`;
        return { word: (w.word as string).trim(), category: (w.category as string).trim(), ...(typeof w.hint === 'string' ? { hint: w.hint.trim() } : {}) };
    });
    return uniqueBy(words, (w) => w.word.toLowerCase(), problems, what);
};
export const checkImposterPack = (raw: unknown): Checked<ImposterPack> => {
    const problems: string[] = [];
    const r = isObj(raw) ? raw : {};
    return {
        pack: {
            india: checkWords(r.india, 'India word', problems),
            world: checkWords(r.world, 'world word', problems),
            retire: list(r.retire).filter((w): w is string => str(w, 40)).map((w) => w.trim()),
        },
        problems,
    };
};

// ── 💣 Pass the Bomb ────────────────────────────────────────────────────
// New instructions may only use the [TOKENS] the game already knows how to fill.
const BOMB_TOKEN = /\[[A-Z_]+\]/g;
// Every token the game can fill: the word lists, the group's topic, a player's name.
const KNOWN_BOMB_TOKENS = new Set([
    ...BUILTIN_INSTRUCTIONS.flatMap((i) => i.text.match(BOMB_TOKEN) ?? []),
    ...Object.keys(dynamicOptions),
    '[TOPIC]',
    '[TOPIC_THING]',
    '[PLAYER]',
]);
const CATEGORIES = ['observation', 'social', 'judgement', 'memory', 'chaos'];
const KINDS = ['vote', 'race', 'choice', 'dare', 'confess', 'story', 'taste', 'wholesome', 'revenge'];
const NEEDS = ['knows', 'close', 'names', 'notCouples'];
export const checkBombPack = (raw: unknown): Checked<BombPack> => {
    const problems: string[] = [];
    const r = isObj(raw) ? raw : {};
    const add = each<Instruction>(r.add, 'instruction', problems, (i) => {
        if (!okId(i.id)) return 'id: letters, digits, - _ . : only';
        if (!str(i.text, 200)) return 'text missing or longer than 200';
        const unknown = ((i.text as string).match(BOMB_TOKEN) ?? []).filter((t) => !KNOWN_BOMB_TOKENS.has(t));
        if (unknown.length) return `unknown token(s) ${unknown.join(', ')}`;
        if (!CATEGORIES.includes(i.category as string)) return `category must be one of ${CATEGORIES.join(', ')}`;
        if (i.kind !== undefined && !KINDS.includes(i.kind as string)) return `kind must be one of ${KINDS.join(', ')}`;
        if (i.spice !== undefined && i.spice !== 'cheeky' && i.spice !== 'savage') return "spice must be 'cheeky' or 'savage'";
        if (i.needs !== undefined && !(Array.isArray(i.needs) && i.needs.every((n) => NEEDS.includes(n as string)))) return `needs: only ${NEEDS.join(', ')}`;
        if (i.tastes !== undefined && !(Array.isArray(i.tastes) && i.tastes.every((t) => typeof t === 'string' && t in TASTES))) return `tastes: only ${Object.keys(TASTES).join(', ')}`;
        if (i.fallback !== undefined && !(typeof i.fallback === 'string' && i.fallback in fallbacks)) return 'unknown fallback';
        return {
            id: i.id,
            text: (i.text as string).trim(),
            category: i.category as Instruction['category'],
            ...(i.kind ? { kind: i.kind as Instruction['kind'] } : {}),
            ...(i.spice ? { spice: i.spice as Instruction['spice'] } : {}),
            ...(i.needs ? { needs: i.needs as Instruction['needs'] } : {}),
            ...(i.tastes ? { tastes: i.tastes as Instruction['tastes'] } : {}),
            ...(i.fallback ? { fallback: i.fallback as Instruction['fallback'] } : {}),
        };
    });
    return { pack: { add: uniqueBy(add, (i) => i.id, problems, 'instruction'), retire: ids(r.retire) }, problems };
};

export const CHECKS: { [K in PackName]: (raw: unknown) => Checked<PackOf[K]> } = {
    quiz: checkQuizPack,
    mtf: checkMtfPack,
    timer: checkTimerPack,
    imposter: checkImposterPack,
    bomb: checkBombPack,
};

// How many usable items a pack holds (for the publish tool's summary).
export const packSize = (name: PackName, p: PackOf[PackName]): number => {
    switch (name) {
        case 'quiz': return (p as QuizPack).add.length;
        case 'mtf': return (p as MtfPack).situations.length + (p as MtfPack).draw.length;
        case 'timer': return (p as TimerPack).facts.length + (p as TimerPack).riddles.length;
        case 'imposter': return (p as ImposterPack).india.length + (p as ImposterPack).world.length;
        case 'bomb': return (p as BombPack).add.length;
    }
};

export { mergeById } from './merge';
