// src/games/cot-live/sim/game.ts
// Court of Thieves (live): the heist rules on top of the movement rules.
// Plain TypeScript, run by the game server; the phone only shows the result.
//
// A session: lit lobby → (blackout → lights back) × 3 → final count.
// Everyone keeps their money in bags in a locker built into the wall (the
// Judge keeps his in a strongbox in his chamber). In the dark the Thief opens
// other lockers and checks one bag each; owners can move money between their
// own bags, which looks exactly the same from outside.
//
// Roles: Thief, Watchman and Detective always. The group picks the 4th
// (Judge, Locksmith or Trader); 5 and 6 players add the others; 7 or more
// add a second Thief.

import { CX, CY, R_WALK, PAWN_R, SPEED, NEAR_R, NIGHT_R, CH_R, inChamber, type Pawn, type Role } from './world';

// ── Numbers to tune ─────────────────────────────────────────────────
export const START_MONEY = 5000;
export const THIEF_FAKE = 3000;           // of the Thief's 5,000, this much is counterfeit
export const JUDGE_MONEY = 7000;
export const JUDGE_FAKE = 2000;
export const BAG_PRICE = 200;
export const MAX_BAGS = 3;                // 2 with four players or fewer
export const BLACKOUTS = 3;
// Each blackout is shorter than the last: a long first one to find your feet,
// a tense short last one. Only the Thief sees the timer.
export const BLACKOUT_LENGTHS = [120_000, 90_000, 75_000];
export const blackoutMs = (n: number) => BLACKOUT_LENGTHS[Math.min(Math.max(n, 1), BLACKOUT_LENGTHS.length) - 1];
// Envelopes per blackout, per player: most in the long first one.
export const DROP_WEIGHTS = [1.5, 1, 0.5];
export const LIT_MS = 30_000;
export const OVER_MS = 45_000;
export const STEP = 500;                  // money moves in ₹500 steps
export const MOVE_MS = 1000;              // moving money between your own bags, per step
export const ROB_MS = 3000;               // opening one bag of someone else's locker
export const DEPOSIT_MS = 1500;
export const PLANT_MS = 1500;
export const LOCK_MS = 2000;
export const BUY_MS = 2000;
export const TRADE_MS = 1500;             // buying from the Trader in person
export const CALL_MS = 2000;              // sending a message from a phone
export const SWAP_MS = 1500;              // changing the torch battery
export const SLOW_SPEED = 84;             // carrying more than the hidden limit
export const SLOW_MIN = 2500, SLOW_MAX = 4000;
export const REACH = 26;                  // how close to the wall you must stand to use it
export const DUST_PER_BLACKOUT = 3;
export const PRINT_EVERY_MS = 450;
export const PRINT_LIFE_MS = 12_000;
export const PRINT_SEEN = 260;            // the Detective sees prints this far
export const DIM_MS = 20_000;             // the chamber stays dark this long
export const WHISTLE_GAP_MS = 30_000;
export const SUMMONS_MS = 30_000;
export const INSURANCE_SHARE = 0.5;
export const GUESS_MS = 30_000;
export const GUESS_PAY = 200;             // each role guessed right
export const HIDDEN_PAY = 1000;           // nobody guessed your role
export const BOUNTY_CATCH = 1500;         // Watchman and Detective, when a Thief is found guilty
export const BOUNTY_ALARM = 500;          // Locksmith, per alarm that caught the Thief
export const BOUNTY_RIGHT = 500;          // Detective, if his own accusation was right
export const MAX_PLAYERS = 8;
export const MSG_MAX = 140;
export const INTRO_MS = 45_000;           // lit start: roles dealt, the tour; ends early when everyone is ready
export const ACCUSE_MS = 40_000;
export const VERDICT_MS = 45_000;
export const APPEAL_MS = 25_000;
export const VOTE_MS = 30_000;
export const APPEAL_STAKE = 1000;
export const JUDGE_FINE = 3000;           // a ruler voted corrupt pays this to whoever appealed
// Guilty: first everything they stole goes back to its owners, then they lose
// half of the real money left. That half goes to their accusers (at most
// ACCUSER_CAP each); anything over the caps is confiscated.
export const GUILTY_SHARE = 0.5;
export const ACCUSER_CAP = 3000;
export const ACCOMPLICE_TIMES = 2;        // took phone money from someone found guilty: pay back double, to the accusers
// Cash on the floor: each blackout, envelopes of real money appear across the
// hall. You find one by walking onto it (a lantern spots them from farther).
// Everyone has a reason to wander and to carry money home, so a sack and a
// visit to a locker in the dark no longer give the Thief away.
export const DROP_MIN = 300, DROP_MAX = 800;
export const DROP_SEE = 30;               // how close you must be to see an envelope (with a lantern: NIGHT_R)
export const DROP_GRAB = PAWN_R + 10;
// The Thief's tools against a patrol
export const RATTLES = 2;                 // per blackout: a fake doorbell ring at any locker
export const PING_R = 400;                // how far a ring is heard
export const INVERTER = { x: 418, y: 552 };   // in the Judge's chamber
export const SABOTAGE_MS = 2000;          // halves every Watchman's battery, once a blackout
export const ROB_QUIET_MS = 5000;         // slower, but your hands don't show you at work          // a guilty person loses this much of their real money to their accusers

// Seven locker sections, the shop and the two phone booths, as angles along
// the wall (degrees). Locker 7 is the Judge's strongbox in the chamber.
export const LOCKER_ARCS: [number, number][] = [[14, 40], [44, 70], [112, 138], [142, 168], [192, 218], [222, 248], [292, 318]];
export const CHAMBER = 7;
export const SHOP_ARC: [number, number] = [-10, 10];
export const BOOTHS = [180, 270];          // the second booth opens with 5 or more players
const BOOTH_HALF = 8;

export type ItemKind = 'battery' | 'doorbell' | 'shoes' | 'lantern' | 'whistle' | 'kit' | 'spare' | 'lockpick' | 'dim' | 'summons' | 'insurance';
// `who`: only that role can buy it. `trader`: sold only by the Trader in person.
// `needs`: only on sale when that role is in the game.
export const ITEMS: Record<ItemKind, { name: string; icon: string; price: number; what: string; who?: Role; trader?: boolean; needs?: Role }> = {
    doorbell: { name: 'Doorbell', icon: '🔔', price: 300, what: 'Fit it on your locker: it rings when anyone else opens it.' },
    shoes: { name: 'Soft shoes', icon: '🥿', price: 400, what: 'Your steps leave no prints, powder or not.' },
    lantern: { name: 'Lantern', icon: '🏮', price: 300, what: 'Spot envelopes of cash from three tiles away, for the rest of this blackout.' },
    insurance: { name: 'Insurance', icon: '🛡️', price: 400, what: 'If the Thief robs your locker this blackout, the Trader pays back half.', trader: true, needs: 'trader' },
    battery: { name: 'Spare battery', icon: '🔋', price: 300, what: 'A full torch again.', who: 'watchman' },
    whistle: { name: 'Whistle', icon: '📯', price: 300, what: 'Alert the whole house. Everyone hears where you are. Keep it: once every 30 seconds.', who: 'watchman' },
    kit: { name: 'Fingerprint kit', icon: '🔍', price: 300, what: 'At a locker: was the last person to open it the owner, or someone else? One use.', who: 'detective' },
    spare: { name: 'Spare lock', icon: '🔐', price: 400, what: 'Keep two lockers locked and alarmed at once.', who: 'locksmith' },
    lockpick: { name: 'Lockpick', icon: '🪛', price: 600, what: 'Open one locked locker without setting off the alarm. Its Locksmith learns it was picked.', who: 'thief' },
    dim: { name: 'Chamber blackout', icon: '🌚', price: 800, what: 'The Judge\u2019s chamber goes dark for 20 seconds.', who: 'thief', needs: 'judge' },
    summons: { name: 'Summons', icon: '📜', price: 400, what: 'Order someone to your chamber within 30 seconds. Ignoring it shows in court.', who: 'judge' },
};
export const ITEM_KINDS = Object.keys(ITEMS) as ItemKind[];

export type Money = { real: number; fake: number };
export type Locker = { owner: string | null; bags: Money[]; lockedBy: string | null; lockedAt?: number; dust: string | null; bell: boolean };
export type Phase = 'lobby' | 'intro' | 'blackout' | 'lit' | 'court' | 'over';
export type CourtStep = 'accuse' | 'verdict' | 'appeal' | 'vote' | 'guess';
export type Case = {
    who: string; accusers: string[];
    guilty: boolean | null;               // the ruler's verdict
    appeal: { by: string; votes: Record<string, 'fair' | 'rigged'> } | null;
    rigged: boolean | null;               // the vote on the appeal
    final: boolean | null;                // after any appeal
    moved: number;                        // money the verdict moved to the accusers
    returned: number;                     // stolen money given back to its owners
};
export type Fine = { from: string; to: string; amount: number; why: string; of?: string; got?: number };
export type Court = {
    step: CourtStep; accuse: Record<string, string | null>; cases: Case[]; ruler: string | null; fines: Fine[];
    guesses: Record<string, Record<string, Role>>; guessDone: Record<string, true>; bonuses: { to: string; amount: number; why: string }[];
};
export type Pick = 'judge' | 'locksmith' | 'trader';
export type ActKind = 'move' | 'rob' | 'deposit' | 'plant' | 'lock' | 'buy' | 'trade' | 'call' | 'swap' | 'bag' | 'sabotage';
export type Phone = 'booth0' | 'booth1' | 'chamber';
export type Busy = {
    kind: ActKind; until: number; locker: number; bag?: number; to?: number; amount?: number; real?: boolean;
    item?: ItemKind | 'bag'; trader?: string; phone?: Phone; msg?: Omit<Message, 'id' | 'at'>; quiet?: boolean;
};
export type GameEvent = { at: number; to: string | 'all'; text: string };
export type Message = { id: number; at: number; to: string; from: string; text: string; money: number; via: 'booth' | 'chamber'; replyTo: number | null; all?: boolean; sign?: Role | null };

export type Game = {
    phase: Phase;
    endsAt: number;
    blackout: number;                     // 1..3 during and after each blackout
    pick: Pick;                           // the group's choice of 4th role
    roles: Record<string, Role>;
    lockerOf: Record<string, number>;
    lockers: Locker[];                    // 0..6 in the wall, 7 the Judge's strongbox
    carry: Record<string, Money>;
    busy: Record<string, Busy>;
    spent: Record<string, number[]>;      // lockers the Thief already tried this blackout
    slowAt: number;                       // hidden carrying limit for this session
    shopBy: string | null;
    phoneBy: Partial<Record<Phone, string>>;
    totals: Record<string, number> | null;    // shown to everyone while the lights are on
    deltas: Record<string, number> | null;    // how each total changed since the last time the lights came on
    baseTotals: Record<string, number>;       // the totals that change is measured from
    items: Record<string, Partial<Record<ItemKind, number>>>;
    dustLeft: Record<string, number>;
    dusted: Record<string, 1 | 2>;        // powdered by the Detective (1), or rubbed off on (2)
    soft: Record<string, true>;           // wearing soft shoes
    prints: { x: number; y: number; at: number; gen: 1 | 2 }[];
    lastPrint: Record<string, { x: number; y: number; at: number }>;
    candles: { x: number; y: number }[];  // burn until the lights come back
    marks: number[];                      // lockers chalked with an X
    chamberDarkUntil: number;
    pings: { x: number; y: number; at: number; loud?: boolean }[];   // doorbells, rattles, the whistle
    msgs: Message[];
    msgSeq: number;
    ready: Record<string, true>;          // finished or skipped the tour
    court: Court | null;
    stakes?: Record<string, Money>;       // appeal stakes held by the court, by case
    drops: { id: number; x: number; y: number; amount: number }[];
    dropSeq: number;
    dropped: number;                      // all the cash ever put on the floor (for the books)
    rattles: Record<string, number>;
    sabotaged: boolean;                   // the inverter, this blackout
    insured: Record<string, number>;      // the blackout each policy covers
    lockSlots: Record<string, number>;    // the Locksmith's locks (2 with a spare)
    whistleAt: Record<string, number>;
    lastOpen: Record<number, { who: string; blackout: number }>;
    lantern: Record<string, number>;      // the blackout a lantern is lit for
    summons: { to: string; until: number; came: boolean; ignored: boolean }[];
    alarms: Record<string, number>;       // alarms each Locksmith's locks set off
    bonus: number;                        // money the end-of-game bonuses added (for the books)
    stolen: Record<string, Record<string, number>>;   // real money each Thief took from each owner
    confiscated: number;                  // money the court took out of the game (for the books)
    events: GameEvent[];
    seq: number;
};

const zero = (): Money => ({ real: 0, fake: 0 });
const sum = (m: Money) => m.real + m.fake;
export const lockerTotal = (l: Locker) => l.bags.reduce((a, b) => a + sum(b), 0);
export const maxBags = (players: number) => (players <= 4 ? 2 : MAX_BAGS);
const emptyLocker = (): Locker => ({ owner: null, bags: [], lockedBy: null, dust: null, bell: false });
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const rolesInPlay = (g: Game) => [...new Set(Object.values(g.roles))];
export const hasRole = (g: Game, r: Role) => Object.values(g.roles).includes(r);
const whoIs = (g: Game, r: Role) => Object.keys(g.roles).filter((id) => g.roles[id] === r);

export function newLobby(now: number, pick: Pick = 'locksmith'): Game {
    return {
        phase: 'lobby', endsAt: 0, blackout: 0, pick, roles: {}, lockerOf: {}, lockers: Array.from({ length: CHAMBER + 1 }, emptyLocker),
        carry: {}, busy: {}, spent: {}, slowAt: SLOW_MIN, shopBy: null, phoneBy: {}, totals: null, deltas: null, baseTotals: {},
        items: {}, dustLeft: {}, dusted: {}, soft: {}, prints: [], lastPrint: {}, candles: [], marks: [], chamberDarkUntil: 0, pings: [],
        msgs: [], msgSeq: 0, ready: {}, court: null, drops: [], dropSeq: 0, dropped: 0, rattles: {}, sabotaged: false, insured: {}, lockSlots: {}, whistleAt: {}, lastOpen: {}, lantern: {}, summons: [], alarms: {}, bonus: 0, confiscated: 0, stolen: {}, 
        events: [{ at: now, to: 'all', text: 'Everyone in the lobby. Press Start when ready.' }], seq: 1,
    };
}

export function setPick(g: Game, pick: Pick): Game {
    if (g.phase !== 'lobby' || !['judge', 'locksmith', 'trader'].includes(pick)) return g;
    return { ...g, pick, seq: g.seq + 1 };
}

export function rolesFor(n: number, pick: Pick = 'locksmith'): Role[] {
    const r: Role[] = ['thief', 'watchman', 'detective'];
    const extras: Role[] = [pick, ...(['judge', 'locksmith', 'trader'] as Role[]).filter((x) => x !== pick)];
    for (let i = 0; i < 3 && r.length < n; i++) r.push(extras[i]);
    if (n >= 7) r.push('thief');
    while (r.length < n) r.push('plain');
    return r.slice(0, n);
}

const shuffle = <T,>(a: T[], rng: () => number) => {
    const b = [...a];
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
};

// Start a session with these players (at most eight: seven lockers and the Judge).
export function startSession(g: Game, ids: string[], now: number, rng = Math.random): Game {
    const players = ids.slice(0, MAX_PLAYERS);
    const roles: Record<string, Role> = {};
    shuffle(rolesFor(players.length, g.pick), rng).forEach((r, i) => (roles[players[i]] = r));
    const order = shuffle(LOCKER_ARCS.map((_, i) => i), rng);
    const lockers: Locker[] = Array.from({ length: CHAMBER + 1 }, emptyLocker);
    const lockerOf: Record<string, number> = {};
    let next = 0;
    for (const id of players) {
        const r = roles[id];
        const k = r === 'judge' ? CHAMBER : order[next++];
        lockerOf[id] = k;
        const start = r === 'thief' ? { real: START_MONEY - THIEF_FAKE, fake: THIEF_FAKE }
            : r === 'judge' ? { real: JUDGE_MONEY - JUDGE_FAKE, fake: JUDGE_FAKE }
            : { real: START_MONEY, fake: 0 };
        lockers[k] = { ...emptyLocker(), owner: id, bags: [start] };
    }
    const items: Game['items'] = {};
    const dustLeft: Record<string, number> = {};
    for (const id of players) {
        items[id] = roles[id] === 'watchman' ? { battery: 1 } : {};
        // nobody can deliver to the Judge without a Trader: one summons on the house
        if (roles[id] === 'judge' && !Object.values(roles).includes('trader')) items[id] = { summons: 1 };
        if (roles[id] === 'detective') dustLeft[id] = DUST_PER_BLACKOUT;
    }
    return {
        ...g, phase: 'intro', endsAt: now + INTRO_MS, blackout: 0, roles, lockerOf, lockers, ready: {}, court: null, drops: [], dropSeq: 0, dropped: 0, rattles: {}, sabotaged: false, insured: {}, lockSlots: {}, whistleAt: {}, lastOpen: {}, lantern: {}, summons: [], alarms: {}, bonus: 0, confiscated: 0, stolen: {}, 
        carry: Object.fromEntries(players.map((id) => [id, zero()])), busy: {}, spent: {}, totals: null, deltas: null, shopBy: null, phoneBy: {},
        baseTotals: Object.fromEntries(players.map((id) => [id, lockerTotal(lockers[lockerOf[id]])])),
        slowAt: Math.round((SLOW_MIN + rng() * (SLOW_MAX - SLOW_MIN)) / 100) * 100,
        items, dustLeft, dusted: {}, soft: {}, prints: [], lastPrint: {}, candles: [], marks: [], chamberDarkUntil: 0, pings: [],
        msgs: [], msgSeq: 0,
        events: [{ at: now, to: 'all', text: 'Roles are dealt. Look around before the lights go out.' }], seq: g.seq + 1,
    };
}

// Scatter envelopes across the hall (never in the chamber or right against the wall).
function newBlackout(g: Game, rng: () => number): Game {
    const n = Math.max(2, Math.round(Object.keys(g.roles).length * (DROP_WEIGHTS[g.blackout - 1] ?? 1)));
    const drops = [...g.drops];
    let dropSeq = g.dropSeq, dropped = g.dropped;
    for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2, r = CH_R + 40 + rng() * (R_WALK - CH_R - 90);
        const amount = Math.round((DROP_MIN + rng() * (DROP_MAX - DROP_MIN)) / 100) * 100;
        drops.push({ id: ++dropSeq, x: Math.round(CX + r * Math.cos(a)), y: Math.round(CY + r * Math.sin(a)), amount });
        dropped += amount;
    }
    const rattles = Object.fromEntries(whoIs(g, 'thief').map((id) => [id, RATTLES]));
    // last blackout's powder has washed off
    return { ...g, drops, dropSeq, dropped, rattles, sabotaged: false, dusted: {}, prints: [], lastPrint: {}, seq: g.seq + 1 };
}

// Envelopes one player can see: right at their feet (farther with a lantern),
// everyone when the lights are on.
export function dropsFor(g: Game, who: string, pawn: { x: number; y: number }): [number, number][] {
    if (!(g.phase === 'blackout' || g.phase === 'lit')) return [];
    const role = g.roles[who];
    if (role === 'judge') return [];
    // everyone sees envelopes only at their feet; a lantern (anyone can buy one) spots them from farther
    const see = g.phase === 'lit' ? Infinity : g.lantern[who] === g.blackout ? NIGHT_R : DROP_SEE + PAWN_R;
    return g.drops.filter((d) => Math.hypot(d.x - pawn.x, d.y - pawn.y) < see).map((d) => [d.x, d.y]);
}

// The ruler of the court: the Judge, or the Detective when there's no Judge.
export const rulerOf = (g: Game) => whoIs(g, 'judge')[0] ?? whoIs(g, 'detective')[0] ?? null;

// ── Where you're standing ───────────────────────────────────────────
const angleOf = (x: number, y: number) => { const a = (Math.atan2(y - CY, x - CX) * 180) / Math.PI; return a < 0 ? a + 360 : a; };
const atWall = (p: { x: number; y: number }) => Math.hypot(p.x - CX, p.y - CY) >= R_WALK - PAWN_R - REACH;
const inArc = (a: number, [a1, a2]: [number, number]) => (a1 < 0 ? a >= a1 + 360 || a <= a2 : a >= a1 && a <= a2);
export function lockerAt(p: { x: number; y: number }): number | null {
    if (inChamber(p.x, p.y)) return CHAMBER;
    if (!atWall(p)) return null;
    const a = angleOf(p.x, p.y);
    const i = LOCKER_ARCS.findIndex((arc) => inArc(a, arc));
    return i < 0 ? null : i;
}
export const atShop = (p: { x: number; y: number }) => atWall(p) && inArc(angleOf(p.x, p.y), SHOP_ARC);
export const atInverter = (p: { x: number; y: number }) => Math.hypot(p.x - INVERTER.x, p.y - INVERTER.y) < 34;
export const boothsOpen = (players: number) => (players >= 5 ? 2 : 1);
export function phoneAt(p: { x: number; y: number }, players: number): Phone | null {
    if (inChamber(p.x, p.y)) return 'chamber';
    if (!atWall(p)) return null;
    const a = angleOf(p.x, p.y);
    for (let i = 0; i < boothsOpen(players); i++) if (inArc(a, [BOOTHS[i] - BOOTH_HALF, BOOTHS[i] + BOOTH_HALF])) return `booth${i}` as Phone;
    return null;
}
// A point in front of a locker, the shop or a booth, for bots and the tutorial.
export function spotFor(arc: [number, number]): { x: number; y: number } {
    const a = (((arc[0] + arc[1]) / 2) * Math.PI) / 180;
    const r = R_WALK - PAWN_R - 6;
    return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
}
type Pawns = Map<string, Pawn>;
// The Trader standing next to you, if any.
export function traderNear(g: Game, who: string, pawn: { x: number; y: number }, pawns?: Pawns): string | null {
    if (!pawns) return null;
    for (const t of whoIs(g, 'trader')) {
        const tp = pawns.get(t);
        if (t !== who && tp && Math.hypot(tp.x - pawn.x, tp.y - pawn.y) < NEAR_R + 6) return t;
    }
    return null;
}

// ── Actions ─────────────────────────────────────────────────────────
export type CallTo = { id: string } | { role: Role } | { reply: number } | { all: true };
export type Act =
    | { k: 'move'; from: number; to: number; amount: number }
    | { k: 'rob'; bag: number; quiet?: boolean }
    | { k: 'rattle'; locker: number }             // the Thief: a fake doorbell ring
    | { k: 'sabotage' }                           // the Thief, at the inverter
    | { k: 'deposit'; bag: number }
    | { k: 'plant'; bag: number; real: boolean; amount: number }
    | { k: 'lock' }
    | { k: 'buy'; item?: ItemKind }               // at the shop; no item = a bag
    | { k: 'trade'; item: ItemKind }              // from the Trader in person
    | { k: 'bag' }                                // the Judge's free bags
    | { k: 'use'; item: ItemKind; target?: string }
    | { k: 'dust'; at: 'person' | 'locker' }
    | { k: 'call'; to: CallTo; text: string; money: number }
    | { k: 'ready' }                              // done with the tour
    | { k: 'accuse'; who: string | null }         // null: accuse nobody
    | { k: 'rule'; who: string; guilty: boolean }
    | { k: 'appeal'; who: string }
    | { k: 'vote'; who: string; rigged: boolean }
    | { k: 'guess'; who: string | null; role?: Role }   // null: I'm done guessing
    | { k: 'cancel' };

export type ActResult = { ok: true; g: Game } | { ok: false; reason: string };

const canAct = (g: Game) => g.phase === 'blackout' || g.phase === 'lit';

// Take `amount` out of a bag: fake notes go first.
function takeFrom(m: Money, amount: number): Money {
    const fake = Math.min(m.fake, amount);
    const real = Math.min(m.real, amount - fake);
    m.fake -= fake; m.real -= real;
    return { real, fake };
}
// Pay out of a whole locker, fullest bag first. Returns null if there isn't enough.
function payFrom(l: Locker, amount: number): Money | null {
    if (lockerTotal(l) < amount) return null;
    const out = zero();
    let left = amount;
    for (const bag of [...l.bags].sort((a, b) => sum(b) - sum(a))) {
        if (left <= 0) break;
        const got = takeFrom(bag, left);
        out.real += got.real; out.fake += got.fake; left -= sum(got);
    }
    return out;
}
const priceOf = (item: ItemKind | 'bag') => (item === 'bag' ? BAG_PRICE : ITEMS[item].price);
// What a player may buy: general items, plus their own role's prop.
export const itemsFor = (g: Game, role: Role | null, atCounter = false) =>
    ITEM_KINDS.filter((k) => { const it = ITEMS[k]; return (!it.who || it.who === role) && (!it.needs || hasRole(g, it.needs)) && !(atCounter && it.trader); });
const cleanText = (t: unknown) => String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MSG_MAX);

export function act(g: Game, who: string, pawn: Pawn, a: Act, now: number, pawns?: Pawns): ActResult {
    if (a.k === 'cancel') {
        if (!g.busy[who]) return { ok: false, reason: 'Nothing to stop.' };
        return { ok: true, g: dropBusy(g, who) };
    }
    if (!(who in g.roles)) return { ok: false, reason: 'You are watching this session.' };
    if (a.k === 'ready') {
        if (g.phase !== 'intro' || g.ready[who]) return { ok: false, reason: 'Not now.' };
        return { ok: true, g: { ...g, ready: { ...g.ready, [who]: true }, seq: g.seq + 1 } };
    }
    if (a.k === 'accuse' || a.k === 'rule' || a.k === 'appeal' || a.k === 'vote' || a.k === 'guess') return courtAct(g, who, a, now);
    if (!canAct(g) && !(a.k === 'call' && g.phase === 'court')) return { ok: false, reason: 'Not now.' };
    if (g.busy[who]) return { ok: false, reason: 'Finish what you are doing first.' };
    const role = g.roles[who];
    const mine = g.lockerOf[who];
    const n = Object.keys(g.roles).length;
    const busy = (b: Busy): ActResult => ({ ok: true, g: { ...g, busy: { ...g.busy, [who]: b }, seq: g.seq + 1 } });

    switch (a.k) {
        case 'buy': {
            if (!atShop(pawn)) return { ok: false, reason: 'Go to the shop counter.' };
            if (g.shopBy && g.shopBy !== who) return { ok: false, reason: 'Someone is already buying. Wait your turn.' };
            const item = a.item ?? 'bag';
            if (item !== 'bag' && !itemsFor(g, role, true).includes(item)) return { ok: false, reason: ITEMS[item]?.trader ? 'Only the Trader sells that.' : 'Not for you.' };
            const own = g.lockers[mine];
            if (item === 'bag' && own.bags.length >= maxBags(n)) return { ok: false, reason: 'Your locker is full of bags.' };
            if (lockerTotal(own) < priceOf(item)) return { ok: false, reason: 'Not enough money in your locker.' };
            return { ok: true, g: { ...g, shopBy: who, busy: { ...g.busy, [who]: { kind: 'buy', until: now + BUY_MS, locker: mine, item } }, seq: g.seq + 1 } };
        }
        case 'trade': {
            const t = traderNear(g, who, pawn, pawns);
            if (!t) return { ok: false, reason: 'The Trader has walked off.' };
            if (!itemsFor(g, role).includes(a.item)) return { ok: false, reason: 'Not for you.' };
            if (lockerTotal(g.lockers[mine]) < priceOf(a.item)) return { ok: false, reason: 'Not enough money in your locker.' };
            return busy({ kind: 'trade', until: now + TRADE_MS, locker: mine, item: a.item, trader: t });
        }
        case 'bag': {
            if (role !== 'judge') return { ok: false, reason: 'Only the Judge gets free bags.' };
            if (g.lockers[CHAMBER].bags.length >= maxBags(n)) return { ok: false, reason: 'Your strongbox is full of bags.' };
            return busy({ kind: 'bag', until: now + 1000, locker: CHAMBER });
        }
        case 'use': return useItem(g, who, pawn, a.item, now, a.target);
        case 'rattle': {
            if (role !== 'thief') return { ok: false, reason: 'Only the Thief carries a rattle.' };
            if (g.phase !== 'blackout') return { ok: false, reason: 'Only works in the dark.' };
            const left = g.rattles[who] ?? 0;
            if (left <= 0) return { ok: false, reason: 'No rattles left this blackout.' };
            const l = g.lockers[a.locker];
            if (!l || a.locker === CHAMBER) return { ok: false, reason: 'Pick a locker.' };
            const at = spotFor(LOCKER_ARCS[a.locker]);
            const events = [...g.events, { at: now, to: who, text: `🪇 A ring at locker #${a.locker + 1}. That should draw them over.` }];
            if (l.bell && l.owner && l.owner !== who) events.push({ at: now, to: l.owner, text: '🔔 Ding! Someone opened your locker.' });
            return { ok: true, g: { ...g, rattles: { ...g.rattles, [who]: left - 1 }, pings: [...g.pings, { x: Math.round(at.x), y: Math.round(at.y), at: now }], events: events.slice(-40), seq: g.seq + 1 } };
        }
        case 'sabotage': {
            if (role !== 'thief') return { ok: false, reason: 'Only the Thief would do that.' };
            if (g.phase !== 'blackout') return { ok: false, reason: 'Only works in the dark.' };
            if (g.sabotaged) return { ok: false, reason: 'Already tampered with this blackout.' };
            if (!atInverter(pawn)) return { ok: false, reason: 'Go to the inverter in the chamber.' };
            if (!hasRole(g, 'watchman')) return { ok: false, reason: 'No torch to spoil.' };
            return busy({ kind: 'sabotage', until: now + SABOTAGE_MS, locker: -1 });
        }
        case 'dust': return dust(g, who, pawn, a.at, now, pawns);
        case 'call': {
            const phone = phoneAt(pawn, n);
            if (!phone) return { ok: false, reason: 'Phones are in the booths and the Judge\u2019s chamber.' };
            if (g.phoneBy[phone] && g.phoneBy[phone] !== who) return { ok: false, reason: 'Someone is on this phone.' };
            const text = cleanText(a.text);
            const money = Math.max(0, Math.round((+a.money || 0) / STEP) * STEP);
            if (!text && !money) return { ok: false, reason: 'Write something, or send money.' };
            if (money > lockerTotal(g.lockers[mine])) return { ok: false, reason: 'Not that much in your locker.' };
            let to: string[] = [];
            let replyTo: number | null = null;
            if ('id' in a.to) to = a.to.id in g.roles && a.to.id !== who ? [a.to.id] : [];
            else if ('role' in a.to) to = whoIs(g, a.to.role).filter((id) => id !== who);
            else if ('all' in a.to) to = Object.keys(g.roles).filter((id) => id !== who);
            else if ('reply' in a.to) {
                const r = (a.to as { reply: number }).reply;
                const m = g.msgs.find((x) => x.id === r && x.to === who);
                if (m) { to = [m.from]; replyTo = m.id; }
            }
            if (!to.length) return { ok: false, reason: 'Nobody to send that to.' };
            if (money && to.length > 1) return { ok: false, reason: 'Send money to one person at a time.' };
            const all = 'all' in a.to;
            // notices to everyone are signed with the role for the Watchman, Detective and Judge
            const sign = all && (role === 'watchman' || role === 'detective' || role === 'judge') ? role : null;
            const msg = { to: to.join(','), from: who, text, money, via: phone === 'chamber' ? 'chamber' as const : 'booth' as const, replyTo, all, sign };
            return { ok: true, g: { ...g, phoneBy: { ...g.phoneBy, [phone]: who }, busy: { ...g.busy, [who]: { kind: 'call', until: now + CALL_MS, locker: -1, phone, msg } }, seq: g.seq + 1 } };
        }
    }

    const k = lockerAt(pawn);
    if (k === null) return { ok: false, reason: 'Stand at a locker.' };
    const l = g.lockers[k];
    if (!l.owner) return { ok: false, reason: k === CHAMBER ? 'There is no strongbox here tonight.' : 'This locker is empty.' };
    const isMine = k === mine;

    switch (a.k) {
        case 'move': {
            if (!isMine) return { ok: false, reason: 'Not your locker.' };
            const nb = l.bags.length;
            if (a.from === a.to || a.from < 0 || a.to < 0 || a.from >= nb || a.to >= nb) return { ok: false, reason: 'Pick two of your bags.' };
            const amount = Math.max(STEP, Math.round(a.amount / STEP) * STEP);
            if (sum(l.bags[a.from]) <= 0) return { ok: false, reason: 'That bag is empty.' };
            const steps = Math.ceil(Math.min(amount, sum(l.bags[a.from])) / STEP);
            return busy({ kind: 'move', until: now + steps * MOVE_MS, locker: k, bag: a.from, to: a.to, amount });
        }
        case 'rob': {
            if (role !== 'thief') return { ok: false, reason: 'Only the Thief opens other lockers.' };
            if (isMine) return { ok: false, reason: 'This is your own locker.' };
            if ((g.spent[who] ?? []).includes(k)) return { ok: false, reason: 'You already tried this one tonight.' };
            if (a.bag < 0 || a.bag >= l.bags.length) return { ok: false, reason: 'Pick a bag.' };
            if (l.lockedBy && !(g.items[who]?.lockpick)) return { ok: true, g: alarm(g, who, k, now) };
            if (l.lockedBy) return pick(g, who, k, now, { kind: 'rob', until: now + (a.quiet ? ROB_QUIET_MS : ROB_MS), locker: k, bag: a.bag, quiet: !!a.quiet });
            return busy({ kind: 'rob', until: now + (a.quiet ? ROB_QUIET_MS : ROB_MS), locker: k, bag: a.bag, quiet: !!a.quiet });
        }
        case 'deposit': {
            if (!isMine) return { ok: false, reason: 'Hide it in your own locker.' };
            if (sum(g.carry[who] ?? zero()) <= 0) return { ok: false, reason: 'You are not carrying anything.' };
            if (a.bag < 0 || a.bag >= l.bags.length) return { ok: false, reason: 'Pick a bag.' };
            return busy({ kind: 'deposit', until: now + DEPOSIT_MS, locker: k, bag: a.bag });
        }
        case 'plant': {
            if (role !== 'thief') return { ok: false, reason: 'Only the Thief plants money.' };
            if (isMine) return { ok: false, reason: 'Plant it in someone else\u2019s locker.' };
            const have = a.real ? g.carry[who]?.real ?? 0 : g.carry[who]?.fake ?? 0;
            const amount = Math.min(have, Math.max(STEP, Math.round(a.amount / STEP) * STEP));
            if (amount <= 0) return { ok: false, reason: a.real ? 'You carry no real money.' : 'You carry no fake notes.' };
            if (a.bag < 0 || a.bag >= l.bags.length) return { ok: false, reason: 'Pick a bag.' };
            if (l.lockedBy && !(g.items[who]?.lockpick)) return { ok: true, g: alarm(g, who, k, now) };
            if (l.lockedBy) return pick(g, who, k, now, { kind: 'plant', until: now + PLANT_MS, locker: k, bag: a.bag, real: a.real, amount });
            return busy({ kind: 'plant', until: now + PLANT_MS, locker: k, bag: a.bag, real: a.real, amount });
        }
        case 'lock': {
            if (role !== 'locksmith') return { ok: false, reason: 'Only the Locksmith fits locks.' };
            if (l.lockedBy === who) return { ok: false, reason: 'Already locked by you.' };
            return busy({ kind: 'lock', until: now + LOCK_MS, locker: k });
        }
    }
    return { ok: false, reason: 'Unknown action.' };
}

// The Thief's lockpick: the lock comes off quietly, and its Locksmith finds out later.
function pick(g: Game, who: string, k: number, now: number, b: Busy): ActResult {
    const smith = g.lockers[k].lockedBy!;
    const lockers = g.lockers.map((l, i) => (i === k ? { ...l, lockedBy: null } : l));
    const items = { ...g.items, [who]: { ...g.items[who], lockpick: (g.items[who]?.lockpick ?? 1) - 1 } };
    const events = [...g.events, { at: now, to: smith, text: `🔓 Your lock on ${k === CHAMBER ? 'the strongbox' : 'locker #' + (k + 1)} was picked!` }, { at: now, to: who, text: '🪛 Picked. No alarm.' }].slice(-40);
    return { ok: true, g: { ...g, lockers, items, events, busy: { ...g.busy, [who]: b }, seq: g.seq + 1 } };
}

function useItem(g: Game, who: string, pawn: Pawn, item: ItemKind, now: number, target?: string): ActResult {
    const have = g.items[who]?.[item] ?? 0;
    if (!ITEMS[item]) return { ok: false, reason: 'Unknown item.' };
    if (have <= 0) return { ok: false, reason: `You have no ${ITEMS[item].name.toLowerCase()}.` };
    const role = g.roles[who];
    const spend = (x: Game): Game => ({ ...x, items: { ...x.items, [who]: { ...x.items[who], [item]: have - 1 } }, seq: x.seq + 1 });
    const tell = (x: Game, text: string, to: string = who): Game => ({ ...x, events: [...x.events, { at: now, to, text }].slice(-40) });
    switch (item) {
        case 'battery':
            if (role !== 'watchman') return { ok: false, reason: 'Only the Watchman\u2019s torch takes batteries.' };
            if (pawn.battery > 0.95) return { ok: false, reason: 'Your battery is still full.' };
            return { ok: true, g: { ...g, busy: { ...g.busy, [who]: { kind: 'swap', until: now + SWAP_MS, locker: -1 } }, seq: g.seq + 1 } };
        case 'doorbell': {
            const k = lockerAt(pawn);
            if (k !== g.lockerOf[who]) return { ok: false, reason: 'Fit it at your own locker.' };
            if (g.lockers[k].bell) return { ok: false, reason: 'Your locker already has a doorbell.' };
            const lockers = g.lockers.map((l, i) => (i === k ? { ...l, bell: true } : l));
            return { ok: true, g: tell(spend({ ...g, lockers }), '🔔 Doorbell fitted. It rings if anyone else opens your locker.') };
        }
        case 'shoes':
            if (g.soft[who]) return { ok: false, reason: 'You are already wearing them.' };
            return { ok: true, g: tell(spend({ ...g, soft: { ...g.soft, [who]: true } }), '🥿 Soft shoes on: no more prints.') };
        case 'lantern':
            if (g.phase !== 'blackout') return { ok: false, reason: 'Save it for the dark.' };
            if (g.lantern[who] === g.blackout) return { ok: false, reason: 'Your lantern is already lit.' };
            return { ok: true, g: tell(spend({ ...g, lantern: { ...g.lantern, [who]: g.blackout } }), '🏮 Lantern lit: you can spot envelopes from farther now.') };
        case 'whistle': {
            if (role !== 'watchman') return { ok: false, reason: 'Only the Watchman has a whistle.' };
            if (now - (g.whistleAt[who] ?? -1e9) < WHISTLE_GAP_MS) return { ok: false, reason: 'Catch your breath first.' };
            const pings = [...g.pings, { x: Math.round(pawn.x), y: Math.round(pawn.y), at: now, loud: true }];
            // the whistle is kept, not used up
            return { ok: true, g: tell({ ...g, pings, whistleAt: { ...g.whistleAt, [who]: now }, seq: g.seq + 1 }, '📯 The Watchman blew his whistle!', 'all') };
        }
        case 'kit': {
            if (role !== 'detective') return { ok: false, reason: 'Only the Detective can read prints.' };
            const k = lockerAt(pawn);
            if (k === null || !g.lockers[k].owner) return { ok: false, reason: 'Stand at a locker.' };
            const last = g.lastOpen[k];
            const where = k === CHAMBER ? 'The strongbox' : `Locker #${k + 1}`;
            const text = !last || last.blackout !== g.blackout ? `🔍 ${where}: nobody has opened it since the lights went out.`
                : last.who === g.lockers[k].owner ? `🔍 ${where}: last opened by its owner.` : `🔍 ${where}: last opened by SOMEONE ELSE!`;
            return { ok: true, g: tell(spend(g), text) };
        }
        case 'spare':
            if (role !== 'locksmith') return { ok: false, reason: 'Only the Locksmith fits locks.' };
            return { ok: true, g: tell(spend({ ...g, lockSlots: { ...g.lockSlots, [who]: (g.lockSlots[who] ?? 1) + 1 } }), `🔐 You can keep ${(g.lockSlots[who] ?? 1) + 1} lockers locked at once.`) };
        case 'lockpick':
            return { ok: false, reason: 'It works by itself when you open a locked locker.' };
        case 'dim':
            if (role !== 'thief') return { ok: false, reason: 'Only the Thief would do that.' };
            if (!hasRole(g, 'judge')) return { ok: false, reason: 'No Judge tonight.' };
            if (g.phase !== 'blackout') return { ok: false, reason: 'Only works in a blackout.' };
            return { ok: true, g: tell(spend({ ...g, chamberDarkUntil: now + DIM_MS }), '🌚 The Judge\u2019s chamber has gone dark!', 'all') };
        case 'summons': {
            if (role !== 'judge') return { ok: false, reason: 'Only the Judge can summon.' };
            if (g.phase !== 'blackout' && g.phase !== 'lit') return { ok: false, reason: 'Not now.' };
            if (!target || !(target in g.roles) || target === who) return { ok: false, reason: 'Pick who to summon.' };
            if (g.summons.some((x) => x.to === target && !x.came && !x.ignored)) return { ok: false, reason: 'Already summoned.' };
            const x = spend({ ...g, summons: [...g.summons, { to: target, until: now + SUMMONS_MS, came: false, ignored: false }] });
            return { ok: true, g: tell(tell(x, '📜 Summons sent. 30 seconds.'), '📜 The Judge summons you to the chamber! You have 30 seconds. Ignoring it will show in court.', target) };
        }
        case 'insurance':
            return { ok: false, reason: 'Insurance works by itself.' };
    }
    return { ok: false, reason: 'Unknown item.' };
}

// The Detective's UV powder: on the person next to you, or on the locker
// you're standing at (whoever opens it next picks the powder up).
function dust(g: Game, who: string, pawn: Pawn, at: 'person' | 'locker', now: number, pawns?: Pawns): ActResult {
    if (g.roles[who] !== 'detective') return { ok: false, reason: 'Only the Detective carries powder.' };
    const left = g.dustLeft[who] ?? 0;
    if (left <= 0) return { ok: false, reason: 'Out of powder until the next blackout.' };
    const spend = { ...g.dustLeft, [who]: left - 1 };
    const tell = (text: string) => [...g.events, { at: now, to: who, text }].slice(-40);
    if (at === 'locker') {
        const k = lockerAt(pawn);
        if (k === null || !g.lockers[k].owner) return { ok: false, reason: 'Stand at a locker.' };
        if (g.lockers[k].dust) return { ok: false, reason: 'Already powdered.' };
        const lockers = g.lockers.map((l, i) => (i === k ? { ...l, dust: who } : l));
        return { ok: true, g: { ...g, lockers, dustLeft: spend, events: tell(`🧪 Locker #${k + 1} is powdered. Whoever opens it next will leave glowing prints.`), seq: g.seq + 1 } };
    }
    let best: string | null = null, bestD = NEAR_R + 8;
    for (const [id, p] of pawns ?? []) {
        if (id === who || !(id in g.roles)) continue;
        const d = Math.hypot(p.x - pawn.x, p.y - pawn.y);
        if (d < bestD) { best = id; bestD = d; }
    }
    if (!best) return { ok: false, reason: 'Nobody close enough to powder.' };
    if (g.dusted[best]) return { ok: false, reason: 'They are already powdered.' };
    return { ok: true, g: { ...g, dusted: { ...g.dusted, [best]: 1 }, dustLeft: spend, events: tell('🧪 Powdered! Their steps glow for you now, and you\u2019ll know them when the lights come on.'), seq: g.seq + 1 } };
}

// The Thief touched a locked locker: the alarm brings the lights back at
// once, and only the Locksmith learns who it was.
function alarm(g: Game, thief: string, k: number, now: number): Game {
    const smith = g.lockers[k].lockedBy!;
    const lockers = g.lockers.map((l, i) => (i === k ? { ...l, lockedBy: null } : l));
    const busy = { ...g.busy }; delete busy[thief];
    const next = { ...g, lockers, busy, alarms: { ...g.alarms, [smith]: (g.alarms[smith] ?? 0) + 1 } };
    const lit = toLit(next, now, true);
    const where = k === CHAMBER ? 'the Judge\u2019s strongbox' : `locker #${k + 1}`;
    return { ...lit, events: [...lit.events, { at: now, to: smith, text: `🚨 Your alarm caught someone at ${where}. It was ${'{name:' + thief + '}'}.` }] };
}

// The totals now, how they changed since the last lights-on, and the new base.
function showTotals(g: Game): Pick3 {
    const totals = totalsOf(g);
    const deltas = Object.fromEntries(Object.entries(totals).map(([id, t]) => [id, t - (g.baseTotals[id] ?? t)]));
    return { totals, deltas, baseTotals: totals };
}
type Pick3 = { totals: Record<string, number>; deltas: Record<string, number>; baseTotals: Record<string, number> };

function totalsOf(g: Game): Record<string, number> {
    const totals: Record<string, number> = {};
    for (const id of Object.keys(g.roles)) totals[id] = lockerTotal(g.lockers[g.lockerOf[id]]);
    return totals;
}

function toLit(g0: Game, now: number, byAlarm = false): Game {
    // lost and found: cash nobody picked up goes to the Trader
    let g = g0;
    const trader = whoIs(g, 'trader')[0];
    if (trader && g.drops.length && g.phase === 'blackout') {
        const amount = g.drops.reduce((a, d) => a + d.amount, 0);
        const lockers = g.lockers.map((l, i) => (i === g.lockerOf[trader] ? { ...l, bags: l.bags.map((m, j) => (j === 0 ? { ...m, real: m.real + amount } : m)) } : l));
        g = { ...g, lockers, drops: [], events: [...g.events, { at: now, to: trader, text: `📦 Lost and found: ${inr(amount)} of unclaimed cash is yours.` }] };
    }
    // anything half-done in the dark stops when the lights come on; candles go out
    return {
        ...g, phase: 'lit', endsAt: now + LIT_MS, ...showTotals(g), busy: {}, shopBy: null, phoneBy: {}, spent: {}, candles: [], chamberDarkUntil: 0,
        events: [...g.events, { at: now, to: 'all', text: byAlarm ? '🚨 An alarm! The lights are back on.' : '💡 The lights are back on.' }].slice(-40), seq: g.seq + 1,
    };
}

// Is a busy player still where their action needs them?
function stillThere(g: Game, who: string, b: Busy, p: Pawn, pawns: Pawns): boolean {
    switch (b.kind) {
        case 'buy': return atShop(p);
        case 'trade': { const t = b.trader ? pawns.get(b.trader) : undefined; return !!t && Math.hypot(t.x - p.x, t.y - p.y) < NEAR_R + 14; }
        case 'call': return phoneAt(p, Object.keys(g.roles).length) === b.phone;
        case 'swap': return true;
        case 'sabotage': return atInverter(p);
        default: return lockerAt(p) === b.locker;
    }
}

// Finish timed actions, lay prints, and move the session along. Call every tick.
export function tick(g: Game, pawns: Pawns, now: number, rng: () => number = Math.random): Game {
    let out = g;
    const wasBlackout = g.phase === 'blackout' ? g.blackout : 0;
    if (out.phase === 'blackout' || out.phase === 'lit') {
        for (const [who, b] of Object.entries(out.busy)) {
            const p = pawns.get(who);
            // walked off, or gone: the action stops
            if (!p || !stillThere(out, who, b, p, pawns)) { out = dropBusy(out, who); continue; }
            if (now >= b.until) out = finish(out, who, b, now, p, pawns);
        }
        // glowing prints behind everyone the Detective powdered
        let prints = out.prints, lastPrint = out.lastPrint, changed = false;
        for (const id of Object.keys(out.dusted)) {
            const p = pawns.get(id);
            if (!p || out.soft[id]) continue;
            const last = lastPrint[id];
            if (last && (now - last.at < PRINT_EVERY_MS || Math.hypot(p.x - last.x, p.y - last.y) < 10)) continue;
            const pt = { x: Math.round(p.x), y: Math.round(p.y), at: now, gen: out.dusted[id] };
            if (!changed) { prints = prints.filter((q) => now - q.at < PRINT_LIFE_MS); lastPrint = { ...lastPrint }; changed = true; }
            prints = [...prints, pt];
            lastPrint[id] = pt;
        }
        if (changed) out = { ...out, prints, lastPrint };   // no seq bump: prints go out with the snapshots
        // powder rubs off on whoever a powdered person bumps into (one step only),
        // and the Detective is told who
        for (const id of Object.keys(out.dusted)) {
            if (out.dusted[id] !== 1) continue;
            const p = pawns.get(id);
            if (!p) continue;
            for (const [oid, q] of pawns) {
                if (oid === id || !(oid in out.roles) || out.dusted[oid] || out.roles[oid] === 'detective') continue;
                if (Math.hypot(q.x - p.x, q.y - p.y) > PAWN_R * 2 + 6) continue;
                const told = whoIs(out, 'detective').map((d) => ({ at: now, to: d, text: `🧪 Your powder rubbed off on ${'{name:' + oid + '}'}. Their prints show pink.` }));
                out = { ...out, dusted: { ...out.dusted, [oid]: 2 }, events: [...out.events, ...told].slice(-40), seq: out.seq + 1 };
            }
        }
        // summons: did they come?
        if (out.summons.some((x) => !x.came && !x.ignored)) {
            const judge = whoIs(out, 'judge')[0];
            const summons = out.summons.map((x) => {
                if (x.came || x.ignored) return x;
                const q = pawns.get(x.to);
                if (q && inChamber(q.x, q.y)) return { ...x, came: true };
                if (now > x.until) return { ...x, ignored: true };
                return x;
            });
            const events = [...out.events];
            summons.forEach((x, i) => {
                if (x.ignored && !out.summons[i].ignored && judge) events.push({ at: now, to: judge, text: `📜 ${'{name:' + x.to + '}'} ignored your summons. The court will hear of it.` });
                if (x.came && !out.summons[i].came && judge) events.push({ at: now, to: judge, text: `📜 ${'{name:' + x.to + '}'} answered your summons.` });
            });
            out = { ...out, summons, events: events.slice(-40), seq: out.seq + 1 };
        }
        // walking onto an envelope picks it up
        if (out.drops.length) {
            for (const [id, p] of pawns) {
                if (!(id in out.roles) || p.confined) continue;
                const d = out.drops.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < DROP_GRAB);
                if (!d) continue;
                const c = out.carry[id] ?? zero();
                out = {
                    ...out, drops: out.drops.filter((q) => q !== d), carry: { ...out.carry, [id]: { ...c, real: c.real + d.amount } },
                    events: [...out.events, { at: now, to: id, text: `✉️ You found ${inr(d.amount)}! Bank it in your locker.` }].slice(-40), seq: out.seq + 1,
                };
            }
        }
        if (out.pings.length && now - out.pings[0].at > 2500) out = { ...out, pings: out.pings.filter((q) => now - q.at <= 2500) };
    }
    if (out.phase === 'intro') {
        // everyone with a phone has tapped Ready (bots are always ready), or time's up
        const bots = Object.keys(out.roles).filter((id) => pawns.get(id)?.bot && !out.ready[id]);
        if (bots.length) out = { ...out, ready: { ...out.ready, ...Object.fromEntries(bots.map((id) => [id, true as const])) }, seq: out.seq + 1 };
        const people = Object.keys(out.roles).filter((id) => pawns.get(id) && !pawns.get(id)!.bot);
        if (now >= out.endsAt || people.every((id) => out.ready[id])) out = { ...out, phase: 'blackout', blackout: 1, endsAt: now + blackoutMs(1), events: [...out.events, { at: now, to: 'all', text: 'Lights out!' }].slice(-40), seq: out.seq + 1 };
    } else if (out.phase === 'court') out = courtTick(out, now);
    else if (out.phase === 'blackout' && now >= out.endsAt) out = toLit(out, now);
    else if (out.phase === 'lit' && now >= out.endsAt) {
        if (out.blackout >= BLACKOUTS) out = toCourt(out, now);
        else {
            const dustLeft = Object.fromEntries(Object.keys(out.dustLeft).map((id) => [id, DUST_PER_BLACKOUT]));
            out = { ...out, phase: 'blackout', blackout: out.blackout + 1, endsAt: now + blackoutMs(out.blackout + 1), totals: null, deltas: null, busy: {}, dustLeft, events: [...out.events, { at: now, to: 'all', text: 'Lights out!' }], seq: out.seq + 1 };
        }
    } else if (out.phase === 'over' && now >= out.endsAt) out = { ...newLobby(now, out.pick), seq: out.seq + 1 };
    // a new blackout: fresh envelopes on the floor, fresh rattles, the inverter mended
    if (out.phase === 'blackout' && out.blackout !== wasBlackout) out = newBlackout(out, rng);
    // the slowdown and the Judge's confinement are part of the movement rules
    const session = out.phase !== 'lobby' && out.phase !== 'over';
    for (const [id, p] of pawns) {
        p.frozen = !!out.busy[id];
        p.speed = sum(out.carry[id] ?? zero()) > out.slowAt ? SLOW_SPEED : SPEED;
        p.confined = session && out.roles[id] === 'judge';
    }
    return out;
}

function dropBusy(g: Game, who: string): Game {
    const b = g.busy[who];
    const busy = { ...g.busy }; delete busy[who];
    const phoneBy = { ...g.phoneBy };
    if (b?.phone && phoneBy[b.phone] === who) delete phoneBy[b.phone];
    return { ...g, busy, phoneBy, shopBy: g.shopBy === who ? null : g.shopBy, seq: g.seq + 1 };
}

function finish(g: Game, who: string, b: Busy, now: number, pawn: Pawn, pawns?: Pawns): Game {
    const lockers = g.lockers.map((l) => ({ ...l, bags: l.bags.map((m) => ({ ...m })) }));
    const carry = { ...g.carry, [who]: { ...(g.carry[who] ?? zero()) } };
    const events = [...g.events];
    const spent = { ...g.spent };
    const items = { ...g.items };
    let dusted = g.dusted;
    let pings = g.pings;
    let msgs = g.msgs, msgSeq = g.msgSeq;
    let insured = g.insured;
    let stolen = g.stolen;
    const lastOpen = { ...g.lastOpen };
    if (b.locker >= 0 && (b.kind === 'move' || b.kind === 'rob' || b.kind === 'deposit' || b.kind === 'plant')) lastOpen[b.locker] = { who, blackout: g.blackout };
    let shopBy = g.shopBy;
    const phoneBy = { ...g.phoneBy };
    const l = b.locker >= 0 ? lockers[b.locker] : null;
    const tell = (text: string, to: string = who) => events.push({ at: now, to, text });
    // opening a locker picks up the Detective's powder and rings its doorbell
    const touched = () => {
        if (!l) return;
        if (l.dust && l.dust !== who) {
            tell(`🧪 Someone opened powdered locker ${b.locker === CHAMBER ? '(the strongbox)' : '#' + (b.locker + 1)}. Follow the glowing prints.`, l.dust);
            dusted = { ...dusted, [who]: 1 };
            l.dust = null;
        }
        if (l.bell && l.owner && l.owner !== who) {
            tell(`🔔 Ding! Someone opened your locker.`, l.owner);
            pings = [...pings, { x: Math.round(pawn.x), y: Math.round(pawn.y), at: now }];
        }
    };
    const give = (item: ItemKind) => { items[who] = { ...items[who], [item]: (items[who]?.[item] ?? 0) + 1 }; };
    const payTrader = (got: Money, item: ItemKind | 'bag', where: string) => {
        const traders = whoIs(g, 'trader');
        if (!traders.length) return;
        const t = traders[0];
        const tb = lockers[g.lockerOf[t]].bags[0];
        tb.real += got.real; tb.fake += got.fake;
        if (t !== who) tell(`🧾 ${'{name:' + who + '}'} bought ${item === 'bag' ? 'a bag' : 'a ' + ITEMS[item].name.toLowerCase()} ${where}. +${inr(sum(got))}`, t);
    };
    switch (b.kind) {
        case 'move': {
            const got = takeFrom(l!.bags[b.bag!], b.amount!);
            l!.bags[b.to!].real += got.real; l!.bags[b.to!].fake += got.fake;
            break;
        }
        case 'rob': {
            const bag = l!.bags[b.bag!];
            const got = { ...bag };
            bag.real = 0; bag.fake = 0;
            carry[who].real += got.real; carry[who].fake += got.fake;
            if (l!.owner && got.real > 0) stolen = { ...stolen, [who]: { ...(stolen[who] ?? {}), [l!.owner]: (stolen[who]?.[l!.owner] ?? 0) + got.real } };
            spent[who] = [...(spent[who] ?? []), b.locker];
            tell(sum(got) > 0 ? `You grabbed ${inr(sum(got))}.` : 'Empty bag! Try another locker.');
            touched();
            // insurance: the Trader pays back half, in real money
            const owner = l!.owner;
            const trader = whoIs(g, 'trader')[0];
            if (owner && trader && owner !== trader && insured[owner] === g.blackout && sum(got) > 0) {
                const tl = lockers[g.lockerOf[trader]];
                const want = Math.floor((sum(got) * INSURANCE_SHARE) / 100) * 100;
                let left = Math.min(want, tl.bags.reduce((a, m) => a + m.real, 0));
                const paid = left;
                for (const bag of [...tl.bags].sort((x, y) => y.real - x.real)) { const t = Math.min(bag.real, left); bag.real -= t; left -= t; }
                if (paid > 0) {
                    lockers[g.lockerOf[owner]].bags[0].real += paid;
                    tell(`🛡️ Your locker was robbed! Insurance paid back ${inr(paid)}.`, owner);
                    tell(`🛡️ ${'{name:' + owner + '}'}'s locker was robbed. You paid out ${inr(paid)}.`, trader);
                }
            }
            break;
        }
        case 'deposit': {
            const c = carry[who];
            l!.bags[b.bag!].real += c.real; l!.bags[b.bag!].fake += c.fake;
            carry[who] = zero();
            break;
        }
        case 'plant': {
            const c = carry[who];
            const amt = Math.min(b.amount!, b.real ? c.real : c.fake);
            if (b.real) { c.real -= amt; l!.bags[b.bag!].real += amt; } else { c.fake -= amt; l!.bags[b.bag!].fake += amt; }
            touched();
            break;
        }
        case 'lock': {
            // one lock at a time (two with a spare): the oldest comes off
            const slots = g.lockSlots[who] ?? 1;
            const mineL = lockers.filter((x) => x.lockedBy === who).sort((x, y) => (x.lockedAt ?? 0) - (y.lockedAt ?? 0));
            while (mineL.length >= slots) { const x = mineL.shift()!; x.lockedBy = null; }
            l!.lockedBy = who;
            l!.lockedAt = now;
            tell(`Locker ${b.locker === CHAMBER ? '(the strongbox)' : '#' + (b.locker + 1)} is locked and alarmed.`);
            break;
        }
        case 'buy':
        case 'trade': {
            const item = b.item ?? 'bag';
            const got = payFrom(l!, priceOf(item));
            if (b.kind === 'buy') shopBy = null;
            if (!got) { tell('Not enough money in your locker.'); break; }
            if (item === 'bag') { l!.bags.push(zero()); tell('A new bag is in your locker.'); }
            else if (item === 'insurance') {
                const cover = g.phase === 'blackout' ? g.blackout : g.blackout + 1;
                insured = { ...insured, [who]: cover };
                tell(`🛡️ Insured for blackout ${cover}. If the Thief robs you, the Trader pays back half.`);
            }
            else { give(item); tell(`${ITEMS[item].icon} You bought ${ITEMS[item].name.toLowerCase()}.`); }
            payTrader(got, item, b.kind === 'buy' ? 'at the shop' : 'from you');
            break;
        }
        case 'bag':
            l!.bags.push(zero());
            tell('A new bag is in your strongbox.');
            break;
        case 'sabotage':
            for (const w of whoIs(g, 'watchman')) {
                const wp = pawns?.get(w);
                if (wp) wp.battery = wp.battery / 2;
                tell('🔋 Your torch flickers: someone has been at the inverter.', w);
            }
            tell('🔧 Done. Every torch just lost half its battery.');
            break;
        case 'swap':
            pawn.battery = 1;
            items[who] = { ...items[who], battery: Math.max(0, (items[who]?.battery ?? 1) - 1) };
            tell('🔋 Fresh battery in.');
            break;
        case 'call': {
            if (b.phone && phoneBy[b.phone] === who) delete phoneBy[b.phone];
            const m = b.msg!;
            const to = m.to.split(',').filter((id) => id in g.roles);
            let money = 0;
            if (m.money > 0 && to.length === 1) {
                const got = payFrom(lockers[g.lockerOf[who]], m.money);
                if (got) { const tb = lockers[g.lockerOf[to[0]]].bags[0]; tb.real += got.real; tb.fake += got.fake; money = sum(got); }
                else tell('Not enough money to send, so only the words went.');
            }
            for (const id of to) {
                msgs = [...msgs, { id: ++msgSeq, at: now, to: id, from: who, text: m.text, money, via: m.via, replyTo: m.replyTo, all: m.all, sign: m.sign }];
                tell(money ? `✉️ A message with ${inr(money)}!` : m.all ? `📢 ${m.sign ? 'The ' + m.sign[0].toUpperCase() + m.sign.slice(1) : 'Someone'} says: ${m.text}` : '✉️ A new message.', id);
            }
            tell(money ? `Sent, with ${inr(money)}.` : 'Sent.');
            msgs = msgs.slice(-200);
            break;
        }
    }
    const busy = { ...g.busy }; delete busy[who];
    return { ...g, lockers, carry, busy, events: events.slice(-40), spent, shopBy, phoneBy, items, dusted, pings, msgs, msgSeq, insured, lastOpen, stolen, seq: g.seq + 1, sabotaged: g.sabotaged || b.kind === 'sabotage' };
}

// ── The court ───────────────────────────────────────────────────────
// After the last blackout: everyone but the ruler may accuse one person of
// being a Thief; the ruler gives a verdict on each person accused; anyone a
// verdict went against may appeal by staking ₹1,000, and everyone else votes
// on whether the verdict was rigged. Money moves only once it's all settled.

const name = (id: string) => `{name:${id}}`;
const say = (g: Game, now: number, text: string, to: string = 'all'): Game => ({ ...g, events: [...g.events, { at: now, to, text }].slice(-40) });

function toCourt(g: Game, now: number): Game {
    const ruler = rulerOf(g);
    const out: Game = {
        ...g, phase: 'court', endsAt: now + ACCUSE_MS, busy: {}, shopBy: null, phoneBy: {}, candles: [], ...showTotals(g),
        court: { step: 'accuse', accuse: {}, cases: [], ruler, fines: [], guesses: {}, guessDone: {}, bonuses: [] }, seq: g.seq + 1,
    };
    const ignored = g.summons.filter((x) => x.ignored).map((x) => `{name:${x.to}}`);
    if (ignored.length) out.events = [...out.events, { at: now, to: 'all', text: `📜 Ignored the Judge\u2019s summons: ${[...new Set(ignored)].join(', ')}.` }];
    return say(out, now, `⚖️ Court is in session. Who is the Thief? ${ruler ? (g.roles[ruler] === 'judge' ? 'The Judge' : 'The Detective') + ' will rule.' : ''}`);
}

export const courtParties = (c: Case) => (c.guilty ? [c.who] : c.accusers);

function courtAct(g: Game, who: string, a: Extract<Act, { k: 'accuse' | 'rule' | 'appeal' | 'vote' | 'guess' }>, now: number): ActResult {
    const c = g.court;
    if (g.phase !== 'court' || !c) return { ok: false, reason: 'Only in court.' };
    const set = (court: Court, extra: Partial<Game> = {}): ActResult => ({ ok: true, g: { ...g, ...extra, court, seq: g.seq + 1 } });
    switch (a.k) {
        case 'accuse': {
            if (c.step !== 'accuse') return { ok: false, reason: 'Accusations are closed.' };
            if (who === c.ruler) return { ok: false, reason: 'You rule on the accusations; you can\u2019t make one.' };
            if (a.who !== null && (!(a.who in g.roles) || a.who === who || a.who === c.ruler)) return { ok: false, reason: 'You can\u2019t accuse them.' };
            return set({ ...c, accuse: { ...c.accuse, [who]: a.who } });
        }
        case 'rule': {
            if (c.step !== 'verdict') return { ok: false, reason: 'Not time for verdicts.' };
            if (who !== c.ruler) return { ok: false, reason: 'Only the ruler gives verdicts.' };
            const i = c.cases.findIndex((x) => x.who === a.who);
            if (i < 0) return { ok: false, reason: 'Nobody accused them.' };
            if (c.cases[i].guilty !== null) return { ok: false, reason: 'Already ruled.' };
            const cases = c.cases.map((x, j) => (j === i ? { ...x, guilty: !!a.guilty } : x));
            const r = set({ ...c, cases });
            return r.ok ? { ok: true, g: say(r.g, now, `⚖️ ${name(a.who)} is ${a.guilty ? 'GUILTY' : 'not guilty'}.`) } : r;
        }
        case 'appeal': {
            if (c.step !== 'appeal') return { ok: false, reason: 'Appeals are closed.' };
            const i = c.cases.findIndex((x) => x.who === a.who);
            if (i < 0) return { ok: false, reason: 'No such case.' };
            const cs = c.cases[i];
            if (cs.appeal) return { ok: false, reason: 'Someone already appealed this one.' };
            if (!courtParties(cs).includes(who)) return { ok: false, reason: 'Only someone the verdict went against can appeal.' };
            const lockers = g.lockers.map((l) => ({ ...l, bags: l.bags.map((m) => ({ ...m })) }));
            const own = lockers[g.lockerOf[who]];
            const stake = payFrom(own, APPEAL_STAKE);
            if (!stake) return { ok: false, reason: `Appealing takes ${inr(APPEAL_STAKE)} from your locker.` };
            // the stake sits with the court until the vote
            const cases = c.cases.map((x, j) => (j === i ? { ...x, appeal: { by: who, votes: {} } } : x));
            const r = set({ ...c, cases }, { lockers, stakes: { ...(g.stakes ?? {}), [`${a.who}`]: stake } } as Partial<Game>);
            return r.ok ? { ok: true, g: say(r.g, now, `📣 The verdict on ${name(a.who)} is appealed! Everyone will vote: fair or rigged?`) } : r;
        }
        case 'guess': {
            if (c.step !== 'guess') return { ok: false, reason: 'Not time for guessing.' };
            if (a.who === null) return set({ ...c, guessDone: { ...c.guessDone, [who]: true } });
            if (!(a.who in g.roles) || a.who === who || !a.role) return { ok: false, reason: 'Pick a player and a role.' };
            return set({ ...c, guesses: { ...c.guesses, [who]: { ...(c.guesses[who] ?? {}), [a.who]: a.role } } });
        }
        case 'vote': {
            if (c.step !== 'vote') return { ok: false, reason: 'No vote right now.' };
            const i = c.cases.findIndex((x) => x.who === a.who && x.appeal);
            if (i < 0) return { ok: false, reason: 'No appeal on that case.' };
            const cs = c.cases[i];
            if (who === c.ruler || who === cs.appeal!.by) return { ok: false, reason: 'You can\u2019t vote on this one.' };
            const cases = c.cases.map((x, j) => (j === i ? { ...x, appeal: { ...x.appeal!, votes: { ...x.appeal!.votes, [who]: a.rigged ? 'rigged' as const : 'fair' as const } } } : x));
            return set({ ...c, cases });
        }
    }
}

// Who still has to do something in this step (to end it early).
function waitingOn(g: Game): string[] {
    const c = g.court!;
    const ids = Object.keys(g.roles);
    switch (c.step) {
        case 'accuse': return ids.filter((id) => id !== c.ruler && !(id in c.accuse));
        case 'verdict': return c.cases.some((x) => x.guilty === null) && c.ruler ? [c.ruler] : [];
        case 'appeal': return [];          // runs its time: nobody has to appeal
        case 'vote': return c.cases.filter((x) => x.appeal).flatMap((x) => ids.filter((id) => id !== c.ruler && id !== x.appeal!.by && !(id in x.appeal!.votes)));
        case 'guess': return ids.filter((id) => !c.guessDone[id]);
    }
}

function courtTick(g: Game, now: number): Game {
    const c = g.court!;
    if (now < g.endsAt && waitingOn(g).length) return g;
    // an appeal step with any appeals still open runs its full time
    if (c.step === 'appeal' && now < g.endsAt && c.cases.some((x) => x.guilty !== null && !x.appeal)) return g;
    switch (c.step) {
        case 'accuse': {
            const by: Record<string, string[]> = {};
            for (const [acc, target] of Object.entries(c.accuse)) if (target) (by[target] ??= []).push(acc);
            const cases: Case[] = Object.entries(by).map(([who, accusers]) => ({ who, accusers, guilty: null, appeal: null, rigged: null, final: null, moved: 0, returned: 0 }));
            if (!cases.length) return settle(say({ ...g, court: { ...c, cases } }, now, '⚖️ Nobody accused anyone.'), now);
            const list = cases.map((x) => `${name(x.who)} (${x.accusers.length})`).join(', ');
            return say({ ...g, endsAt: now + VERDICT_MS, court: { ...c, step: 'verdict', cases }, seq: g.seq + 1 }, now, `⚖️ Accused: ${list}. Waiting for the verdict.`);
        }
        case 'verdict': {
            // anything not ruled on in time is not guilty
            const cases = c.cases.map((x) => (x.guilty === null ? { ...x, guilty: false } : x));
            return say({ ...g, endsAt: now + APPEAL_MS, court: { ...c, step: 'appeal', cases }, seq: g.seq + 1 }, now, `📣 Think a verdict was bought? Appeal for ${inr(APPEAL_STAKE)}.`);
        }
        case 'appeal':
            if (!c.cases.some((x) => x.appeal)) return settle(g, now);
            return { ...g, endsAt: now + VOTE_MS, court: { ...c, step: 'vote' }, seq: g.seq + 1 };
        case 'vote':
            return settle(g, now);
        case 'guess':
            return finishGame(g, now);
    }
}

// Count the votes, then move the money: fines on the guilty, stakes, and the
// corrupt ruler's fine. Then the final count.
function settle(g: Game, now: number): Game {
    const c = g.court!;
    const lockers = g.lockers.map((l) => ({ ...l, bags: l.bags.map((m) => ({ ...m })) }));
    const stakes = { ...(g.stakes ?? {}) };
    const fines: Court['fines'] = [];
    let confiscated = 0;
    const carryOut: Record<string, Money> = { ...g.carry };
    let out = g;
    const pay = (from: string, to: string, amount: number, why: string, realOnly = false, of?: string, gotAmt?: number) => {
        const src = lockers[g.lockerOf[from]];
        let got: Money | null;
        if (realOnly) {
            // real notes only, so the fine actually costs them
            const have = src.bags.reduce((a, m) => a + m.real, 0);
            const amt = Math.min(have, amount);
            got = { real: 0, fake: 0 };
            let left = amt;
            for (const b of [...src.bags].sort((x, y) => y.real - x.real)) { const t = Math.min(b.real, left); b.real -= t; got.real += t; left -= t; }
        } else got = payFrom(src, Math.min(amount, lockerTotal(src)));
        if (!got || got.real + got.fake <= 0) return 0;
        const dst = lockers[g.lockerOf[to]].bags[0];
        dst.real += got.real; dst.fake += got.fake;
        fines.push({ from, to, amount: got.real + got.fake, why, ...(of ? { of, got: gotAmt } : {}) });
        return got.real + got.fake;
    };
    const give = (m: Money, to: string) => { const b = lockers[g.lockerOf[to]].bags[0]; b.real += m.real; b.fake += m.fake; };
    const cases = c.cases.map((x) => ({ ...x }));
    for (const x of cases) {
        let final = !!x.guilty;
        if (x.appeal) {
            const v = Object.values(x.appeal.votes);
            const rigged = v.filter((y) => y === 'rigged').length > v.filter((y) => y === 'fair').length;
            x.rigged = rigged;
            const stake = stakes[x.who];
            delete stakes[x.who];
            if (rigged) {
                final = !final;
                if (stake) give(stake, x.appeal.by);
                if (c.ruler) pay(c.ruler, x.appeal.by, JUDGE_FINE, 'corrupt verdict', true);
                out = say(out, now, `🗳️ The appeal on ${name(x.who)} wins: the verdict was rigged! It's reversed, and the ruler is fined.`);
            } else {
                if (stake) { if (c.ruler) give(stake, c.ruler); else give(stake, x.appeal.by); }
                out = say(out, now, `🗳️ The appeal on ${name(x.who)} fails: the verdict stands.`);
            }
        }
        x.final = final;
        if (final) {
            const box = lockers[g.lockerOf[x.who]];
            // anything they're still carrying counts too
            const c = carryOut[x.who];
            if (c && (c.real || c.fake)) { box.bags[0].real += c.real; box.bags[0].fake += c.fake; carryOut[x.who] = zero(); }
            // 1. what they stole goes back to its owners
            for (const [victim, amount] of Object.entries(g.stolen[x.who] ?? {})) {
                if (victim !== x.who) x.returned += pay(x.who, victim, amount, 'returned', true);
            }
            // 2. half of the real money left goes to the accusers (capped), the excess is confiscated
            const real = box.bags.reduce((a, m) => a + m.real, 0);
            const half = Math.floor((real * GUILTY_SHARE) / 100) * 100;
            const each = Math.min(ACCUSER_CAP, Math.floor(half / x.accusers.length / 100) * 100);
            for (const acc of x.accusers) x.moved += pay(x.who, acc, each, 'guilty', true);
            const over = half - each * x.accusers.length;
            if (over > 0) {
                let left = over;
                for (const b of [...box.bags].sort((p, q) => q.real - p.real)) { const t = Math.min(b.real, left); b.real -= t; left -= t; }
                confiscated += over - left;
                fines.push({ from: x.who, to: '', amount: over - left, why: 'confiscated' });
            }
            // accomplices: anyone they paid by phone pays back double, to the accusers
            const paid: Record<string, number> = {};
            for (const m of g.msgs) if (m.from === x.who && m.money > 0 && m.to !== x.who) paid[m.to] = (paid[m.to] ?? 0) + m.money;
            for (const [helper, got] of Object.entries(paid)) {
                const others = x.accusers.filter((a) => a !== helper);
                const owe = got * ACCOMPLICE_TIMES;
                if (!others.length) {
                    const src = lockers[g.lockerOf[helper]];
                    let left = Math.min(owe, src.bags.reduce((a, m) => a + m.real, 0)); const took = left;
                    for (const b of [...src.bags].sort((p, q) => q.real - p.real)) { const t = Math.min(b.real, left); b.real -= t; left -= t; }
                    if (took > 0) { confiscated += took; fines.push({ from: helper, to: '', amount: took, why: 'accomplice', of: x.who, got }); }
                    continue;
                }
                // split in ₹100s; the first accuser gets any remainder, so the full amount is paid
                const part = Math.floor(owe / others.length / 100) * 100;
                others.forEach((acc, i) => pay(helper, acc, i === 0 ? owe - part * (others.length - 1) : part, 'accomplice', true, x.who, got));
            }
        }
    }
    const done = { ...out, lockers, stakes, carry: carryOut, court: { ...c, cases, fines }, confiscated: g.confiscated + confiscated } as Game;
    return say({ ...done, phase: 'court', endsAt: now + GUESS_MS, court: { ...done.court!, step: 'guess' }, seq: g.seq + 1 }, now, '🎭 Who was who? Guess the roles: ₹200 for each one right, and ₹1,000 if nobody guesses yours.');
}

// The end: rewards for guessing roles and for staying hidden, bounties for
// doing your job, then the final count.
function finishGame(g: Game, now: number): Game {
    const c = g.court!;
    const lockers = g.lockers.map((l) => ({ ...l, bags: l.bags.map((m) => ({ ...m })) }));
    const bonuses: Court['bonuses'] = [];
    const give = (to: string, amount: number, why: string) => {
        if (amount <= 0 || !(to in g.lockerOf)) return;
        lockers[g.lockerOf[to]].bags[0].real += amount;
        bonuses.push({ to, amount, why });
    };
    const ids = Object.keys(g.roles);
    for (const guesser of ids) {
        const right = Object.entries(c.guesses[guesser] ?? {}).filter(([who, r]) => g.roles[who] === r).length;
        give(guesser, right * GUESS_PAY, `guessed ${right} role${right === 1 ? '' : 's'} right`);
    }
    for (const id of ids) {
        const found = ids.some((guesser) => guesser !== id && c.guesses[guesser]?.[id] === g.roles[id]);
        if (!found) give(id, HIDDEN_PAY, 'nobody guessed their role');
    }
    const caught = c.cases.filter((x) => x.final && g.roles[x.who] === 'thief').map((x) => x.who);
    if (caught.length) for (const id of ids) if (g.roles[id] === 'watchman' || g.roles[id] === 'detective') give(id, BOUNTY_CATCH, 'a Thief was found guilty');
    for (const id of ids) {
        if (g.roles[id] === 'locksmith') give(id, (g.alarms[id] ?? 0) * BOUNTY_ALARM, `${g.alarms[id] ?? 0} alarm${(g.alarms[id] ?? 0) === 1 ? '' : 's'} caught the Thief`);
        if (g.roles[id] === 'detective' && c.accuse[id] && caught.includes(c.accuse[id]!)) give(id, BOUNTY_RIGHT, 'accused the right person');
    }
    const bonus = g.bonus + bonuses.reduce((a, b) => a + b.amount, 0);
    const done = { ...g, lockers, bonus, court: { ...c, bonuses } } as Game;
    return { ...done, phase: 'over', endsAt: now + OVER_MS, totals: finalTotals(done), busy: {}, events: [...done.events, { at: now, to: 'all', text: '🏁 The final count!' }].slice(-40), seq: g.seq + 1 };
}

// Real money only: counterfeit doesn't count at the end.
export function finalTotals(g: Game): Record<string, number> {
    const out: Record<string, number> = {};
    for (const id of Object.keys(g.roles)) {
        const l = g.lockers[g.lockerOf[id]];
        out[id] = l.bags.reduce((a, m) => a + m.real, 0) + (g.carry[id]?.real ?? 0);
    }
    return out;
}

// What one player is allowed to know about the game right now.
export type InboxMsg = { id: number; at: number; text: string; money: number; via: 'booth' | 'chamber'; reply: boolean; all: boolean; sign: Role | null };
export type GameView = {
    phase: Phase; left: number | null; blackout: number; of: number;
    pick: Pick;
    role: Role | null; locker: number | null;
    bags: Money[] | null;                 // your own bags (exact)
    carry: Money;                         // what you're holding
    here: { locker: number; bags: number; mine: boolean; locked: boolean; spent: boolean; dusted: boolean; bell: boolean } | null;
    shop: boolean; shopBusy: boolean; canBuy: boolean;
    trader: boolean;                      // the Trader is right next to you
    phone: Phone | null; phoneBusy: boolean;
    sells: ItemKind[];
    items: Partial<Record<ItemKind, number>>;
    dustLeft: number | null;
    busy: { kind: ActKind; leftMs: number } | null;
    totals: Record<string, number> | null;
    deltas: Record<string, number> | null;    // change since the last lights-on
    final: boolean;
    events: GameEvent[];
    inbox: InboxMsg[];
    lockedByMe: number | null;
    players: number;
    ids: string[];                        // who is playing this session
    roleList: Role[];                     // the roles in play (not who has them)
    candles: { x: number; y: number }[];
    marks: number[];
    booths: { i: number; busy: boolean }[];   // open booths; a booth in use glows
    chamberDark: boolean;
    pings: { x: number; y: number }[];
    roles: Record<string, Role> | null;   // revealed at the final count
    slowAt: number | null;                // revealed at the final count
    ready: { me: boolean; count: number; total: number } | null;   // the tour, before the first blackout
    court: CourtView | null;
    rattles: number | null;               // the Thief's, this blackout
    insured: boolean;                     // covered this blackout
    whistleIn: number;                    // ms until the whistle can blow again
    summonsOut: string[];                 // the Judge's open summons
    inverter: boolean;                    // the Thief can sabotage from here
};
export type CaseView = {
    who: string; accusers: number; byMe: boolean; guilty: boolean | null;
    appeal: 'me' | 'other' | null; myVote: 'fair' | 'rigged' | null; votes: number;
    canAppeal: boolean; canVote: boolean; final: boolean | null; rigged: boolean | null; moved: number; returned: number;
};
export type CourtView = {
    step: CourtStep; ruler: string | null; rulerRole: Role | null; me: 'ruler' | 'player';
    myAccuse: string | null | undefined;  // undefined: not decided yet; null: nobody
    cases: CaseView[];
    fines: Fine[] | null;   // at the end
    myGuesses: Record<string, Role>; guessDone: boolean;
    bonuses: { to: string; amount: number; why: string }[] | null;   // at the end
    ignored: string[];                    // ignored the Judge's summons
};

function courtView(g: Game, who: string): CourtView | null {
    const c = g.court;
    if (!c) return null;
    return {
        step: c.step, ruler: c.ruler, rulerRole: c.ruler ? g.roles[c.ruler] : null, me: who === c.ruler ? 'ruler' : 'player',
        myAccuse: who in c.accuse ? c.accuse[who] : undefined,
        cases: c.cases.map((x) => ({
            who: x.who, accusers: x.accusers.length, byMe: x.accusers.includes(who), guilty: x.guilty,
            appeal: x.appeal ? (x.appeal.by === who ? 'me' : 'other') : null,
            myVote: x.appeal?.votes[who] ?? null, votes: x.appeal ? Object.keys(x.appeal.votes).length : 0,
            canAppeal: c.step === 'appeal' && !x.appeal && x.guilty !== null && courtParties(x).includes(who),
            canVote: c.step === 'vote' && !!x.appeal && who !== c.ruler && who !== x.appeal.by,
            final: x.final, rigged: x.rigged, moved: x.moved, returned: x.returned,
        })),
        fines: g.phase === 'over' ? c.fines : null,
        myGuesses: { ...(c.guesses[who] ?? {}) }, guessDone: !!c.guessDone[who],
        bonuses: g.phase === 'over' ? c.bonuses : null,
        ignored: [...new Set(g.summons.filter((x) => x.ignored).map((x) => x.to))],
    };
}

export function viewFor(g: Game, who: string, pawn: Pawn | undefined, now: number, pawns?: Pawns): GameView {
    const role = g.roles[who] ?? null;
    const mine = who in g.lockerOf ? g.lockerOf[who] : null;
    // only the Thief knows how long the dark will last
    const left = g.phase === 'blackout' && role !== 'thief' ? null : g.endsAt ? Math.max(0, g.endsAt - now) : null;
    const k = pawn ? lockerAt(pawn) : null;
    const here = k !== null && g.lockers[k].owner
        ? { locker: k, bags: g.lockers[k].bags.length, mine: k === mine, locked: g.lockers[k].lockedBy !== null && role === 'locksmith', spent: (g.spent[who] ?? []).includes(k), dusted: role === 'detective' && !!g.lockers[k].dust, bell: k === mine && g.lockers[k].bell }
        : null;
    const b = g.busy[who];
    const shop = !!pawn && atShop(pawn);
    const n = Object.keys(g.roles).length;
    const phone = pawn && role ? phoneAt(pawn, n) : null;
    return {
        phase: g.phase, left, blackout: g.blackout, of: BLACKOUTS, pick: g.pick, role, locker: mine,
        bags: mine !== null ? g.lockers[mine].bags.map((m) => ({ ...m })) : null,
        carry: { ...(g.carry[who] ?? zero()) },
        here, shop, shopBusy: !!g.shopBy && g.shopBy !== who,
        canBuy: mine !== null && g.lockers[mine].bags.length < maxBags(n) && lockerTotal(g.lockers[mine]) >= BAG_PRICE,
        trader: !!pawn && role !== null && !!traderNear(g, who, pawn, pawns),
        phone, phoneBusy: !!phone && !!g.phoneBy[phone] && g.phoneBy[phone] !== who,
        sells: itemsFor(g, role, !!pawn && atShop(pawn)),
        items: { ...(g.items[who] ?? {}) },
        dustLeft: role === 'detective' ? g.dustLeft[who] ?? 0 : null,
        busy: b ? { kind: b.kind, leftMs: Math.max(0, b.until - now) } : null,
        totals: g.totals, deltas: g.phase === 'lit' || g.phase === 'court' ? g.deltas : null, final: g.phase === 'over',
        events: g.events.filter((e) => e.to === 'all' || e.to === who).slice(-6),
        inbox: g.msgs.filter((m) => m.to === who).slice(-30).map((m) => ({ id: m.id, at: m.at, text: m.text, money: m.money, via: m.via, reply: m.from in g.roles, all: !!m.all, sign: m.sign ?? null })),
        lockedByMe: role === 'locksmith' ? g.lockers.findIndex((l) => l.lockedBy === who) : null,
        players: n,
        ids: Object.keys(g.roles),
        roleList: rolesInPlay(g),
        candles: g.candles,
        marks: g.marks,
        booths: Array.from({ length: n ? boothsOpen(n) : 2 }, (_, i) => ({ i, busy: !!g.phoneBy[`booth${i}` as Phone] })),
        chamberDark: now < g.chamberDarkUntil,
        pings: pawn ? g.pings.filter((q) => q.loud || Math.hypot(q.x - pawn.x, q.y - pawn.y) < PING_R).map(({ x, y }) => ({ x, y })) : [],
        roles: g.phase === 'over' ? { ...g.roles } : null,
        slowAt: g.phase === 'over' ? g.slowAt : null,
        ready: g.phase === 'intro' && role ? { me: !!g.ready[who], count: Object.keys(g.ready).length, total: n } : null,
        court: courtView(g, who),
        rattles: role === 'thief' && g.phase === 'blackout' ? g.rattles[who] ?? 0 : null,
        insured: g.insured[who] === (g.phase === 'blackout' ? g.blackout : g.blackout + 1),
        whistleIn: Math.max(0, (g.whistleAt[who] ?? -1e9) + WHISTLE_GAP_MS - now),
        summonsOut: role === 'judge' ? g.summons.filter((x) => !x.came && !x.ignored).map((x) => x.to) : [],
        inverter: role === 'thief' && g.phase === 'blackout' && !g.sabotaged && !!pawn && atInverter(pawn) && hasRole(g, 'watchman'),
    };
}

// Glowing prints the Detective can see from where they stand.
export function printsFor(g: Game, who: string, pawn: Pawn, now: number): [number, number, number, number][] {
    if (g.roles[who] !== 'detective' || !(g.phase === 'blackout' || g.phase === 'lit')) return [];
    return g.prints
        .filter((q) => now - q.at < PRINT_LIFE_MS && Math.hypot(q.x - pawn.x, q.y - pawn.y) < PRINT_SEEN)
        .map((q) => [q.x, q.y, Math.round((now - q.at) / 100), q.gen ?? 1]);
}
