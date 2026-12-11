// 🌐 The online bank's Imposter pack (see shared/content). The word lists
// are refilled in place: built-in words, minus retired ones, with fixes
// (same word) and new words added.
import { wordBank, worldWordBank, type WordEntry } from './words';
import { mergeById } from '../../../shared/content/merge';

const BUILTIN_INDIA = [...wordBank];
const BUILTIN_WORLD = [...worldWordBank];
const key = (w: WordEntry) => w.word.toLowerCase();

export const applyImposterPack = (pack: { india: WordEntry[]; world: WordEntry[]; retire: string[] }): void => {
    const retire = pack.retire.map((w) => w.toLowerCase());
    wordBank.splice(0, wordBank.length, ...mergeById(BUILTIN_INDIA, pack.india, retire, key));
    worldWordBank.splice(0, worldWordBank.length, ...mergeById(BUILTIN_WORLD, pack.world, retire, key));
};
