// ── SHOWDOWNS (pure rules) ────────────────────────────────────────────
// Two players, one quick game, one loser. Replaces every quiz in the bomb
// game (trial by combat, the final duel): no general knowledge needed.
//
//  🤠 Reflex standoff: wait for the flash, first tap wins. Tap early and
//     you lose. Both early or nobody taps: go again.
//  ✂️ Wire bluff: one hides the detonator under red or blue, the other
//     cuts one. Cut the right one and the cutter wins; miss and the hider wins.
//  🗣️ Name 3: both shout 3 answers to the same prompt; everyone else votes
//     who did it better. Only when someone's there to judge.
import type { BombGroupProfile, BombTasteId } from '../../../../shared/types';

export type ShowdownKind = 'reflex' | 'bluff' | 'name3';
export type Wire = 'red' | 'blue';

export type Showdown = {
    id: string;
    kind: ShowdownKind;
    context: 'duel' | 'tbc';
    a: string;               // trial by combat: the accused; duel: first duellist
    b: string;
    startedAt: number;
    // 🤠 reflex
    goAt?: number;            // when TAP! shows (server-synced clock)
    taps?: Record<string, number>; // reaction ms after goAt (negative = early)
    tries?: number;
    // ✂️ bluff
    hider?: string;
    cutter?: string;
    picks?: Record<string, Wire>;
    pickBy?: number;          // missing picks are made at random after this
    // 🗣️ name 3
    prompt?: string;
    judges?: string[];
    votes?: Record<string, string>; // judge → the player they picked
    voteBy?: number;
    // result
    winnerId?: string;
    loserId?: string;
    reason?: string;          // one line for the result card
    resolvedAt?: number;
    finished?: boolean;       // the loser's penalty has been applied
};

export const SHOWDOWN_INFO: Record<ShowdownKind, { emoji: string; name: string; how: string }> = {
    reflex: { emoji: '🤠', name: 'Reflex Standoff', how: 'Wait for TAP!, then hit it first. Tap early and you lose.' },
    bluff: { emoji: '✂️', name: 'Wire Bluff', how: 'One hides the detonator under a wire, the other cuts one. Right wire: the cutter wins. Wrong wire: the hider wins.' },
    name3: { emoji: '🗣️', name: 'Name 3', how: 'Both shout 3 answers out loud. Everyone else votes who did it better.' },
};

export const INTRO_MS = 3000;          // the card before anything starts
export const REFLEX_MIN_WAIT = 1500;   // after the intro, before TAP!
export const REFLEX_MAX_WAIT = 4500;
export const REFLEX_WINDOW_MS = 4000;  // after TAP!, then it's decided
export const REFLEX_MAX_TRIES = 3;     // then the bomb decides
export const BLUFF_MS = 20000;
export const NAME3_MS = 25000;
export const RESULT_MS = 3500;         // the result card, before the penalty lands

const NAME3_GENERIC = [
    'Name 3 Indian cities',
    'Name 3 animals that can fly',
    'Name 3 things in a kitchen',
    'Name 3 sweets',
    'Name 3 car brands',
    'Name 3 things you pack for a trip',
    'Name 3 fruits that are yellow',
    'Name 3 board games',
    'Name 3 things you do on a Sunday',
    'Name 3 excuses for being late',
    'Name 3 things that are cold',
    'Name 3 jobs that need a uniform',
];
// Both talk about each other: "your opponent".
const NAME3_ABOUT = [
    'Name 3 things your opponent would never do',
    'Name 3 things your opponent always says',
    'Name 3 things your opponent is great at',
    'Name 3 foods your opponent would order',
];
const TASTE_THING: Record<BombTasteId, string> = {
    cricket: 'cricketers', football: 'footballers', bollywood: 'Bollywood movies', south: 'South Indian movies',
    hollywood: 'Hollywood movies or Netflix shows', kpop: 'K-pop groups or K-dramas', anime: 'anime', gaming: 'video games',
    biggboss: 'Bigg Boss contestants', pets: 'dog breeds', fitness: 'exercises', food: 'dishes', politics: 'politicians',
    festivals: 'festivals', music: 'singers', horror: 'horror movies',
};

export const name3Prompt = (profile: BombGroupProfile | undefined, rng: () => number = Math.random): string => {
    const pool = [...NAME3_GENERIC];
    for (const t of profile?.tastes ?? []) pool.push(`Name 3 ${TASTE_THING[t]}`);
    if (profile?.crowd !== 'justmet') pool.push(...NAME3_ABOUT);
    return pool[Math.floor(rng() * pool.length)];
};

// Which game: Name 3 needs at least one judge.
export const pickKind = (judgeCount: number, rng: () => number = Math.random): ShowdownKind => {
    const kinds: ShowdownKind[] = judgeCount > 0 ? ['reflex', 'bluff', 'name3'] : ['reflex', 'bluff'];
    return kinds[Math.floor(rng() * kinds.length)];
};

const reflexGoAt = (from: number, rng: () => number) =>
    from + INTRO_MS + REFLEX_MIN_WAIT + Math.floor(rng() * (REFLEX_MAX_WAIT - REFLEX_MIN_WAIT));

export const newShowdown = (opts: {
    context: Showdown['context'];
    a: string;
    b: string;
    judges: string[];
    now: number;
    profile?: BombGroupProfile;
    kind?: ShowdownKind;
    rng?: () => number;
}): Showdown => {
    const rng = opts.rng ?? Math.random;
    const kind = opts.kind ?? pickKind(opts.judges.length, rng);
    const base: Showdown = {
        id: `${opts.now}-${Math.floor(rng() * 1e6)}`,
        kind,
        context: opts.context,
        a: opts.a,
        b: opts.b,
        startedAt: opts.now,
    };
    if (kind === 'reflex') return { ...base, goAt: reflexGoAt(opts.now, rng), taps: {}, tries: 1 };
    if (kind === 'bluff') {
        const aHides = rng() < 0.5;
        return { ...base, hider: aHides ? opts.a : opts.b, cutter: aHides ? opts.b : opts.a, picks: {}, pickBy: opts.now + INTRO_MS + BLUFF_MS };
    }
    return { ...base, prompt: name3Prompt(opts.profile, rng), judges: opts.judges, votes: {}, voteBy: opts.now + INTRO_MS + NAME3_MS };
};

const other = (s: Showdown, id: string) => (id === s.a ? s.b : s.a);
const decided = (s: Showdown, winnerId: string, reason: string, now: number): Showdown => ({
    ...s,
    winnerId,
    loserId: other(s, winnerId),
    reason,
    resolvedAt: now,
});

// Try to settle it now. Returns the updated showdown, or null if it isn't
// time yet / nothing changed. `names` only for the result line.
// `gone`: judges not to wait for any more (left the group, or their phone
// is away). Their votes still count if they voted before going.
export const settle = (
    s: Showdown,
    now: number,
    name: (id: string) => string,
    rng: () => number = Math.random,
    gone: string[] = []
): Showdown | null => {
    if (s.resolvedAt) return null;
    if (s.kind === 'reflex') {
        const taps = s.taps ?? {};
        const ta = taps[s.a];
        const tb = taps[s.b];
        const goAt = s.goAt ?? 0;
        const early = (t: number | undefined) => t !== undefined && t < 0;
        // An early tap loses on the spot (unless the other one jumped too).
        if (early(ta) && !early(tb)) return decided(s, s.b, `${name(s.a)} jumped the gun`, now);
        if (early(tb) && !early(ta)) return decided(s, s.a, `${name(s.b)} jumped the gun`, now);
        const bothIn = ta !== undefined && tb !== undefined;
        if (!bothIn && now < goAt + REFLEX_WINDOW_MS) return null;
        const valid = [s.a, s.b].filter((id) => taps[id] !== undefined && taps[id] >= 0);
        if (valid.length === 2) {
            const [w, l] = taps[s.a] <= taps[s.b] ? [s.a, s.b] : [s.b, s.a];
            return decided(s, w, `${name(w)} ${taps[w]}ms · ${name(l)} ${taps[l]}ms`, now);
        }
        if (valid.length === 1) return decided(s, valid[0], `${name(valid[0])} was the only one to tap`, now);
        // Both early, or nobody tapped: again (a few times, then the bomb picks).
        const tries = (s.tries ?? 1) + 1;
        if (tries > REFLEX_MAX_TRIES) {
            const w = rng() < 0.5 ? s.a : s.b;
            return decided(s, w, 'Nobody played fair, so the bomb picked', now);
        }
        return { ...s, taps: {}, tries, goAt: now + REFLEX_MIN_WAIT + Math.floor(rng() * (REFLEX_MAX_WAIT - REFLEX_MIN_WAIT)) };
    }
    if (s.kind === 'bluff') {
        const picks = { ...(s.picks ?? {}) };
        const both = !!picks[s.hider!] && !!picks[s.cutter!];
        if (!both && now < (s.pickBy ?? 0)) return null;
        const randomFor: string[] = [];
        for (const id of [s.hider!, s.cutter!]) {
            if (!picks[id]) {
                picks[id] = rng() < 0.5 ? 'red' : 'blue';
                randomFor.push(id);
            }
        }
        const found = picks[s.cutter!] === picks[s.hider!];
        const w = found ? s.cutter! : s.hider!;
        const slow = randomFor.length ? ` (${randomFor.map(name).join(' & ')} took too long: picked at random)` : '';
        return {
            ...decided(
                s,
                w,
                found
                    ? `${name(s.cutter!)} cut ${picks[s.cutter!]}: found the detonator${slow}`
                    : `${name(s.cutter!)} cut ${picks[s.cutter!]}, it was under ${picks[s.hider!]}${slow}`,
                now
            ),
            picks,
        };
    }
    // name 3
    const votes = s.votes ?? {};
    const waitingFor = (s.judges ?? []).filter((j) => !gone.includes(j));
    const allIn = waitingFor.every((j) => !!votes[j]);
    // Every judge still here has voted (or none are left): close the vote.
    // When it's because judges went, not before the intro card has ended.
    const someGone = waitingFor.length < (s.judges ?? []).length;
    const early = allIn && (s.judges ?? []).length > 0 && (!someGone || now >= s.startedAt + INTRO_MS);
    if (!early && now < (s.voteBy ?? 0)) return null;
    const va = Object.values(votes).filter((v) => v === s.a).length;
    const vb = Object.values(votes).filter((v) => v === s.b).length;
    if (va === vb) {
        const w = rng() < 0.5 ? s.a : s.b;
        return decided(s, w, va === 0 ? 'No votes, so the bomb picked' : `Tied ${va}–${vb}, so the bomb picked`, now);
    }
    const w = va > vb ? s.a : s.b;
    return decided(s, w, `Judges voted ${Math.max(va, vb)}–${Math.min(va, vb)}`, now);
};

// Moves a player can make (null = not allowed now).
export const withTap = (s: Showdown, playerId: string, reactionMs: number): Showdown | null => {
    if (s.resolvedAt || s.kind !== 'reflex' || ![s.a, s.b].includes(playerId)) return null;
    if ((s.taps ?? {})[playerId] !== undefined || !Number.isFinite(reactionMs)) return null;
    return { ...s, taps: { ...(s.taps ?? {}), [playerId]: Math.round(Math.max(-60000, Math.min(60000, reactionMs))) } };
};

export const withPick = (s: Showdown, playerId: string, wire: Wire): Showdown | null => {
    if (s.resolvedAt || s.kind !== 'bluff' || ![s.hider, s.cutter].includes(playerId)) return null;
    if ((s.picks ?? {})[playerId] || (wire !== 'red' && wire !== 'blue')) return null;
    return { ...s, picks: { ...(s.picks ?? {}), [playerId]: wire } };
};

export const withVote = (s: Showdown, judgeId: string, pickId: string): Showdown | null => {
    if (s.resolvedAt || s.kind !== 'name3' || !(s.judges ?? []).includes(judgeId)) return null;
    if (![s.a, s.b].includes(pickId)) return null;
    return { ...s, votes: { ...(s.votes ?? {}), [judgeId]: pickId } };
};
