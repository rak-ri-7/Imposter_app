// src/games/money-laundromat/logic/rules.ts
// 🧺 Money Laundromat: the rules, with no Firestore, so they're easy to test.
//
// A quiz board where players bid for the right to answer. When a machine
// (tile) is picked, its question and options show on every phone, but nobody
// can answer until bidding closes.
//
//  🌀 Wash Cycle ('wash'): everyone starts with BLACK_MONEY_START of black
//     money, used only for bids, and never topped up. The highest bid answers.
//     Answering spends the bid, right or wrong. Right: it comes back as white
//     money (the score). Wrong: it's seized, and the next highest bidder tries.
//     2× the machine is a warning line, not a wall: bids can go past it (the
//     phone asks first), up to your black money. One raise can add at most
//     half the machine's value, so nobody can snap straight to the top.
//  📉 Lowest Bid ('tender'): the machine's value is the most it pays. Players
//     undercut each other; the lowest bid answers. Right pays the bid. Bidding
//     runs on a fixed clock that never resets. Answering spends one of your
//     tender passes: right keeps it, wrong loses it. No passes, no bidding.
//
// In both, a wrong answer costs nothing beyond the bid itself, so people bid.
// At most MAX_TRIES players answer a machine; if they all miss (or nobody
// bids) it goes unsold. With options on screen, each wrong guess knocks that
// option out for the next player. Most white money at the end wins.
import type { MlAnswerMode, MlCurrent, MlGameState, MlMode, MlRound, MlTile, QuizBoardSize } from '../../../shared/types';
import type { QuizCategory } from '../../../shared/quiz';

// ── NUMBERS ─────────────────────────────────────────────────────────
export const BLACK_MONEY_START = 50_000;
export const BLACK_MONEY_BOARD_SHARE = 1.5; // small games get more: at least 1.5× the board, shared out
export const WASH_CAP_TIMES = 2;        // Wash Cycle: past 2× the machine, the phone asks before raising
export const JUMP_SHARE = 0.5;          // Wash Cycle: one raise adds at most half the machine's value
export const TENDER_FLOOR_SHARE = 0.2;  // a Lowest Bid can't go under 20% of the machine
export const STEP_SHARE = 0.1;          // bids move in steps of 10% of the machine
export const MAX_TRIES = 2;             // the best two bidders get a go; then it's unsold

export const BID_OPEN_MS = 15_000;      // time to read the question and bid
export const TENDER_BID_MS = 12_000;    // Lowest Bid: a fixed clock; bids don't add time
export const TENDER_PASSES = 5;         // Lowest Bid: passes each player starts with
export const TENDER_PASSES_SMALL = 4;   // on a Quick board, or with 7 or more players
export const BID_BUMP_MS = 5_000;       // a new bid keeps bidding open at least this long
export const BID_HARD_STOP_MS = 40_000; // bidding never runs longer than this
export const ANSWER_MS = 20_000;        // time to answer
export const SPOKEN_WAIT_MS = 60_000;   // a spoken answer nobody marks counts as a miss after this
export const RESULT_MS = 6_000;         // the result shows this long, then back to the board

export const MODE_INFO: Record<MlMode, { name: string; short: string; blurb: string }> = {
    wash: {
        name: 'Wash Cycle',
        short: 'Raise',
        blurb: 'Bid black money up. Highest bid answers. Right turns it white; wrong gets it seized.',
    },
    tender: {
        name: 'Lowest Bid',
        short: 'Undercut',
        blurb: 'Bid the price down, fast. Lowest bid answers and gets paid what they bid. A miss costs a tender pass.',
    },
};

// ── BIDDING LIMITS ──────────────────────────────────────────────────
export const stepFor = (value: number) => Math.max(100, Math.round((value * STEP_SHARE) / 100) * 100);
export const capFor = (value: number) => value * WASH_CAP_TIMES;   // the warning line
export const jumpFor = (value: number) => {
    const step = stepFor(value);
    return Math.max(step, Math.floor((value * JUMP_SHARE) / step) * step);
};
export const startingPasses = (size: QuizBoardSize, players: number) => (size === 'quick' || players >= 7 ? TENDER_PASSES_SMALL : TENDER_PASSES);
// A Lowest Bid game started before passes existed has none stored: it plays on without them.
export const usesPasses = (gs: MlGameState) => gs.mode === 'tender' && !!gs.passes;
export const passesOf = (gs: MlGameState, id: string) => (usesPasses(gs) ? gs.passes![id] ?? 0 : Infinity);
export const floorFor = (value: number) => Math.max(stepFor(value), Math.round((value * TENDER_FLOOR_SHARE) / 100) * 100);

const bidEntries = (cur: MlCurrent) => Object.entries(cur.bids ?? {});

// The bid to beat: the highest (Wash Cycle) or lowest (Lowest Bid), with who holds it.
export const bestBid = (mode: MlMode, cur: MlCurrent): { playerId: string; amount: number } | null => {
    let best: { playerId: string; amount: number; at: number } | null = null;
    for (const [playerId, b] of bidEntries(cur)) {
        const better = !best || (mode === 'wash' ? b.amount > best.amount : b.amount < best.amount) || (b.amount === best.amount && b.at < best.at);
        if (better) best = { playerId, amount: b.amount, at: b.at };
    }
    return best ? { playerId: best.playerId, amount: best.amount } : null;
};

// Everyone who bid, best bid first (ties: whoever bid it first).
export const lineOf = (mode: MlMode, cur: MlCurrent): string[] =>
    bidEntries(cur)
        .sort(([, a], [, b]) => (a.amount === b.amount ? a.at - b.at : mode === 'wash' ? b.amount - a.amount : a.amount - b.amount))
        .map(([id]) => id);

export type BidLimits = {
    canBid: boolean;
    reason?: string;    // why not, for the screen
    next: number;       // the smallest raise / biggest undercut you can make now
    limit: number;      // Wash Cycle: the most you can bid now (jump limit or black money); Lowest Bid: the floor
    step: number;
    leading: boolean;   // you hold the best bid already
};

export const bidLimits = (gs: MlGameState, playerId: string): BidLimits => {
    const cur = gs.current;
    const none: BidLimits = { canBid: false, next: 0, limit: 0, step: 0, leading: false };
    if (!cur || gs.phase !== 'bidding') return { ...none, reason: 'Bidding is closed' };
    if (!gs.order.includes(playerId)) return { ...none, reason: 'Watching this game' };
    const step = stepFor(cur.value);
    const best = bestBid(gs.mode, cur);
    const leading = best?.playerId === playerId;
    if (cur.passed?.[playerId]) return { ...none, step, leading, reason: 'You passed' };
    if (gs.mode === 'wash') {
        const black = gs.black[playerId] ?? 0;
        const limit = Math.min((best ? best.amount : cur.value) + jumpFor(cur.value), Math.floor(black / step) * step);
        const next = best ? best.amount + step : cur.value;
        if (leading) return { canBid: false, next, limit, step, leading, reason: 'Your bid is on top' };
        if (black < cur.value) return { canBid: false, next, limit, step, leading, reason: 'Not enough black money for this machine' };
        if (next > limit) return { canBid: false, next, limit, step, leading, reason: 'Not enough black money to raise' };
        return { canBid: true, next, limit, step, leading };
    }
    const floor = floorFor(cur.value);
    const next = best ? best.amount - step : cur.value;
    if (passesOf(gs, playerId) <= 0) return { canBid: false, next, limit: floor, step, leading, reason: 'No tender passes left' };
    if (leading) return { canBid: false, next, limit: floor, step, leading, reason: 'Your bid is the lowest' };
    if (next < floor) return { canBid: false, next, limit: floor, step, leading, reason: 'Bid is at the floor' };
    return { canBid: true, next, limit: floor, step, leading };
};

// Is this amount a bid this player may place right now?
export const validBid = (gs: MlGameState, playerId: string, amount: number): boolean => {
    const l = bidLimits(gs, playerId);
    if (!l.canBid || !Number.isFinite(amount) || amount % l.step !== 0) return false;
    return gs.mode === 'wash' ? amount >= l.next && amount <= l.limit : amount <= l.next && amount >= l.limit;
};

// Players who could still bid on this machine (for closing bidding early).
// Players who have left the group don't count.
export const stillBidding = (gs: MlGameState, present?: string[]): string[] =>
    gs.order.filter((id) => (!present || present.includes(id)) && bidLimits(gs, id).canBid);

// ── START ───────────────────────────────────────────────────────────
// Black money each player starts with: ₹50,000, or more in small games so the
// table holds at least 1.5× what the board is worth (rounded up to ₹1,000).
// Without this, 2 players on a full board run dry winning at opening prices.
export const startingBlack = (boardTotal: number, players: number): number =>
    Math.max(BLACK_MONEY_START, Math.ceil((boardTotal * BLACK_MONEY_BOARD_SHARE) / Math.max(1, players) / 1000) * 1000);

export const newGame = (o: {
    mode: MlMode;
    answerMode: MlAnswerMode;
    size: QuizBoardSize;
    categories: QuizCategory[];
    tiles: MlTile[];
    order: string[];
    firstPicker: string;
}): MlGameState => ({
    game: 'money-laundromat',
    mode: o.mode,
    answerMode: o.answerMode,
    boardSize: o.size,
    phase: 'board',
    categories: o.categories,
    tiles: o.tiles,
    order: o.order,
    pickerId: o.firstPicker,
    current: null,
    endsAt: null,
    white: Object.fromEntries(o.order.map((id) => [id, 0])),
    black:
        o.mode === 'wash'
            ? Object.fromEntries(o.order.map((id) => [id, startingBlack(o.tiles.reduce((n, t) => n + t.value, 0), o.order.length)]))
            : {},
    ...(o.mode === 'tender' ? { passes: Object.fromEntries(o.order.map((id) => [id, startingPasses(o.size, o.order.length)])) } : {}),
    rounds: [],
});

// ── PICK A MACHINE ──────────────────────────────────────────────────
// `question` is the instance shown (prompt and shuffled options).
export const pickTile = (
    gs: MlGameState,
    by: string,
    isHost: boolean,
    tileIndex: number,
    question: Pick<MlCurrent, 'questionId' | 'prompt' | 'options' | 'answer' | 'alsoAccepted'>,
    now: number,
): MlGameState | null => {
    if (gs.phase !== 'board') return null;
    if (by !== gs.pickerId && !isHost) return null;
    const tile = gs.tiles[tileIndex];
    if (!tile || tile.used) return null;
    const current: MlCurrent = {
        tileIndex,
        ...question,
        value: tile.value,
        openedAt: now,
        hardStopAt: now + (gs.mode === 'tender' ? TENDER_BID_MS : BID_HARD_STOP_MS),
        bids: {},
        passed: {},
        tries: [],
        knocked: [],
    };
    if (!current.alsoAccepted) delete current.alsoAccepted;
    return { ...gs, phase: 'bidding', current, endsAt: now + (gs.mode === 'tender' ? TENDER_BID_MS : BID_OPEN_MS) };
};

// ── BID / PASS ──────────────────────────────────────────────────────
export const placeBid = (gs: MlGameState, playerId: string, amount: number, now: number): MlGameState | null => {
    if (!gs.current || now >= (gs.endsAt ?? 0)) return null;
    if (!validBid(gs, playerId, amount)) return null;
    const cur = gs.current;
    // Wash Cycle: a bid keeps bidding open a little longer. Lowest Bid: the clock never moves.
    const endsAt = gs.mode === 'tender' ? gs.endsAt : Math.min(cur.hardStopAt, Math.max(gs.endsAt ?? now, now + BID_BUMP_MS));
    return { ...gs, endsAt, current: { ...cur, bids: { ...cur.bids, [playerId]: { amount, at: now } } } };
};

// "I'm out" for this machine. Your standing bid (if any) stays in the line.
export const passBid = (gs: MlGameState, playerId: string, now: number): MlGameState | null => {
    if (gs.phase !== 'bidding' || !gs.current || now >= (gs.endsAt ?? 0)) return null;
    if (!gs.order.includes(playerId) || gs.current.passed?.[playerId]) return null;
    return { ...gs, current: { ...gs.current, passed: { ...gs.current.passed, [playerId]: true } } };
};

// Bidding can close before the clock when nobody else is able to bid
// (everyone has passed, is out of money, or already holds the best bid).
export const biddingDone = (gs: MlGameState, now: number, present?: string[]): boolean =>
    gs.phase === 'bidding' && !!gs.current && (now >= (gs.endsAt ?? 0) || stillBidding(gs, present).length === 0);

// ── CLOSE BIDDING ───────────────────────────────────────────────────
export const closeBidding = (gs: MlGameState, now: number, present?: string[]): MlGameState | null => {
    if (!biddingDone(gs, now, present) || !gs.current) return null;
    const line = lineOf(gs.mode, gs.current);
    const cur: MlCurrent = { ...gs.current, line };
    if (line.length === 0) return settle({ ...gs, current: cur }, null, now); // nobody bid: unsold
    return startTry({ ...gs, current: cur }, 0, now);
};

// The next player in line steps up. In Wash Cycle their bid goes in the wash
// now: it's spent whether they're right or wrong. In Lowest Bid they hand in
// a tender pass; a right answer gives it back (see settle).
const startTry = (gs: MlGameState, tryIndex: number, now: number): MlGameState => {
    const cur = gs.current!;
    const id = cur.line![tryIndex];
    const amount = cur.bids[id].amount;
    const black = gs.mode === 'wash' ? { ...gs.black, [id]: (gs.black[id] ?? 0) - amount } : gs.black;
    const passes = usesPasses(gs) ? { ...gs.passes, [id]: Math.max(0, passesOf(gs, id) - 1) } : gs.passes;
    const wait = gs.answerMode === 'spoken' ? SPOKEN_WAIT_MS : ANSWER_MS;
    return { ...gs, phase: 'answering', black, ...(passes ? { passes } : {}), endsAt: now + wait, current: { ...cur, tryIndex } };
};

export const answeringNow = (gs: MlGameState): { playerId: string; amount: number } | null => {
    const cur = gs.current;
    if (gs.phase !== 'answering' || !cur?.line || cur.tryIndex === undefined) return null;
    const id = cur.line[cur.tryIndex];
    return id ? { playerId: id, amount: cur.bids[id]?.amount ?? 0 } : null;
};

// Who judges a spoken answer: the host, or if the host is answering (or has
// left), the first other player still in the game.
export const judgeOf = (gs: MlGameState, hostId: string, present?: string[]): string | null => {
    const a = answeringNow(gs);
    if (!a) return null;
    const here = (id: string) => !present || present.includes(id);
    if (a.playerId !== hostId && here(hostId)) return hostId;
    return gs.order.find((id) => id !== a.playerId && here(id)) ?? null;
};

// May this player mark the spoken answer? The judge can, and so can the host
// at any time (unless the host is the one answering): a way out if the judge
// has gone quiet.
export const canJudge = (gs: MlGameState, playerId: string, hostId: string, present?: string[]): boolean => {
    const a = answeringNow(gs);
    if (!a || gs.answerMode !== 'spoken' || playerId === a.playerId) return false;
    return playerId === hostId || playerId === judgeOf(gs, hostId, present);
};

// ── ANSWER ──────────────────────────────────────────────────────────
const afterTry = (gs: MlGameState, t: { option?: number | null; right: boolean; timedOut?: boolean }, now: number): MlGameState => {
    const cur = gs.current!;
    const a = answeringNow(gs)!;
    const tries = [...cur.tries, { playerId: a.playerId, amount: a.amount, ...t }];
    const knocked = typeof t.option === 'number' && !t.right ? [...cur.knocked, t.option] : cur.knocked;
    const next = { ...gs, current: { ...cur, tries, knocked } };
    if (t.right) return settle(next, a.playerId, now);
    const nextIndex = (cur.tryIndex ?? 0) + 1;
    if (nextIndex >= MAX_TRIES || nextIndex >= (cur.line?.length ?? 0)) return settle(next, null, now);
    return startTry(next, nextIndex, now);
};

// Options mode: the player in line taps an option (not one already knocked out).
export const answerOption = (gs: MlGameState, playerId: string, option: number, now: number): MlGameState | null => {
    const a = answeringNow(gs);
    const cur = gs.current;
    if (!a || !cur || gs.answerMode !== 'options' || a.playerId !== playerId) return null;
    if (now >= (gs.endsAt ?? 0)) return null;
    if (!cur.options[option] || cur.knocked.includes(option)) return null;
    return afterTry(gs, { option, right: !!cur.options[option].correct }, now);
};

// Spoken mode: the judge marks the answer right or wrong.
export const judgeAnswer = (gs: MlGameState, judgeId: string, hostId: string, right: boolean, now: number, present?: string[]): MlGameState | null => {
    if (!canJudge(gs, judgeId, hostId, present)) return null;
    return afterTry(gs, { option: null, right }, now);
};

// Time ran out with no answer (options), or nobody marked a spoken answer
// within SPOKEN_WAIT_MS (the judge has gone away). Counts as a miss.
export const answerTimedOut = (gs: MlGameState, now: number): MlGameState | null => {
    if (!answeringNow(gs) || now < (gs.endsAt ?? 0)) return null;
    return afterTry(gs, { option: null, right: false, timedOut: true }, now);
};

// ── SETTLE ──────────────────────────────────────────────────────────
// A right answer pays the bid as white money. Unsold pays nobody.
const settle = (gs: MlGameState, winnerId: string | null, now: number): MlGameState => {
    const cur = gs.current!;
    const paid = winnerId ? cur.bids[winnerId].amount : 0;
    const white = winnerId ? { ...gs.white, [winnerId]: (gs.white[winnerId] ?? 0) + paid } : gs.white;
    // Lowest Bid: a right answer keeps your tender pass
    const passes = usesPasses(gs) && winnerId ? { ...gs.passes, [winnerId]: passesOf(gs, winnerId) + 1 } : gs.passes;
    const tiles = gs.tiles.map((t, i) => (i === cur.tileIndex ? { ...t, used: true, winnerId } : t));
    const round: MlRound = {
        tileIndex: cur.tileIndex,
        questionId: cur.questionId,
        value: cur.value,
        answer: cur.answer,
        bids: Object.fromEntries(Object.entries(cur.bids).map(([id, b]) => [id, b.amount])),
        tries: cur.tries,
        winnerId,
        paid,
    };
    return {
        ...gs,
        phase: 'result',
        white,
        ...(passes ? { passes } : {}),
        tiles,
        rounds: [...gs.rounds, round],
        endsAt: now + RESULT_MS,
        current: { ...cur, winnerId },
    };
};

// ── BACK TO THE BOARD ───────────────────────────────────────────────
// Picking goes round the table. Players who have left are skipped.
export const nextPicker = (gs: MlGameState, present?: string[]): string => {
    const pool = gs.order.filter((id) => !present || present.includes(id));
    if (pool.length === 0) return gs.pickerId;
    const at = gs.order.indexOf(gs.pickerId);
    for (let i = 1; i <= gs.order.length; i++) {
        const id = gs.order[(at + i) % gs.order.length];
        if (pool.includes(id)) return id;
    }
    return pool[0];
};

export const tilesLeft = (gs: MlGameState) => gs.tiles.filter((t) => !t.used).length;

// Wash Cycle: can anyone still in the game afford to open a machine that's
// left? (A bid starts at the machine's value.) Lowest Bid has no budget.
// Lowest Bid: does anyone still in the game have a tender pass?
export const anyoneCanBuy = (gs: MlGameState, present?: string[]): boolean => {
    const here = (id: string) => !present || present.includes(id);
    const left = gs.tiles.filter((t) => !t.used);
    if (left.length === 0) return false;
    if (gs.mode === 'tender') return !usesPasses(gs) || gs.order.some((id) => here(id) && passesOf(gs, id) > 0);
    const cheapest = Math.min(...left.map((t) => t.value));
    return gs.order.some((id) => here(id) && (gs.black[id] ?? 0) >= cheapest);
};

export const toBoard = (gs: MlGameState, now: number, present?: string[]): MlGameState | null => {
    if (gs.phase !== 'result' || now < (gs.endsAt ?? 0)) return null;
    if (tilesLeft(gs) === 0) return { ...gs, phase: 'final', current: null, endsAt: null };
    // nobody can open any machine that's left: closing time, a full game
    if (!anyoneCanBuy(gs, present)) return { ...gs, phase: 'final', current: null, endsAt: null, endReason: 'broke' };
    return { ...gs, phase: 'board', current: null, endsAt: null, pickerId: nextPicker(gs, present) };
};

// The host ends the game with machines still on the board.
export const endEarly = (gs: MlGameState): MlGameState | null =>
    gs.phase === 'board' || gs.phase === 'result' ? { ...gs, phase: 'final', current: null, endsAt: null, endedEarly: true } : null;

// ── STANDINGS ───────────────────────────────────────────────────────
export type MlStanding = { playerId: string; white: number; black: number; rank: number };

// Pass `present` to rank only players still in the group (ranks come out
// 1..n with no gaps left by leavers).
export const standings = (gs: MlGameState, present?: string[]): MlStanding[] => {
    const rows = gs.order
        .filter((id) => !present || present.includes(id))
        .map((id) => ({ playerId: id, white: gs.white[id] ?? 0, black: gs.black[id] ?? 0, rank: 0 }))
        .sort((a, b) => b.white - a.white);
    rows.forEach((r, i) => {
        const prev = rows[i - 1];
        r.rank = prev && prev.white === r.white ? prev.rank : i + 1;
    });
    return rows;
};
