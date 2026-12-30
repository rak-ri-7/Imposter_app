import { doc, updateDoc, runTransaction } from "firebase/firestore";
import { db } from "../../../shared/firebase/config";
import { Group, ImposterGameState, ImposterSettings } from "../../../shared/types";
import { returnToMenu, scoreFields } from "../../../shared/firebase/groups";
import { DEFAULT_ROUNDS, isLastRound, matchOf, matchStandings, newMatch, withRound } from "./match";
import { resultFields } from "../../../shared/records/store";
import { pickRandomWordEntry, getHint, findWordEntry } from '../data/words';

const pickImposters = (playerIds: string[], count: number): string[] => {
  const shuffled = [...playerIds].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
};

// const pickRandomWord = (): string => {
//   const allWords = Object.values(words).flat();
//   return allWords[Math.floor(Math.random() * allWords.length)];
// };


export const startGame = async (
  group: Group,
  settings: ImposterSettings
): Promise<void> => {
  const groupRef = doc(db, 'groups', group.id);
  const entry = pickRandomWordEntry([], settings.wordSet ?? 'india');
  const imposterIds = pickImposters(
    group.players.map((p) => p.id),
    settings.imposterCount
  );

  const gameState: ImposterGameState = {
    word: entry.word,
    category: entry.category,
    imposterIds,
    votes: {},
    currentTurn: 0,
    settings,
    votingRound: 1,
    eliminatedPlayers: [],
    hintUsed: false,
    // 🏆 A match of rounds: the leaderboard is paid once, at the end.
    match: newMatch(settings.rounds ?? DEFAULT_ROUNDS, entry.word),
  };


  await updateDoc(groupRef, {
    status: "reveal",
    gameState,
  });
};

export const beginDescribeRound = async (groupId: string): Promise<void> => {
  const groupRef = doc(db, 'groups', groupId);
  await updateDoc(groupRef, {
    status: 'describe',
    'gameState.currentTurn': 0,
    'gameState.hintUsed': false,
  });
};

export const nextTurn = async (
  groupId: string,
  nextTurn: number
): Promise<void> => {
  const groupRef = doc(db, 'groups', groupId);
  await updateDoc(groupRef, {
    'gameState.currentTurn': nextTurn,
    'gameState.hintUsed': false,
    status: 'describe',
  });
};

export const useHint = async (
  groupId: string,
  word: string,
  category: string,
  wordSet: 'india' | 'world' = 'india'
): Promise<string> => {
  const groupRef = doc(db, 'groups', groupId);
  // The game only stores the word and category, so the clue comes from the
  // word bank. Never pass the word itself in as the hint.
  const hintText = getHint(findWordEntry(word, wordSet) ?? { word, category });
  await updateDoc(groupRef, {
    'gameState.hintUsed': true,
    'gameState.currentHint': hintText,
  });
  return hintText;
};

// ── PLAYER DROPPED OUT ───────────────────────────────────────────
// While a player is offline every phone waits (see ImposterFlowScreen).
// The host can carry on without them; `lastSeen` is each one's last
// check-in, so the choice lapses as soon as they check in again.
export const continueWithoutAwayImposter = async (
  groupId: string,
  requesterId: string,
  lastSeen: Record<string, number>
): Promise<void> => {
  const groupRef = doc(db, 'groups', groupId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(groupRef);
    if (!snap.exists() || (snap.data() as Group).hostId !== requesterId) return;
    const updates: Record<string, unknown> = {};
    for (const [id, ms] of Object.entries(lastSeen)) {
      updates[`gameState.awayIgnored.${id}`] = ms;
    }
    if (Object.keys(updates).length > 0) tx.update(groupRef, updates);
  });
};

export const startVoting = async (groupId: string): Promise<void> => {
  const groupRef = doc(db, 'groups', groupId);
  await updateDoc(groupRef, {
    status: 'vote',
    'gameState.votes': {},
  });
};

export const submitVote = async (
  groupId: string,
  voterId: string,
  suspectId: string
): Promise<void> => {
  const groupRef = doc(db, 'groups', groupId);
  await updateDoc(groupRef, {
    [`gameState.votes.${voterId}`]: suspectId,
  });
}


export const calculateMostVoted = (
  votes: Record<string, string>,
  eligiblePlayerIds: string[]
): string => {
  const voteCounts: Record<string, number> = {};
  Object.values(votes).forEach((id) => {
    if (eligiblePlayerIds.includes(id)) {
      voteCounts[id] = (voteCounts[id] || 0) + 1;
    }
  });
  return Object.entries(voteCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
};

export const eliminatePlayer = async (
  groupId: string,
  playerId: string,
  currentEliminated: string[],
  nextVotingRound: number,
  totalImposterCount: number
): Promise<void> => {
  const groupRef = doc(db, 'groups', groupId);
  const newEliminated = [...currentEliminated, playerId];

  if (nextVotingRound > totalImposterCount) {
    await updateDoc(groupRef, {
      'gameState.eliminatedPlayers': newEliminated,
      status: 'result',
    });
  } else {
    await updateDoc(groupRef, {
      'gameState.eliminatedPlayers': newEliminated,
      'gameState.votingRound': nextVotingRound,
      'gameState.votes': {},
      status: 'vote',
    });
  }
};

export const imposterGuess = async (
  groupId: string,
  guess: string,
  actualWord: string
): Promise<boolean> => {
  const correct =
    guess.trim().toLowerCase() === actualWord.trim().toLowerCase();
  const groupRef = doc(db, 'groups', groupId);
  await updateDoc(groupRef, {
    status: 'result',
    'gameState.imposterGuess': guess,
    'gameState.imposterGuessCorrect': correct,
  });
  return correct;
};



// ── MATCH: next round, and the end ─────────────────────────────────
// Counts this round's match points and deals a fresh round (new word, new
// imposters, same settings). Only the first call while on the result
// screen gets through.
export const nextImposterRound = async (groupId: string): Promise<void> => {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, "groups", groupId);
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data() as Group;
    const gs = data.gameState as ImposterGameState;
    if (data.status !== "result" || !gs?.imposterIds) return;
    const m0 = matchOf(gs);
    if (isLastRound(m0)) return; // the host finishes the match instead
    const ids = data.players.map((p) => p.id);
    const counted = withRound(gs, ids);
    const entry = pickRandomWordEntry(counted.usedWords, gs.settings.wordSet ?? "india");
    const next: ImposterGameState = {
      word: entry.word,
      category: entry.category,
      imposterIds: pickImposters(ids, Math.min(gs.settings.imposterCount, Math.max(1, Math.floor(ids.length / 3)))),
      votes: {},
      currentTurn: 0,
      settings: gs.settings,
      votingRound: 1,
      eliminatedPlayers: [],
      hintUsed: false,
      match: { ...counted, round: counted.round + 1, usedWords: [...counted.usedWords, entry.word].slice(-60) },
    };
    tx.update(ref, { status: "reveal", gameState: next });
  });
};

// Ends the match: counts the round on screen, pays the leaderboard once by
// place on match points (10 / 5 / 2; ended before the last round = the
// leader only), writes the one result for records, then back to the menu.
export const finishImposterMatch = async (group: Group): Promise<void> => {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, "groups", group.id);
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data() as Group;
    const gs = data.gameState as ImposterGameState;
    if (!gs?.imposterIds || gs.leaderboardPaid) return;
    const ids = data.players.map((p) => p.id);
    // On the result screen the round is over and counts; ended mid-round, it doesn't.
    const m = data.status === "result" ? withRound(gs, ids) : matchOf(gs);
    const full = data.status === "result" && isLastRound(m);
    const rows = matchStandings(m, ids, full);
    const updates: Record<string, unknown> = { "gameState.leaderboardPaid": true, "gameState.match": m };
    for (const r of rows) if (r.points > 0) Object.assign(updates, scoreFields("imposter", r.id, r.points));
    // 🏆 For records: the match, placed on match points, with what each
    // player did added up over its rounds.
    if ((m.counted ?? 0) > 0) {
      Object.assign(
        updates,
        resultFields(
          "imposter",
          rows.map((r) => ({ id: r.id, score: r.total, rank: r.rank, counts: m.counts[r.id] ?? {} })),
          data.players,
        ),
      );
    }
    tx.update(ref, updates);
  });
  await returnToMenu(group.id, {
    currentPlayers: group.players,
    benchedPlayers: group.benchedPlayers ?? [],
  });
};

// Older name, kept so nothing that still calls it breaks.
export const awardPointsAndReturnToMenu = finishImposterMatch;
