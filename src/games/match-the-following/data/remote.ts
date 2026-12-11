// 🌐 The online bank's Match the Following pack (see shared/content).
// The game reads QUESTIONS and DRAW_PROMPTS directly, so they're refilled
// in place: built-in ones, minus retired, with fixes and new ones added.
import { QUESTIONS, type MtfQuestion } from './questions';
import { DRAW_PROMPTS } from './drawPrompts';
import { mergeById } from '../../../shared/content/merge';

const BUILTIN_SITUATIONS = [...QUESTIONS];
const BUILTIN_DRAW = [...DRAW_PROMPTS];

export const applyMtfPack = (pack: { situations: MtfQuestion[]; draw: MtfQuestion[]; retire: string[] }): void => {
    QUESTIONS.splice(0, QUESTIONS.length, ...mergeById(BUILTIN_SITUATIONS, pack.situations, pack.retire, (q) => q.id));
    DRAW_PROMPTS.splice(0, DRAW_PROMPTS.length, ...mergeById(BUILTIN_DRAW, pack.draw, pack.retire, (q) => q.id));
};
