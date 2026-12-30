// ── GHOST CHALLENGE (tournament) ──────────────────────────────────
// Triggered when the holder cuts the wrong wire and one or more ghosts
// bet on the right one. The wire-cutter defends; the winning ghosts
// challenge. Last one standing wins the life — nobody loses a life in
// here: a ghost who wins comes back; the wire-cutter who wins gets back
// the life the bomb took.
//
// Two ways to play it, chosen by the challenging ghosts on the intro card
// (majority wins; a tie or no votes is a coin flip):
//   • 'quiz'       — everyone answers the same question at once; the worst
//                    answer is out each round.
//   • 'hot-potato' — one fuse at a time, passed in a fixed order shuffled
//                    fresh every fuse (see hotPotatoDuel.ts); whoever's
//                    holding it when it blows is out.

import { doc, updateDoc, deleteField, runTransaction } from 'firebase/firestore';
import { scoreFields } from '../../../../shared/firebase/groups';
import { db } from '../../../../shared/firebase/config';
import { BombGameState, ActiveQuiz } from '../../../../shared/types';
import { getRandomQuestion, generateQuizInstance, TIMER_QUIZ } from '../../data/quizQuestions';
import { applyLifeGain, ROUND_WIN_SCORE } from './bombHelpers';
import { buildHotPotatoStart, hotPotatoResetFields } from './hotPotatoDuel';

export type TournamentMode = 'quiz' | 'hot-potato';

const VOTE_WINDOW_MS = 12000; // intro card + mode vote, at most
const INTRO_MIN_MS = 3500;    // even if everyone votes instantly, time to read the card
const BETWEEN_MS = 2500;      // "X is out!" beat between quiz questions
const QUESTION_WINDOW_MS = 8000; // same post-first-answer window as the other quiz modes
const MAX_USED_QUIZ_QUESTIONS = 40;
// Nobody has answered for this long → resolve anyway (pickLoser picks a
// random non-answerer), so a quiz round can never hang forever.
export const QUESTION_HARD_CAP_MS = 45000;

const buildQuestion = (usedQuizQuestions: string[]) => {
    const question = getRandomQuestion(usedQuizQuestions, TIMER_QUIZ);
    const instance = generateQuizInstance(question);
    const activeQuiz: ActiveQuiz = {
        question: instance,
        startedAt: Date.now(),
        durationMs: QUESTION_WINDOW_MS,
        answers: {},
        resolved: false,
        mode: 'ghost-tournament',
        chainNext: false,
    };
    return { activeQuiz, usedQuestionId: question.id };
};

// Who goes out this question? Exactly one player, worst performance first:
//   1. anyone who didn't answer (random among them if several)
//   2. otherwise the slowest WRONG answer
//   3. otherwise (everyone correct) the slowest correct answer
// Always eliminates someone, so the tournament can never stall.
const pickLoser = (quiz: ActiveQuiz, poolIds: string[]): string | null => {
    if (poolIds.length === 0) return null;

    const entries = poolIds.map((id) => {
        const answer = quiz.answers[id];
        if (!answer) return { id, tier: 2, ts: 0 };
        const correct = !!quiz.question.options[answer.optionIndex]?.correct;
        return { id, tier: correct ? 0 : 1, ts: answer.timestamp };
    });

    const worstTier = Math.max(...entries.map((e) => e.tier));
    const worst = entries.filter((e) => e.tier === worstTier);

    if (worstTier === 2) {
        return worst[Math.floor(Math.random() * worst.length)].id;
    }
    return worst.sort((a, b) => b.ts - a.ts)[0].id; // latest answer = slowest
};

// The challengers are everyone except the wire-cutter.
export const tournamentChallengers = (t: {
    contenderIds: string[];
    wireCutterId: string;
}): string[] => t.contenderIds.filter((id) => id !== t.wireCutterId);

// The quiz mode is gone (it punished whoever had the least GK, the same
// people every time): every ghost challenge is a hot potato now. The
// intro's vote is just everyone saying they're ready.
const decideMode = (_votes: Record<string, TournamentMode>): TournamentMode => 'hot-potato';

const introFields = (now: number) => ({
    stage: 'intro',
    modeVotes: {},
    introMinUntil: now + INTRO_MIN_MS,
    nextStageAt: now + VOTE_WINDOW_MS,
});

// Host taps the button on the explosion screen: turns the pending
// contenders (written by resolvePanicOutcome) into a live tournament.
export const beginGhostTournament = async (groupId: string): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    try {
        await runTransaction(db, async (transaction) => {
            const snap = await transaction.get(groupRef);
            if (!snap.exists()) return;
            const gameState = snap.data().gameState as BombGameState;
            const pending = gameState.pendingGhostTournament;
            if (!pending || gameState.ghostTournament) return;

            const contenderIds = Array.from(
                new Set([pending.wireCutterId, ...pending.ghostIds])
            );

            if (contenderIds.length < 2) {
                transaction.update(groupRef, {
                    'gameState.phase': 'replay',
                    'gameState.pendingGhostTournament': deleteField(),
                });
                return;
            }

            transaction.update(groupRef, {
                'gameState.phase': 'ghost-tournament',
                'gameState.ghostTournament': {
                    ...introFields(Date.now()),
                    wireCutterId: pending.wireCutterId,
                    contenderIds,
                    poolIds: contenderIds,
                    eliminatedIds: [],
                },
                'gameState.pendingGhostTournament': deleteField(),
                'gameState.activeQuiz': deleteField(),
            });
        });
    } catch {
        // transient contention — the host can just tap again
    }
};

// A challenger picks (or changes) their vote on the intro card.
export const voteTournamentMode = async (
    groupId: string,
    playerId: string,
    mode: TournamentMode
): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    try {
        await runTransaction(db, async (transaction) => {
            const snap = await transaction.get(groupRef);
            if (!snap.exists()) return;
            const gameState = snap.data().gameState as BombGameState;
            const t = gameState.ghostTournament;
            if (gameState.phase !== 'ghost-tournament' || !t || t.stage !== 'intro') return;
            if (!tournamentChallengers(t).includes(playerId)) return; // cutter / spectators don't vote

            transaction.update(groupRef, {
                [`gameState.ghostTournament.modeVotes.${playerId}`]: mode,
            });
        });
    } catch {
        // the player can just tap again
    }
};

// Moves the tournament on:
//   intro   → once every challenger has voted (after the minimum read time),
//             or when the vote window runs out — locks in the mode.
//   between → once the "X is out!" beat is over.
// Starts a quiz question or a fresh hot potato fuse depending on the mode.
// Guarded and idempotent — the host calls it on time and any other phone
// may call it as a backup.
export const advanceTournamentStage = async (groupId: string): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    try {
        await runTransaction(db, async (transaction) => {
            const snap = await transaction.get(groupRef);
            if (!snap.exists()) return;
            const gameState = snap.data().gameState as BombGameState;
            const t = gameState.ghostTournament;
            if (gameState.phase !== 'ghost-tournament' || !t) return;
            const now = Date.now();

            let mode: TournamentMode;
            if (t.stage === 'intro') {
                const votes = (t.modeVotes ?? {}) as Record<string, TournamentMode>;
                const allVoted = tournamentChallengers(t).every((id) => !!votes[id]);
                if (now < (t.introMinUntil ?? 0)) return;
                if (!allVoted && t.nextStageAt && now < t.nextStageAt) return;
                mode = decideMode(votes);
            } else if (t.stage === 'between') {
                if (t.nextStageAt && now < t.nextStageAt) return;
                mode = 'hot-potato'; // (an older game mid-quiz switches over too)
            } else {
                return;
            }

            // Firestore rejects undefined and nested deleteField(), so the
            // stage-only keys are stripped out rather than blanked.
            const {
                nextStageAt: _n,
                lastEliminatedId: _l,
                introMinUntil: _i,
                lastDudId: _d,
                lastDudLine: _dl,
                ...rest
            } = t;

            if (mode === 'hot-potato') {
                transaction.update(groupRef, {
                    'gameState.ghostTournament': { ...rest, mode, stage: 'fuse' },
                    'gameState.activeQuiz': deleteField(),
                    ...buildHotPotatoStart({
                        now,
                        players: t.poolIds, // shuffled into a fresh pass order
                        context: 'tournament',
                    }),
                });
                return;
            }

            const { activeQuiz, usedQuestionId } = buildQuestion(
                gameState.usedQuizQuestions ?? []
            );
            transaction.update(groupRef, {
                'gameState.ghostTournament': { ...rest, mode, stage: 'question' },
                'gameState.activeQuiz': activeQuiz,
                'gameState.usedQuizQuestions': [
                    ...(gameState.usedQuizQuestions ?? []),
                    usedQuestionId,
                ].slice(-MAX_USED_QUIZ_QUESTIONS),
            });
        });
    } catch {
        // transient contention — the next tick retries
    }
};

// Quiz mode: eliminates one player for the question identified by
// expectedStartedAt. The transaction re-checks the stage and the question,
// so a double call can never eliminate two people.
export const resolveTournamentQuestion = async (
    groupId: string,
    expectedStartedAt: number
): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    try {
        await runTransaction(db, async (transaction) => {
            const snap = await transaction.get(groupRef);
            if (!snap.exists()) return;
            const gameState = snap.data().gameState as BombGameState;
            const t = gameState.ghostTournament;
            const quiz = gameState.activeQuiz;
            if (!t || t.stage !== 'question') return;
            if (!quiz || quiz.startedAt !== expectedStartedAt) return;

            const loserId = pickLoser(quiz, t.poolIds);
            if (!loserId) return;

            const poolIds = t.poolIds.filter((id) => id !== loserId);
            const eliminatedIds = [...t.eliminatedIds, loserId];

            if (poolIds.length > 1) {
                transaction.update(groupRef, {
                    'gameState.ghostTournament': {
                        ...t,
                        stage: 'between',
                        poolIds,
                        eliminatedIds,
                        lastEliminatedId: loserId,
                        nextStageAt: Date.now() + BETWEEN_MS,
                    },
                    'gameState.activeQuiz': deleteField(),
                });
                return;
            }

            // One left — that's the winner.
            const winnerId = poolIds[0];
            const updates: Record<string, unknown> = {
                'gameState.ghostTournament': {
                    ...t,
                    stage: 'result',
                    poolIds,
                    eliminatedIds,
                    lastEliminatedId: loserId,
                    winnerId,
                },
                'gameState.activeQuiz': deleteField(),
            };

            if (!t.debug) {
                // Whoever wins gets the disputed life: a ghost comes back
                // with one; the wire-cutter gets back the life the bomb took
                // (and un-ghosts if it was their last).
                applyLifeGain(updates, gameState, winnerId);
                // 🏆 No leaderboard points per round: the game pays once, by place.
            }

            transaction.update(groupRef, updates);
        });
    } catch {
        // transient contention — the next tick retries
    }
};

// Host taps Continue on the result card.
export const closeGhostTournament = async (groupId: string): Promise<void> => {
    const groupRef = doc(db, 'groups', groupId);
    await updateDoc(groupRef, {
        'gameState.phase': 'replay',
        'gameState.ghostTournament': deleteField(),
        'gameState.pendingGhostTournament': deleteField(),
        'gameState.activeQuiz': deleteField(),
        ...hotPotatoResetFields(),
    });
};