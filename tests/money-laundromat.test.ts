// 🧺 Money Laundromat rules: bidding both ways, answering in line, unsold,
// black and white money, picking order, the end.
import * as R from '../src/games/money-laundromat/logic/rules';
import { buildBoard, questionForTile, randomCategories } from '../src/games/money-laundromat/logic/board';
import { findQuestion } from '../src/games/quiz-board/logic/board';
import { needsOptions } from '../src/shared/quiz';
import type { MlGameState, MlMode, MlTile } from '../src/shared/types';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));

const tiles = (): MlTile[] =>
  [1000, 3000].flatMap((value, r) => ['science', 'sports'].map((category) => ({ category: category as any, level: r + 1, value, questionId: `q${r}${category}`, used: false })));
const q = {
  questionId: 'q', prompt: 'Which planet has the shortest day?', answer: 'Jupiter',
  options: [{ text: 'Mars', correct: false }, { text: 'Saturn', correct: false }, { text: 'Jupiter', correct: true }, { text: 'Neptune', correct: false }],
};
const game = (mode: MlMode, answerMode: 'options' | 'spoken' = 'options'): MlGameState =>
  R.newGame({ mode, answerMode, size: 'quick', categories: ['science', 'sports'] as any, tiles: tiles(), order: ['a', 'b', 'c', 'd'], firstPicker: 'a' });
// pick the ₹3,000 machine (index 2) at t = 1000
const open = (mode: MlMode, answerMode: 'options' | 'spoken' = 'options') => R.pickTile(game(mode, answerMode), 'a', false, 2, q, 1000)!;

// ── Start and picking ───────────────────────────────────────────────
{
  const g = game('wash');
  ok(g.black.a === R.BLACK_MONEY_START && g.white.a === 0 && g.phase === 'board', 'wash: everyone starts with ₹50,000 black, no white');
  ok(Object.keys(game('tender').black).length === 0, 'tender: no black money');
  ok(R.pickTile(g, 'b', false, 2, q, 1000) === null, 'only the picker picks');
  ok(R.pickTile(g, 'b', true, 2, q, 1000) !== null, 'the host can pick for them');
  const p = open('wash');
  ok(p.phase === 'bidding' && p.endsAt === 1000 + R.BID_OPEN_MS && p.current!.value === 3000, 'picking opens bidding with the question shown');
  ok(R.pickTile({ ...g, tiles: g.tiles.map((t, i) => (i === 2 ? { ...t, used: true } : t)) }, 'a', false, 2, q, 1000) === null, 'a used machine cannot be picked');
}

// ── Wash Cycle bidding ──────────────────────────────────────────────
{
  let g = open('wash');
  const step = R.stepFor(3000);
  ok(step === 300 && R.capFor(3000) === 6000, 'steps of 10%, cap 2×');
  ok(R.placeBid(g, 'b', 2700, 2000) === null, 'first bid must be at least the machine value');
  ok(R.placeBid(g, 'b', 3100, 2000) === null, 'bids move in whole steps');
  g = R.placeBid(g, 'b', 3000, 2000)!;
  ok(!!g && g.current!.bids.b.amount === 3000, 'first bid at the value');
  ok(R.placeBid(g, 'c', 3000, 2100) === null, 'an equal bid does not beat it');
  ok(R.placeBid(g, 'b', 3300, 2100) === null, 'you cannot raise your own top bid');
  g = R.placeBid(g, 'c', 4500, 3000)!;
  ok(!!g && R.bestBid('wash', g.current!)!.playerId === 'c', 'a jump raise in steps is fine');
  ok(R.jumpFor(3000) === 1500 && R.bidLimits(g, 'd').limit === 6000, 'one raise adds at most half the machine');
  ok(R.placeBid(g, 'd', 6300, 3000) === null, 'a jump bigger than that is refused');
  // past 2×: allowed now, step by step (the phone asks first)
  let over = R.placeBid(g, 'd', 6000, 3000)!;
  ok(!!over && !R.biddingDone(over, 3000), 'a bid at 2× no longer ends bidding');
  over = R.placeBid(over, 'b', 7500, 3100)!;
  ok(!!over && R.bestBid('wash', over.current!)!.amount === 7500, 'raising past 2× works');
  ok(R.bidLimits(over, 'c').limit === 9000, 'and can keep going in jumps of half the machine');
  const rich = { ...over, black: { ...over.black, c: 8000 } };
  ok(R.bidLimits(rich, 'c').limit === 7800, 'up to the black money you have');
  ok(g.endsAt === 1000 + R.BID_OPEN_MS, 'an early bid does not shorten the clock');
  const late = R.placeBid(g, 'd', 4800, 15_000)!;
  ok(late.endsAt === 15_000 + R.BID_BUMP_MS, 'a late bid keeps bidding open 5 s more');
  const veryLate = R.placeBid({ ...g, endsAt: g.current!.hardStopAt }, 'd', 4800, g.current!.hardStopAt - 1000)!;
  ok(veryLate.endsAt === g.current!.hardStopAt, 'never past the hard stop');
  ok(R.placeBid(g, 'd', 4800, g.endsAt!) === null, 'no bids once the clock has run out');
  // budget
  const poor = { ...g, black: { ...g.black, d: 2500 } };
  ok(!R.bidLimits(poor, 'd').canBid && /Not enough/.test(R.bidLimits(poor, 'd').reason!), 'less black money than the machine: cannot bid');
  const tight = { ...g, black: { ...g.black, d: 5000 } };
  ok(R.bidLimits(tight, 'd').limit === 4800 && R.placeBid(tight, 'd', 5100, 3000) === null, 'cannot bid more black money than you have');
  ok(R.bidLimits(g, 'zz').reason === 'Watching this game', 'someone not in the game cannot bid');
}

// ── Early close, line, answering (Wash) ─────────────────────────────
{
  let g = open('wash');
  g = R.placeBid(g, 'b', 3000, 2000)!;
  g = R.placeBid(g, 'c', 3600, 2500)!;
  ok(!R.biddingDone(g, 3000), 'still open while others can bid');
  g = R.passBid(g, 'a', 3000)!; g = R.passBid(g, 'd', 3000)!;
  ok(R.stillBidding(g).join() === 'b', 'b can still raise');
  g = R.passBid(g, 'b', 3100)!;
  ok(R.biddingDone(g, 3200), 'everyone else passed: closes early');
  g = R.closeBidding(g, 3200)!;
  ok(g.phase === 'answering' && g.current!.line!.join() === 'c,b', 'line: highest bid first');
  ok(g.black.c === R.BLACK_MONEY_START - 3600 && g.black.b === R.BLACK_MONEY_START, 'the first in line puts their bid in the wash; the runner-up not yet');
  ok(R.answeringNow(g)!.playerId === 'c' && g.endsAt === 3200 + R.ANSWER_MS, 'c answers, with a clock');
  ok(R.answerOption(g, 'b', 2, 4000) === null, 'only the player in line answers');
  // c misses
  let w = R.answerOption(g, 'c', 1, 4000)!;
  ok(w.phase === 'answering' && R.answeringNow(w)!.playerId === 'b', 'wrong: next in line');
  ok(w.current!.knocked.join() === '1' && R.answerOption(w, 'b', 1, 4100) === null, 'the wrong option is knocked out');
  ok(w.black.c === R.BLACK_MONEY_START - 3600 && w.white.c === 0, 'c\'s black money is seized, no white');
  ok(w.black.b === R.BLACK_MONEY_START - 3000, 'b\'s bid goes in the wash now');
  const right = R.answerOption(w, 'b', 2, 5000)!;
  ok(right.phase === 'result' && right.white.b === 3000 && right.current!.winnerId === 'b', 'right: the bid comes back white');
  ok(right.tiles[2].used && right.tiles[2].winnerId === 'b' && right.rounds.length === 1 && right.rounds[0].paid === 3000, 'machine and round recorded');
  const bothMiss = R.answerOption(w, 'b', 0, 5000)!;
  ok(bothMiss.phase === 'result' && bothMiss.tiles[2].winnerId === null && bothMiss.white.b === 0, 'two misses: unsold, nobody paid');
  ok(bothMiss.black.b === R.BLACK_MONEY_START - 3000, '…and both bids are gone');
  // timeout
  const t = R.answerTimedOut(g, g.endsAt!)!;
  ok(!!t.current!.tries[0].timedOut && R.answeringNow(t)!.playerId === 'b', 'running out of time counts as a miss');
  ok(R.answerTimedOut(g, g.endsAt! - 1) === null, 'not before the time is up');
}

// ── Only two tries ──────────────────────────────────────────────────
{
  let g = open('wash');
  g = R.placeBid(g, 'b', 3000, 2000)!; g = R.placeBid(g, 'c', 3300, 2100)!; g = R.placeBid(g, 'd', 3600, 2200)!;
  g = R.closeBidding(g, g.endsAt!)!;
  ok(g.current!.line!.join() === 'd,c,b', 'three in line');
  g = R.answerOption(g, 'd', 0, 30_000)!; g = R.answerOption(g, 'c', 1, 30_100)!;
  ok(g.phase === 'result' && g.current!.winnerId === null, 'after two misses it is unsold, the third never answers');
  ok(g.black.b === R.BLACK_MONEY_START, 'the third bidder keeps their black money');
}

// ── Nobody bids ─────────────────────────────────────────────────────
{
  const g = open('wash');
  ok(R.closeBidding(g, g.endsAt! - 1) === null, 'cannot close before time while people can bid');
  const u = R.closeBidding(g, g.endsAt!)!;
  ok(u.phase === 'result' && u.tiles[2].used && u.tiles[2].winnerId === null && u.rounds[0].paid === 0, 'no bids: unsold');
}

// ── Lowest Bid ──────────────────────────────────────────────────────
{
  let g = open('tender');
  ok(R.floorFor(3000) === 600, 'floor 20%');
  ok(R.placeBid(g, 'b', 3300, 2000) === null, 'never above the machine value');
  g = R.placeBid(g, 'b', 3000, 2000)!;
  ok(R.placeBid(g, 'c', 3000, 2100) === null && R.placeBid(g, 'c', 2800, 2100) === null, 'undercut by a whole step at least');
  g = R.placeBid(g, 'c', 2400, 2100)!;
  ok(R.bestBid('tender', g.current!)!.playerId === 'c', 'lowest leads');
  ok(R.placeBid(g, 'c', 2100, 2200) === null, 'cannot undercut yourself');
  ok(R.placeBid(g, 'd', 300, 2200) === null, 'not under the floor');
  g = R.placeBid(g, 'd', 600, 2300)!;
  ok(!!g && !R.bidLimits(g, 'b').canBid && R.bidLimits(g, 'b').reason === 'Bid is at the floor', 'at the floor nobody can go lower');
  ok(R.biddingDone(g, 2400), 'nobody can go lower: closes early');
  g = R.closeBidding(g, 2400)!;
  ok(g.current!.line!.join() === 'd,c,b', 'line: lowest first');
  ok(Object.keys(g.black).length === 0, 'no black money in Lowest Bid');
  const miss = R.answerOption(g, 'd', 0, 3000)!;
  ok(miss.white.d === 0 && R.answeringNow(miss)!.playerId === 'c', 'wrong costs nothing; next lowest answers');
  const hit = R.answerOption(miss, 'c', 2, 3100)!;
  ok(hit.white.c === 2400, 'right pays your own bid');
}

// ── Spoken answers ──────────────────────────────────────────────────
{
  let g = open('tender', 'spoken');
  g = R.placeBid(g, 'a', 3000, 2000)!; g = R.placeBid(g, 'b', 2700, 2100)!;
  g = R.closeBidding(g, g.endsAt!)!;
  ok(R.answerOption(g, 'b', 2, 30_000) === null, 'no tapping options in spoken mode');
  ok(R.judgeOf(g, 'a') === 'a', 'the host judges');
  ok(R.judgeAnswer(g, 'c', 'a', true, 30_000) === null, 'nobody else can judge');
  ok(R.answerTimedOut(g, g.endsAt! - 1) === null, 'spoken answers wait for the judge');
  const t0 = g.endsAt! - R.SPOKEN_WAIT_MS;
  ok(R.answerTimedOut(g, t0 + R.ANSWER_MS + 1) === null, 'still waiting after the options-mode time');
  const gone = R.answerTimedOut(g, g.endsAt!)!;
  ok(!!gone && R.answeringNow(gone)!.playerId === 'a' && gone.current!.tries[0].timedOut === true, 'nobody marks it for 60s: a miss, next in line');
  const w = R.judgeAnswer(g, 'a', 'a', false, 30_000)!;
  ok(R.answeringNow(w)!.playerId === 'a' && R.judgeOf(w, 'a') === 'b', 'when the host answers, the next player judges');
  ok(R.judgeAnswer(w, 'a', 'a', true, 30_100) === null, 'the host cannot judge their own answer');
  ok(R.judgeAnswer(w, 'b', 'a', true, 30_100)!.white.a === 3000, 'judged right: paid');
  // host override, judges who left
  ok(R.judgeAnswer(w, 'c', 'a', true, 30_100) === null, 'another player still cannot mark');
  ok(R.judgeOf(w, 'a', ['a', 'c', 'd']) === 'c', 'the stand-in judge left: the next player still here judges');
  ok(R.judgeAnswer(w, 'c', 'a', false, 30_100, ['a', 'c', 'd']) !== null, 'and can mark it');
  ok(R.judgeOf(g, 'a', ['b', 'c']) === 'c', 'the host left: someone still here judges');
  ok(R.canJudge(g, 'a', 'a', ['a', 'b', 'c']) && !R.canJudge(g, 'b', 'a'), 'the host can mark; the answerer cannot');
  const sub = { ...g, endsAt: g.endsAt };
  ok(R.judgeOf(sub, 'x') === 'x' && R.canJudge(sub, 'x', 'x'), 'whoever hosts can always mark');
}

// ── Players who left ────────────────────────────────────────────────
{
  let g = open('wash');
  g = R.placeBid(g, 'a', g.current!.value, 1000)!;
  for (const id of ['b', 'c']) g = R.passBid(g, id, 1100)!;
  ok(!R.biddingDone(g, 1200), 'd still has money: bidding stays open');
  ok(R.stillBidding(g, ['a', 'b', 'c']).length === 0, 'd left: nobody still bidding');
  ok(R.biddingDone(g, 1200, ['a', 'b', 'c']), 'so bidding closes early');
  ok(R.closeBidding(g, 1200, ['a', 'b', 'c'])?.phase === 'answering', 'and moves on to the answer');
  const w = { ...g, white: { a: 5000, b: 9000, c: 2000, d: 7000 } };
  const s = R.standings(w, ['a', 'b', 'c']);
  ok(s.map((r) => r.playerId + r.rank).join() === 'b1,a2,c3', 'a leaver is not ranked and leaves no gap');
}

// ── Back to the board, picking order, the end ───────────────────────
{
  let g = open('wash');
  g = R.closeBidding(g, g.endsAt!)!; // unsold
  ok(R.toBoard(g, g.endsAt! - 1) === null, 'the result stays up for a moment');
  const b = R.toBoard(g, g.endsAt!)!;
  ok(b.phase === 'board' && b.pickerId === 'b', 'picking goes round the table');
  ok(R.toBoard(g, g.endsAt!, ['a', 'c', 'd'])!.pickerId === 'c', 'someone who left is skipped');
  const last = { ...g, tiles: g.tiles.map((t) => ({ ...t, used: true })) };
  ok(R.toBoard(last, g.endsAt!)!.phase === 'final', 'no machines left: game over');
  ok(R.endEarly(b)!.phase === 'final' && R.endEarly(b)!.endedEarly === true, 'host can end it early');
  ok(R.endEarly(open('wash')) === null, 'not in the middle of bidding');
  const s = R.standings({ ...b, white: { a: 5000, b: 9000, c: 5000, d: 0 } });
  ok(s.map((r) => r.playerId + r.rank).join() === 'b1,a2,c2,d4', 'ranked by white money, ties share a place');
}

// ── Lowest Bid: tender passes and a fixed clock ─────────────────────
{
  ok(R.startingPasses('full', 5) === 5 && R.startingPasses('quick', 5) === 4 && R.startingPasses('full', 7) === 4, '5 passes, 4 on Quick or with 7+');
  let g = open('tender');
  ok(R.passesOf(g, 'a') === 4 && R.usesPasses(g), 'everyone starts with their passes');
  ok(g.endsAt === 1000 + R.TENDER_BID_MS, 'bidding runs 12 seconds');
  g = R.placeBid(g, 'b', 3000, 11_000)!;
  ok(g.endsAt === 1000 + R.TENDER_BID_MS, 'a late bid does not add time');
  g = R.placeBid(g, 'c', 2700, 12_000)!;
  ok(R.placeBid(g, 'd', 2400, 13_000) === null, 'no bids after the clock');
  // c answers: hands in a pass; right gives it back
  let a = R.closeBidding(g, 13_000)!;
  ok(R.answeringNow(a)!.playerId === 'c' && R.passesOf(a, 'c') === 3, 'answering hands in a pass');
  const correct = a.current!.options.findIndex((o) => o.correct);
  const right = R.answerOption(a, 'c', correct, 14_000)!;
  ok(R.passesOf(right, 'c') === 4 && right.white.c === 2700, 'right: paid, pass kept');
  // wrong: pass gone, next in line hands in theirs
  const wrongOpt = a.current!.options.findIndex((o) => !o.correct);
  const miss = R.answerOption(a, 'c', wrongOpt, 14_000)!;
  ok(R.passesOf(miss, 'c') === 3 && R.answeringNow(miss)!.playerId === 'b' && R.passesOf(miss, 'b') === 3, 'wrong: pass gone, next bidder hands in one');
  const both = R.answerTimedOut(miss, miss.endsAt!)!;
  ok(both.phase === 'result' && R.passesOf(both, 'b') === 3 && R.passesOf(both, 'c') === 3, 'two misses: both passes gone');
  // no passes: cannot bid
  const empty = { ...open('tender'), passes: { a: 4, b: 0, c: 4, d: 4 } };
  ok(!R.bidLimits(empty, 'b').canBid && R.bidLimits(empty, 'b').reason === 'No tender passes left', 'no passes, no bidding');
  ok(R.stillBidding(empty).length === 3, 'and they do not hold up bidding');
  // closing time when nobody has a pass
  const res = R.closeBidding(open('tender'), open('tender').endsAt!)!;
  const dry = R.toBoard({ ...res, passes: { a: 0, b: 0, c: 0, d: 0 } }, res.endsAt!)!;
  ok(dry.phase === 'final' && dry.endReason === 'broke', 'nobody has a pass: closing time');
  ok(R.toBoard({ ...res, passes: { a: 0, b: 0, c: 0, d: 1 } }, res.endsAt!, ['a', 'b', 'c'])!.phase === 'final', 'the only one with a pass has left: closing time');
  // a game started before passes existed plays on without them
  const old = { ...open('tender') } as any; delete old.passes;
  ok(!R.usesPasses(old) && R.bidLimits(old, 'b').canBid, 'an older game: no passes needed');
  const oldA = R.closeBidding(R.placeBid(old, 'b', 3000, 2000)!, old.endsAt)!;
  ok(oldA.passes === undefined, 'and none get written');
}

// ── Budget for small games, and running out of money ────────────────
{
  ok(R.startingBlack(105_000, 2) === 79_000, '2 players, full board: 79,000 each');
  ok(R.startingBlack(105_000, 3) === 53_000, '3 players, full board: 53,000 each');
  ok(R.startingBlack(105_000, 4) === R.BLACK_MONEY_START, '4 players: the usual 50,000');
  ok(R.startingBlack(60_000, 2) === R.BLACK_MONEY_START, 'quick board: the usual 50,000');
  const big = R.newGame({ mode: 'wash', answerMode: 'options', size: 'full', categories: [], tiles: Array.from({ length: 30 }, (_, i) => ({ category: 'science' as any, level: 1, value: 3500, questionId: 'x' + i, used: false })), order: ['a', 'b'], firstPicker: 'a' });
  ok(big.black.a === 79_000 && big.black.b === 79_000, 'a new 2-player game gets the bigger budget');
  ok(Object.keys(R.newGame({ mode: 'tender', answerMode: 'options', size: 'quick', categories: [], tiles: tiles(), order: ['a', 'b'], firstPicker: 'a' }).black).length === 0, 'Lowest Bid has no budget');

  let g = open('wash');
  g = R.closeBidding(g, g.endsAt!)!; // unsold, back to a result
  const poor = { ...g, black: { a: 999, b: 500, c: 0, d: 0 } };
  const end = R.toBoard(poor, poor.endsAt!)!;
  ok(end.phase === 'final' && end.endReason === 'broke' && !end.endedEarly, 'nobody can afford a 1,000 machine: closing time, a full game');
  ok(R.toBoard({ ...poor, black: { ...poor.black, d: 1000 } }, poor.endsAt!)!.phase === 'board', 'one player can still afford one: play on');
  ok(R.toBoard({ ...poor, black: { ...poor.black, d: 1000 } }, poor.endsAt!, ['a', 'b', 'c'])!.phase === 'final', 'the only player with money has left: closing time');
  const cheapGone = { ...poor, black: { a: 2000, b: 0, c: 0, d: 0 }, tiles: poor.tiles.map((t) => (t.value === 1000 ? { ...t, used: true } : t)) };
  ok(R.toBoard(cheapGone, poor.endsAt!)!.phase === 'final', 'only 3,000 machines left and nobody has 3,000: closing time');
  const tender = R.closeBidding(open('tender'), open('tender').endsAt!)!;
  ok(R.toBoard(tender, tender.endsAt!)!.phase === 'board', 'Lowest Bid never runs out');
}

// ── The board from the real question bank ───────────────────────────
{
  const cats = randomCategories(4);
  const t = buildBoard(cats, [], 'quick', 'options');
  ok(t.length === 20 && t.every((x) => !('golden' in x)) && t[0].value === 1000 && t[19].value === 5000, 'quick board: 20 machines, ₹1,000–₹5,000, no golden tiles');
  const inst = questionForTile(t, 7, [], 'quick', 'options')!;
  ok(!!inst && inst.options.length === 4 && inst.options.filter((o) => o.correct).length === 1, 'a machine\'s question has 4 options, one right');
  const spoken = buildBoard(cats, [], 'quick', 'spoken');
  ok(spoken.every((x) => !needsOptions(findQuestion(x.questionId)!)), 'spoken boards skip questions that need options');
  ok(buildBoard(randomCategories(5), [], 'full', 'options').length === 30, 'full board: 30 machines');
}

console.log(`money-laundromat: ${pass} pass, ${fail} fail`);
if (fail) process.exit(1);
