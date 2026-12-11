// 🌐 The online bank's Pass the Bomb pack (see shared/content). The
// instruction list is refilled in place: built-in ones, minus retired,
// with fixes (same id) and new ones added.
import { instructions, type Instruction } from './content';
import { mergeById } from '../../../shared/content/merge';

const BUILTIN = [...instructions];

export const applyBombPack = (pack: { add: Instruction[]; retire: string[] }): void => {
    instructions.splice(0, instructions.length, ...mergeById(BUILTIN, pack.add, pack.retire, (i) => i.id));
};
