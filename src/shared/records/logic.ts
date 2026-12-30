// 🏆 Records that outlive a group: pure functions, no Firestore (tested in
// tests/records.test.ts).
//
// A game's finish step writes one GameResult to the group (`lastResult`).
//   • Every phone folds it into its own profile: personal bests, wins, win
//     streak, awards and game nights. Trophies are worked out from those.
//   • The host's phone folds it into the group's crew: the same core people
//     playing again, recognised by who's playing, not by names or group codes.
//     A crew keeps a Hall of Fame (best score per game), wins, awards and
//     head-to-head rivalries. Beating a crew record makes RecordNews.
import type { GameResult, GameType, RecordNews } from '../types';

// ── Numbers ─────────────────────────────────────────────────────────
export const num = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const dayOf = (at: number): string => new Date(at).toDateString();

// Which games keep a best score, and how it reads. Games not listed still
// count wins, plays and trophies.
// lower: smaller is better (a closer stop).
export type RecordSpec = { label: string; fmt: (n: number) => string; lower?: boolean };
export const better = (spec: RecordSpec, a: number, b: number) => (spec.lower ? a < b : a > b);
export const RECORDS: Partial<Record<GameType, RecordSpec>> = {
    'stop-the-timer': { label: 'Closest stop', fmt: (n) => `${(n / 1000).toFixed(2)} s off`, lower: true },
    'quiz-board': { label: 'Best game', fmt: (n) => num(n) },
    'money-laundromat': { label: 'Cleanest finish', fmt: (n) => `₹${num(n)}` },
    'match-the-following': { label: 'Best game', fmt: (n) => `${num(n)} pts` },
    'court-of-thieves': { label: 'Richest finish', fmt: (n) => `₹${num(n)}` },
    'clash-holdem': { label: 'Biggest stack', fmt: (n) => `${num(n)} chips` },
    'card-clash': { label: 'Most cards won', fmt: (n) => `${num(n)} cards` },
};

const RECENT = 40; // result keys remembered, so nothing is counted twice
const remember = (keys: string[] | undefined, key: string) => [...(keys ?? []), key].slice(-RECENT);

// A real win: first place, with someone behind you.
export const isWin = (res: GameResult, uid: string): boolean => {
    const me = res.rows.find((r) => r.id === uid);
    return !!me && me.rank === 1 && res.rows.some((r) => r.rank > 1);
};

// Things counted up over time (a GameResultRow's `counts`): how they read
// as a personal stat and as the crew's "most" row.
export type TallySpec = { emoji: string; mine: string; crew: string; game: GameType };
export const TALLIES: Record<string, TallySpec> = {
    imposter: { emoji: '🕵️', mine: 'Times the Imposter', crew: 'Most often the Imposter', game: 'imposter' },
    escaped: { emoji: '🏃', mine: 'Escapes as the Imposter', crew: 'Most escapes as the Imposter', game: 'imposter' },
    caught: { emoji: '🔎', mine: 'Imposters caught', crew: 'Caught the Imposter most', game: 'imposter' },
    guessed: { emoji: '💡', mine: 'Secret words guessed (caught)', crew: 'Guessed the word most', game: 'imposter' },
    defused: { emoji: '🧯', mine: 'Bombs defused', crew: 'Most bombs defused', game: 'pass-the-bomb' },
    booms: { emoji: '💥', mine: 'Explosions caused', crew: 'Most explosions caused', game: 'pass-the-bomb' },
};

// ── 👤 Personal records ────────────────────────────────────────────
export type Records = {
    bests?: Partial<Record<GameType, { score: number; at: number }>>;
    wins?: Partial<Record<GameType, number>>;
    plays?: Partial<Record<GameType, number>>;
    awards?: Record<string, number>;
    streak?: { cur: number; best: number };   // games won in a row (any game)
    tallies?: Record<string, number>;          // counted things (TALLIES), all time
    nights?: number;                           // different days played
    lastNight?: string;
    results?: string[];                        // recent result keys already counted
    firstAt?: number;
};
export type PersonalBest = { game: GameType; score: number; prev: number };

/** This result folded into my records, or null if it's not mine or already counted. */
export const applyToRecords = (
    rec: Records,
    res: GameResult,
    uid: string
): { rec: Records; best?: PersonalBest } | null => {
    const me = res.rows.find((r) => r.id === uid);
    if (!me || (rec.results ?? []).includes(res.key)) return null;
    const r: Records = {
        ...rec,
        bests: { ...(rec.bests ?? {}) },
        wins: { ...(rec.wins ?? {}) },
        plays: { ...(rec.plays ?? {}) },
        awards: { ...(rec.awards ?? {}) },
        tallies: { ...(rec.tallies ?? {}) },
        results: remember(rec.results, res.key),
        firstAt: rec.firstAt ?? res.at,
    };
    for (const [k, v] of Object.entries(me.counts ?? {})) if (v > 0) r.tallies![k] = (r.tallies![k] ?? 0) + v;
    r.plays![res.game] = (r.plays![res.game] ?? 0) + 1;
    const won = isWin(res, uid);
    if (won) r.wins![res.game] = (r.wins![res.game] ?? 0) + 1;
    const cur = won ? (rec.streak?.cur ?? 0) + 1 : 0;
    r.streak = { cur, best: Math.max(rec.streak?.best ?? 0, cur) };
    for (const [award, who] of Object.entries(res.awards ?? {})) if (who === uid) r.awards![award] = (r.awards![award] ?? 0) + 1;
    const day = dayOf(res.at);
    if (rec.lastNight !== day) {
        r.nights = (rec.nights ?? 0) + 1;
        r.lastNight = day;
    }
    let best: PersonalBest | undefined;
    const spec = RECORDS[res.game];
    if (spec && !me.noScore) {
        const prev = rec.bests?.[res.game];
        if (!prev || better(spec, me.score, prev.score)) {
            r.bests![res.game] = { score: me.score, at: res.at };
            // Only news when there was a best to beat
            if (prev && (spec.lower || me.score > 0)) best = { game: res.game, score: me.score, prev: prev.score };
        }
    }
    return { rec: r, best };
};

/** A crew record of mine, counted once (the trophy shelf's 🏆). */
export const applyCrewRecord = (rec: Records, news: RecordNews | null | undefined, uid: string): Records | null => {
    if (!news || news.uid !== uid) return null;
    const key = `news:${news.key}`;
    if ((rec.results ?? []).includes(key)) return null;
    return { ...rec, awards: { ...(rec.awards ?? {}), crewRecord: (rec.awards?.crewRecord ?? 0) + 1 }, results: remember(rec.results, key) };
};

// ── 🏅 Trophies ─────────────────────────────────────────────────────
export type Trophy = { id: string; emoji: string; name: string; how: string; count: (r: Records, total: number) => number };
const sum = (o?: Partial<Record<string, number>>) => Object.values(o ?? {}).reduce((a: number, b) => a + (b ?? 0), 0);
const atLeast = (n: number, v: number) => (v >= n ? 1 : 0);
export const TROPHIES: Trophy[] = [
    { id: 'firstWin', emoji: '🥇', name: 'First win', how: 'Win any game', count: (r) => atLeast(1, sum(r.wins)) },
    { id: 'hatTrick', emoji: '🔥', name: 'Hat-trick', how: 'Win 3 games in a row', count: (r) => atLeast(3, r.streak?.best ?? 0) },
    { id: 'unstoppable', emoji: '⚡', name: 'Unstoppable', how: 'Win 5 games in a row', count: (r) => atLeast(5, r.streak?.best ?? 0) },
    { id: 'crewRecord', emoji: '🏆', name: 'Crew record', how: "Beat your crew's best in a game", count: (r) => r.awards?.crewRecord ?? 0 },
    { id: 'pokerFace', emoji: '🎭', name: 'Poker Face', how: 'Fool the most people in Match the Following', count: (r) => r.awards?.pokerFace ?? 0 },
    { id: 'openBook', emoji: '📖', name: 'Open Book', how: 'Be the easiest to read in Match the Following', count: (r) => r.awards?.openBook ?? 0 },
    { id: 'quizMaster', emoji: '📺', name: 'Quiz master', how: 'Win Quiz Board 3 times', count: (r) => atLeast(3, r.wins?.['quiz-board'] ?? 0) },
    { id: 'mindReader', emoji: '✏️', name: 'Mind reader', how: 'Win Match the Following 3 times', count: (r) => atLeast(3, r.wins?.['match-the-following'] ?? 0) },
    { id: 'kingpin', emoji: '⚖️', name: 'Kingpin', how: 'Win Court of Thieves 3 times', count: (r) => atLeast(3, r.wins?.['court-of-thieves'] ?? 0) },
    { id: 'cardShark', emoji: '🃏', name: 'Card shark', how: 'Win Card Stats Callout 3 times', count: (r) => atLeast(3, r.wins?.['card-clash'] ?? 0) },
    { id: 'highRoller', emoji: '💰', name: 'High roller', how: 'Win Holdem Deck 3 times', count: (r) => atLeast(3, r.wins?.['clash-holdem'] ?? 0) },
    { id: 'chipLeader', emoji: '🪙', name: 'Chip leader', how: 'Finish Holdem Deck with 6,000+ chips', count: (r) => atLeast(6000, r.bests?.['clash-holdem']?.score ?? 0) },
    { id: 'cleanHands', emoji: '🧺', name: 'Clean hands', how: 'Win Money Laundromat 3 times', count: (r) => atLeast(3, r.wins?.['money-laundromat'] ?? 0) },
    { id: 'escape', emoji: '🏛️', name: 'Escape artist', how: 'Win Race Before the Roof Falls', count: (r) => atLeast(1, r.wins?.['roof-race'] ?? 0) },
    { id: 'disguise', emoji: '🕵️', name: 'Master of disguise', how: 'Escape 3 times as the Imposter', count: (r) => atLeast(3, r.tallies?.escaped ?? 0) },
    { id: 'bloodhound', emoji: '🔎', name: 'Bloodhound', how: 'Catch the Imposter 5 times', count: (r) => atLeast(5, r.tallies?.caught ?? 0) },
    { id: 'bombSquad', emoji: '🧯', name: 'Bomb squad', how: 'Defuse 10 bombs', count: (r) => atLeast(10, r.tallies?.defused ?? 0) },
    { id: 'lastStanding', emoji: '💣', name: 'Last one standing', how: 'Win That Old Bomb Story', count: (r) => r.wins?.['pass-the-bomb'] ?? 0 },
    { id: 'stopwatch', emoji: '⏱️', name: 'Human stopwatch', how: 'Stop the Timer within 0.10 s', count: (r) => (r.bests?.['stop-the-timer'] && r.bests['stop-the-timer'].score <= 100 ? 1 : 0) },
    { id: 'timekeeper', emoji: '🎯', name: 'Timekeeper', how: 'Win 10 Stop the Timer rounds', count: (r) => atLeast(10, r.wins?.['stop-the-timer'] ?? 0) },
    { id: 'allRounder', emoji: '🌍', name: 'All-rounder', how: 'Play 5 different games', count: (r) => atLeast(5, Object.keys(r.plays ?? {}).length) },
    { id: 'wins10', emoji: '🏅', name: '10 wins', how: 'Win 10 games', count: (r) => atLeast(10, sum(r.wins)) },
    { id: 'wins50', emoji: '👑', name: '50 wins', how: 'Win 50 games', count: (r) => atLeast(50, sum(r.wins)) },
    { id: 'games50', emoji: '🎮', name: '50 games', how: 'Play 50 games', count: (r) => atLeast(50, sum(r.plays)) },
    { id: 'regular', emoji: '🌙', name: 'Regular', how: 'Play on 10 different days', count: (r) => atLeast(10, r.nights ?? 0) },
    { id: 'furniture', emoji: '🛋️', name: 'Part of the furniture', how: 'Play on 25 different days', count: (r) => atLeast(25, r.nights ?? 0) },
    { id: 'century', emoji: '💯', name: 'Century', how: 'Reach 100 all-time points', count: (_r, t) => atLeast(100, t) },
    { id: 'thousand', emoji: '💎', name: 'Big league', how: 'Reach 1,000 all-time points', count: (_r, t) => atLeast(1000, t) },
];
export const trophiesOf = (r: Records, total: number) => TROPHIES.map((t) => ({ ...t, n: t.count(r, total) }));
export const totalWins = (r: Records) => sum(r.wins);

// ── 👥 Crews ────────────────────────────────────────────────────────
export type CrewRecord = { uid: string; name: string; score: number; at: number };
export type Crew = {
    id: string;
    name: string;
    named?: boolean;                                   // renamed by a host (not the automatic name)
    members: string[];                                 // everyone who has played a game with the crew
    names: Record<string, string>;                     // latest name per member
    createdAt: number;
    lastAt: number;
    nights: number;
    lastNight?: string;
    games: number;
    records: Partial<Record<GameType, CrewRecord>>;    // 🏆 the Hall of Fame
    wins: Record<string, number>;
    gameWins: Partial<Record<GameType, Record<string, number>>>;
    awards: Record<string, Record<string, number>>;    // award -> member -> times
    tallies?: Record<string, Record<string, number>>;  // counted thing (TALLIES) -> member -> total
    h2h: Record<string, [number, number]>;             // "a|b" (a < b): games a finished above b, and b above a
    run?: { uid: string; n: number };                  // the current winning run
    results: string[];
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const autoCrewName = (at: number): string => `The ${WEEKDAYS[new Date(at).getDay()]} Crew`;

export const MIN_CREW = 3;
/** The crew these players are (most of the table, 3+ in common), or null. */
export const pickCrew = (crews: Crew[], uids: string[]): Crew | null => {
    let best: Crew | null = null;
    let bestN = 0;
    for (const c of crews) {
        const n = uids.filter((u) => c.members.includes(u)).length;
        if (n < MIN_CREW || n * 2 < uids.length) continue;
        if (n > bestN || (n === bestN && best && c.lastAt > best.lastAt)) {
            best = c;
            bestN = n;
        }
    }
    return best;
};

export const newCrew = (id: string, at: number): Crew => ({
    id,
    name: autoCrewName(at),
    members: [],
    names: {},
    createdAt: at,
    lastAt: at,
    nights: 0,
    games: 0,
    records: {},
    wins: {},
    gameWins: {},
    awards: {},
    h2h: {},
    results: [],
});

export const pairKey = (a: string, b: string): [string, boolean] => (a < b ? [`${a}|${b}`, false] : [`${b}|${a}`, true]);

/** This result folded into the crew, or null if already counted. */
export const applyToCrew = (crew: Crew, res: GameResult): { crew: Crew; news?: RecordNews } | null => {
    if (crew.results.includes(res.key) || res.rows.length === 0) return null;
    const c: Crew = {
        ...crew,
        members: [...crew.members],
        names: { ...crew.names, ...(res.names ?? {}) },
        records: { ...crew.records },
        wins: { ...crew.wins },
        gameWins: { ...crew.gameWins, [res.game]: { ...(crew.gameWins[res.game] ?? {}) } },
        awards: { ...crew.awards },
        tallies: { ...(crew.tallies ?? {}) },
        h2h: { ...crew.h2h },
        results: remember(crew.results, res.key),
        games: crew.games + 1,
        lastAt: Math.max(crew.lastAt, res.at),
    };
    for (const r of res.rows) if (!c.members.includes(r.id)) c.members.push(r.id);
    const day = dayOf(res.at);
    if (c.lastNight !== day) {
        c.nights = crew.nights + 1;
        c.lastNight = day;
    }
    // Wins and the winning run
    const winners = res.rows.filter((r) => isWin(res, r.id)).map((r) => r.id);
    for (const w of winners) {
        c.wins[w] = (c.wins[w] ?? 0) + 1;
        c.gameWins[res.game]![w] = (c.gameWins[res.game]![w] ?? 0) + 1;
    }
    if (winners.length === 1) c.run = crew.run?.uid === winners[0] ? { uid: winners[0], n: crew.run.n + 1 } : { uid: winners[0], n: 1 };
    else c.run = undefined;
    for (const [award, who] of Object.entries(res.awards ?? {})) c.awards[award] = { ...(c.awards[award] ?? {}), [who]: (c.awards[award]?.[who] ?? 0) + 1 };
    for (const row of res.rows)
        for (const [k, v] of Object.entries(row.counts ?? {}))
            if (v > 0) c.tallies![k] = { ...(c.tallies![k] ?? {}), [row.id]: (c.tallies![k]?.[row.id] ?? 0) + v };
    // Head to head: every pair, whoever finished higher
    for (let i = 0; i < res.rows.length; i++)
        for (let j = i + 1; j < res.rows.length; j++) {
            const a = res.rows[i], b = res.rows[j];
            if (a.rank === b.rank) continue;
            const [key, flipped] = pairKey(a.id, b.id);
            const aAbove = a.rank < b.rank;
            const firstWon = flipped ? !aAbove : aAbove;
            const [x, y] = c.h2h[key] ?? [0, 0];
            c.h2h[key] = firstWon ? [x + 1, y] : [x, y + 1];
        }
    // 🏆 The Hall of Fame
    let news: RecordNews | undefined;
    const spec = RECORDS[res.game];
    if (spec) {
        const top = res.rows.filter((r) => !r.noScore).sort((a, b) => (spec.lower ? a.score - b.score : b.score - a.score))[0];
        const prev = crew.records[res.game];
        if (top && (spec.lower || top.score > 0) && (!prev || better(spec, top.score, prev.score))) {
            const name = c.names[top.id] ?? 'Someone';
            c.records[res.game] = { uid: top.id, name, score: top.score, at: res.at };
            if (prev)
                news = { key: res.key, at: res.at, game: res.game, uid: top.id, name, score: top.score, prev: { uid: prev.uid, name: c.names[prev.uid] ?? prev.name, score: prev.score, at: prev.at } };
        }
    }
    return { crew: c, news };
};

// ── Reading a crew ──────────────────────────────────────────────────
export const champion = (c: Crew): { uid: string; wins: number } | null => {
    const top = Object.entries(c.wins).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] > 0 ? { uid: top[0], wins: top[1] } : null;
};
export type Rivalry = { a: string; b: string; aWins: number; bWins: number };
export const rivalries = (c: Crew, among?: string[], n = 3): Rivalry[] =>
    Object.entries(c.h2h)
        .map(([k, [x, y]]) => {
            const [a, b] = k.split('|');
            return x >= y ? { a, b, aWins: x, bWins: y } : { a: b, b: a, aWins: y, bWins: x };
        })
        .filter((r) => !among || (among.includes(r.a) && among.includes(r.b)))
        .sort((p, q) => q.aWins + q.bWins - (p.aWins + p.bWins) || Math.abs(p.aWins - p.bWins) - Math.abs(q.aWins - q.bWins))
        .slice(0, n);
/** Who has the most of a counted thing (TALLIES). */
export const topTally = (c: Crew, key: string): { uid: string; n: number } | null => {
    const top = Object.entries(c.tallies?.[key] ?? {}).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] > 0 ? { uid: top[0], n: top[1] } : null;
};
/** Most-awarded member for an award. */
export const topFor = (c: Crew, award: string): { uid: string; n: number } | null => {
    const top = Object.entries(c.awards[award] ?? {}).sort((a, b) => b[1] - a[1])[0];
    return top ? { uid: top[0], n: top[1] } : null;
};

// ── 🏷️ Moving to a new phone ────────────────────────────────────────
/** The crew with every mention of `from` moved to `to` (records merged). */
export const moveMember = (c: Crew, from: string, to: string): Crew => {
    const sw = (id: string) => (id === from ? to : id);
    const mergeCounts = (o: Record<string, number>) => {
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(o)) out[sw(k)] = (out[sw(k)] ?? 0) + v;
        return out;
    };
    const h2h: Record<string, [number, number]> = {};
    for (const [k, [x, y]] of Object.entries(c.h2h)) {
        const [a, b] = k.split('|').map(sw);
        if (a === b) continue;
        const [key, flipped] = pairKey(a, b);
        const [px, py] = h2h[key] ?? [0, 0];
        h2h[key] = flipped ? [px + y, py + x] : [px + x, py + y];
    }
    const names = { ...c.names };
    if (names[from] && !names[to]) names[to] = names[from];
    delete names[from];
    return {
        ...c,
        members: [...new Set(c.members.map(sw))],
        names,
        records: Object.fromEntries(Object.entries(c.records).map(([g, r]) => [g, r && { ...r, uid: sw(r.uid) }])),
        wins: mergeCounts(c.wins),
        gameWins: Object.fromEntries(Object.entries(c.gameWins).map(([g, o]) => [g, mergeCounts(o ?? {})])),
        awards: Object.fromEntries(Object.entries(c.awards).map(([a, o]) => [a, mergeCounts(o)])),
        tallies: Object.fromEntries(Object.entries(c.tallies ?? {}).map(([a, o]) => [a, mergeCounts(o)])),
        h2h,
        run: c.run && { ...c.run, uid: sw(c.run.uid) },
    };
};

/** Two sets of personal records added together (old phone + new phone). */
export const mergeRecords = (a: Records, b: Records): Records => {
    const add = <K extends string>(x?: Partial<Record<K, number>>, y?: Partial<Record<K, number>>) => {
        const out: Partial<Record<K, number>> = { ...(x ?? {}) };
        for (const [k, v] of Object.entries(y ?? {}) as [K, number][]) out[k] = (out[k] ?? 0) + (v ?? 0);
        return out;
    };
    const bests: Records['bests'] = { ...(a.bests ?? {}) };
    for (const [g, v] of Object.entries(b.bests ?? {}) as [GameType, { score: number; at: number }][]) {
        const spec = RECORDS[g];
        if (!bests[g] || (spec ? better(spec, v.score, bests[g]!.score) : v.score > bests[g]!.score)) bests[g] = v;
    }
    return {
        bests,
        wins: add(a.wins, b.wins),
        plays: add(a.plays, b.plays),
        awards: add(a.awards, b.awards) as Record<string, number>,
        tallies: add(a.tallies, b.tallies) as Record<string, number>,
        streak: { cur: b.streak?.cur ?? 0, best: Math.max(a.streak?.best ?? 0, b.streak?.best ?? 0) },
        nights: (a.nights ?? 0) + (b.nights ?? 0),
        lastNight: b.lastNight ?? a.lastNight,
        results: [...new Set([...(a.results ?? []), ...(b.results ?? [])])].slice(-RECENT),
        firstAt: Math.min(a.firstAt ?? Infinity, b.firstAt ?? Infinity) === Infinity ? undefined : Math.min(a.firstAt ?? Infinity, b.firstAt ?? Infinity),
    };
};

// A player tag: 12 random letters/digits with no look-alikes (no 0/O,
// 1/I/L), shown as ABCD-EFGH-JKMN. It's the key to your records on a new
// phone, so it must be impossible to guess: 31^12 (about 8 × 10^17)
// possibilities, drawn from a secure random source (see store.ts).
// Older phones made 6-character tags (ABC-DEF); those still work until the
// phone swaps them for a long one.
export const TAG_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const TAG_LEN = 12;
const LEGACY_LEN = 6;
const group = (s: string) => (s.length === LEGACY_LEN ? `${s.slice(0, 3)}-${s.slice(3)}` : s.match(/.{1,4}/g)!.join('-'));

// `randomBytes(n)` must return n random bytes. Each byte is used only if
// it's below 248 (= 8 × 31), so every symbol is exactly equally likely.
export const makeTag = (randomBytes: (n: number) => Uint8Array): string => {
    let s = '';
    while (s.length < TAG_LEN) {
        for (const b of randomBytes(32)) {
            if (b < 248 && s.length < TAG_LEN) s += TAG_ABC[b % 31];
        }
    }
    return group(s);
};
export const isLegacyTag = (tag: string): boolean => tag.replace(/-/g, '').length === LEGACY_LEN;
/** A typed tag tidied to ABCD-EFGH-JKMN (or an old ABC-DEF), or '' if it can't be one. */
export const cleanTag = (raw: string): string => {
    const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return (s.length === TAG_LEN || s.length === LEGACY_LEN) && [...s].every((ch) => TAG_ABC.includes(ch)) ? group(s) : '';
};
