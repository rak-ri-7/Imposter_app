// src/games/money-laundromat/logic/board.ts
// The board is built from Quiz Board's question bank and rows, so the two
// games share questions (and the group's "seen" list, so they don't repeat).
import type { MlAnswerMode, MlCurrent, MlTile, QuizBoardSize } from '../../../shared/types';
import type { QuizCategory } from '../../../shared/quiz';
import { quizTurnOf } from '../../../shared/quiz';
import {
    BOARD_SIZES,
    buildBoard as buildQuizBoard,
    findQuestion,
    instanceForTile,
    randomCategories,
    replacementQuestionId,
} from '../../quiz-board/logic/board';

export { BOARD_SIZES, randomCategories };

// Spoken answers skip "which of these…" questions, which need the options.
const bankMode = (m: MlAnswerMode): 'options' | 'buzzer' => (m === 'options' ? 'options' : 'buzzer');

export const buildBoard = (categories: QuizCategory[], seenIds: string[], size: QuizBoardSize, answerMode: MlAnswerMode): MlTile[] =>
    buildQuizBoard(categories, seenIds, size, bankMode(answerMode)).map((t) => ({
        category: t.category,
        level: t.level,
        value: t.value,
        questionId: t.questionId,
        used: false,
    }));

// The question shown for a machine (options shuffled, one correct). If this
// phone doesn't have the question (the board was built on a phone with a
// newer online pack), an equivalent one from the same row is used instead.
export const questionForTile = (
    tiles: MlTile[],
    tileIndex: number,
    seenIds: string[],
    size: QuizBoardSize,
    answerMode: MlAnswerMode,
    turns?: Record<string, number>,
): Pick<MlCurrent, 'questionId' | 'prompt' | 'options' | 'answer' | 'alsoAccepted'> | null => {
    let tile = tiles[tileIndex];
    if (!tile) return null;
    const asQuiz = tiles.map((t) => ({ ...t, used: t.used }));
    if (!findQuestion(tile.questionId)) {
        const swap = replacementQuestionId(asQuiz, tileIndex, seenIds, size, bankMode(answerMode));
        if (!swap) return null;
        tile = { ...tile, questionId: swap };
    }
    const inst = instanceForTile(tile, tileIndex, quizTurnOf(turns, tile.questionId));
    return {
        questionId: inst.questionId,
        prompt: inst.prompt,
        options: inst.options,
        answer: inst.answer,
        ...(inst.alsoAccepted?.length ? { alsoAccepted: inst.alsoAccepted } : {}),
    };
};
