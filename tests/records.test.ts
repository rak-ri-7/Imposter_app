// 🏆 Records across groups: tests for shared/records/logic (pure). Run with:
//   npx tsx tests/records.test.ts
import * as R from '../src/shared/records/logic';
import type { GameResult } from '../src/shared/types';

let failed = 0, passed = 0;
const check = (c: unknown, name: string) => (c ? passed++ : (failed++, console.error(`FAIL  ${name}`)));
const section = (n: string) => console.log(`\n${n}`);
const day = (d: number, h = 20) => new Date(2026, 10, d, h).getTime();
let k = 0;
const res = (game: GameResult['game'], rows: [string, number, number][], at: number, awards?: Record<string, string>): GameResult => ({
    key: `${game}:${++k}`, game, at, rows: rows.map(([id, score, rank]) => ({ id, score, rank })), names: { a: 'Rak', b: 'Anu', c: 'Ravi', d: 'Meera', e: 'Joe' }, ...(awards ? { awards } : {}),
});

section('👤 personal records');
{
    let rec: R.Records = {};
    const r1 = res('quiz-board', [['a', 4200, 1], ['b', 3000, 2], ['c', 100, 3]], day(1), {});
    let out = R.applyToRecords(rec, r1, 'a')!;
    rec = out.rec;
    check(rec.wins?.['quiz-board'] === 1 && rec.plays?.['quiz-board'] === 1, 'a win and a play');
    check(rec.bests?.['quiz-board']?.score === 4200 && !out.best, 'first best saved, no news for a first');
    check(R.applyToRecords(rec, r1, 'a') === null, 'the same result is never counted twice');
    check(R.applyToRecords(rec, r1, 'z') === null, "a result I wasn't in changes nothing");
    out = R.applyToRecords(rec, res('quiz-board', [['a', 4600, 1], ['b', 1, 2]], day(1, 22)), 'a')!;
    rec = out.rec;
    check(out.best?.score === 4600 && out.best.prev === 4200, 'beating my best is news');
    check(rec.nights === 1, 'same evening: still 1 game night');
    check(rec.streak?.cur === 2 && rec.streak.best === 2, 'two wins in a row');
    rec = R.applyToRecords(rec, res('match-the-following', [['b', 9, 1], ['a', 5, 2]], day(3), { pokerFace: 'a' }), 'a')!.rec;
    check(rec.streak?.cur === 0 && rec.streak.best === 2, 'a loss ends the run, the best run stays');
    check(rec.awards?.pokerFace === 1 && rec.nights === 2, 'award counted; a new day is a new game night');
    const tie = R.applyToRecords({}, res('card-clash', [['a', 5, 1], ['b', 5, 1]], day(4)), 'a')!.rec;
    check(!tie.wins?.['card-clash'], 'everyone tied first is not a win');
    const lower = R.applyToRecords(rec, res('quiz-board', [['a', 10, 1], ['b', 1, 2]], day(5)), 'a')!;
    check(lower.rec.bests?.['quiz-board']?.score === 4600 && !lower.best, 'a lower score keeps the best');
    check(R.applyToRecords({}, res('roof-race', [['a', 10, 1], ['b', 2, 2]], day(5)), 'a')!.rec.bests?.['roof-race'] === undefined, 'games without a best score only count wins');
    const tr = Object.fromEntries(R.trophiesOf(rec, 150).map((t) => [t.id, t.n]));
    check(tr.firstWin === 1 && tr.pokerFace === 1 && tr.century === 1 && tr.hatTrick === 0, 'trophies follow the records');
    const news = { key: 'q:9', at: day(6), game: 'quiz-board' as const, uid: 'a', name: 'Rak', score: 5000 };
    const cr = R.applyCrewRecord(rec, news, 'a')!;
    check(cr.awards?.crewRecord === 1 && R.applyCrewRecord(cr, news, 'a') === null, 'a crew record counts once');
}

section('👥 crews');
{
    const c1: R.Crew = { ...R.newCrew('c1', day(1)), members: ['a', 'b', 'c', 'd'], lastAt: day(1) };
    const c2: R.Crew = { ...R.newCrew('c2', day(2)), members: ['a', 'x', 'y'], lastAt: day(2) };
    check(R.pickCrew([c1, c2], ['a', 'b', 'c', 'e'])?.id === 'c1', '3 of 4 at the table: that crew');
    check(R.pickCrew([c1, c2], ['a', 'b', 'e', 'f']) === null, 'only 2 in common: not a crew');
    check(R.pickCrew([c1], ['a', 'b', 'c', 'e', 'f', 'g', 'h']) === null, '3 of 7: not most of the table');
    check(R.autoCrewName(day(6)) === `The ${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(day(6)).getDay()]} Crew`, 'automatic name from the weekday');

    let crew = R.newCrew('c', day(1));
    let out = R.applyToCrew(crew, res('quiz-board', [['a', 4200, 1], ['b', 3000, 2], ['c', 100, 3]], day(1)))!;
    crew = out.crew;
    check(crew.records['quiz-board']?.uid === 'a' && crew.records['quiz-board']?.name === 'Rak' && !out.news, 'first record set quietly');
    check(crew.members.length === 3 && crew.games === 1 && crew.nights === 1, 'members, games and nights');
    check(JSON.stringify(crew.h2h['a|b']) === '[1,0]' && JSON.stringify(crew.h2h['b|c']) === '[1,0]', 'head to head counted for every pair');
    const r2 = res('quiz-board', [['b', 4600, 1], ['a', 4000, 2], ['c', 5, 3]], day(2));
    out = R.applyToCrew(crew, r2)!;
    crew = out.crew;
    check(out.news?.uid === 'b' && out.news.score === 4600 && out.news.prev?.uid === 'a' && out.news.prev.score === 4200, 'beating the crew record is news, with who held it');
    check(R.applyToCrew(crew, r2) === null, 'never counted twice');
    check(JSON.stringify(crew.h2h['a|b']) === '[1,1]', 'rivalry evens up');
    crew = R.applyToCrew(crew, res('card-clash', [['b', 30, 1], ['a', 2, 2], ['c', 1, 3]], day(2), { pokerFace: 'c' }))!.crew;
    check(crew.run?.uid === 'b' && crew.run.n === 2 && R.champion(crew)?.uid === 'b', 'winning run and champion');
    check(R.topFor(crew, 'pokerFace')?.uid === 'c', 'award leader');
    const riv = R.rivalries(crew);
    check(riv[0] && riv[0].aWins + riv[0].bWins === 3, 'rivalries, most-played first');

    const moved = R.moveMember(crew, 'a', 'z');
    check(!moved.members.includes('a') && moved.members.includes('z'), 'moving phones: member swapped');
    check(moved.h2h['b|z'] && moved.h2h['b|z'][0] + moved.h2h['b|z'][1] === 3 && !moved.h2h['a|b'], 'rivalry follows the new phone');
    check(moved.names.z === 'Rak', 'name follows too');
}

section('🏷️ tags and merging');
{
    const bytes = (n: number) => Uint8Array.from(require('crypto').randomBytes(n));
    const t = R.makeTag(bytes);
    check(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(t) && !/[01OIL]/.test(t), 'tag: ABCD-EFGH-JKMN (12 symbols), no look-alikes');
    check(R.cleanTag(t.toLowerCase().replace(/-/g, ' ')) === t, 'typed loosely, read right');
    check(R.cleanTag('AB') === '' && R.cleanTag('ABC-DE0') === '' && R.cleanTag('ABCD-EFGH-JKM') === '', 'not a tag: empty');
    check(R.cleanTag('abc def') === 'ABC-DEF' && R.isLegacyTag('ABC-DEF') && !R.isLegacyTag(t), 'old 6-symbol tags still read');
    // every symbol equally likely (bytes 248-255 are skipped, not wrapped round)
    const counts: Record<string, number> = {};
    for (let i = 0; i < 20000; i++) for (const ch of R.makeTag(bytes).replace(/-/g, '')) counts[ch] = (counts[ch] ?? 0) + 1;
    const vals = Object.values(counts), mean = (20000 * 12) / 31;
    check(Object.keys(counts).length === 31 && vals.every((v) => Math.abs(v - mean) < mean * 0.05), 'no symbol is noticeably more likely than another');
    const seen = new Set(Array.from({ length: 5000 }, () => R.makeTag(bytes)));
    check(seen.size === 5000, '5,000 tags, no repeats');
    const m = R.mergeRecords({ wins: { 'quiz-board': 2 }, bests: { 'quiz-board': { score: 10, at: 1 } }, nights: 3, streak: { cur: 1, best: 4 } }, { wins: { 'quiz-board': 1, 'card-clash': 1 }, bests: { 'quiz-board': { score: 20, at: 2 } }, nights: 1, streak: { cur: 2, best: 2 } });
    check(m.wins?.['quiz-board'] === 3 && m.wins?.['card-clash'] === 1 && m.bests?.['quiz-board']?.score === 20 && m.nights === 4 && m.streak?.best === 4, 'two phones of records add up');
}

section('🕵️ ⏱️ 💣 round games');
{
    // Stop the Timer: closer is better; a non-stopper has no score
    let rec: R.Records = {};
    rec = R.applyToRecords(rec, { ...res('stop-the-timer', [['a', 240, 1], ['b', 900, 2]], day(7)), rows: [{ id: 'a', score: 240, rank: 1 }, { id: 'b', score: 0, rank: 2, noScore: true }] }, 'a')!.rec;
    let o = R.applyToRecords(rec, res('stop-the-timer', [['a', 80, 1], ['b', 500, 2]], day(7)), 'a')!;
    check(o.best?.score === 80 && o.best.prev === 240 && o.rec.bests?.['stop-the-timer']?.score === 80, 'a closer stop is a new best');
    o = R.applyToRecords(o.rec, res('stop-the-timer', [['b', 10, 1], ['a', 300, 2]], day(7)), 'a')!;
    check(o.rec.bests?.['stop-the-timer']?.score === 80 && !o.best, 'a further stop keeps the best');
    const nb = R.applyToRecords({}, { ...res('stop-the-timer', [], day(7)), rows: [{ id: 'b', score: 0, rank: 2, noScore: true }, { id: 'a', score: 10, rank: 1 }] }, 'b')!;
    check(!nb.rec.bests?.['stop-the-timer'], "didn't stop: no best");
    check(R.trophiesOf(o.rec, 0).find((t) => t.id === 'stopwatch')!.n === 1, '⏱️ within 0.10 s earns Human stopwatch');
    let crew = R.newCrew('t', day(7));
    crew = R.applyToCrew(crew, res('stop-the-timer', [['a', 400, 1], ['b', 900, 2], ['c', 950, 3]], day(7)))!.crew;
    const out = R.applyToCrew(crew, res('stop-the-timer', [['b', 120, 1], ['a', 300, 2], ['c', 999, 3]], day(7)))!;
    check(out.news?.uid === 'b' && out.news.score === 120 && out.crew.records['stop-the-timer']?.score === 120, 'crew record: the closest stop');

    // Imposter and Bomb: counts add up
    const imp: GameResult = { ...res('imposter', [], day(8)), rows: [
        { id: 'a', score: 0, rank: 1, noScore: true, counts: { imposter: 1, escaped: 1 } },
        { id: 'b', score: 0, rank: 2, noScore: true },
        { id: 'c', score: 0, rank: 2, noScore: true },
    ] };
    const ra = R.applyToRecords({}, imp, 'a')!.rec;
    check(ra.tallies?.imposter === 1 && ra.tallies?.escaped === 1 && ra.wins?.imposter === 1 && !ra.bests?.imposter, 'imposter: counts and a win, no best');
    let c2 = R.applyToCrew(R.newCrew('i', day(8)), imp)!.crew;
    c2 = R.applyToCrew(c2, { ...res('pass-the-bomb', [], day(8)), rows: [
        { id: 'b', score: 0, rank: 1, noScore: true, counts: { defused: 3 } },
        { id: 'a', score: 0, rank: 2, noScore: true, counts: { defused: 1, booms: 2 } },
        { id: 'c', score: 0, rank: 3, noScore: true },
    ] })!.crew;
    check(R.topTally(c2, 'escaped')?.uid === 'a' && R.topTally(c2, 'defused')?.uid === 'b' && R.topTally(c2, 'defused')?.n === 3, 'crew: most escapes, most defused');
    check(!c2.records['pass-the-bomb'] && !c2.records.imposter, 'no score games make no Hall of Fame score record');
    const mv = R.moveMember(c2, 'a', 'z');
    check(mv.tallies?.escaped?.z === 1 && !mv.tallies?.escaped?.a, 'counts follow a new phone');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) throw new Error(`${failed} test(s) failed`);
