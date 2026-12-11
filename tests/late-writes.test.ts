// npx tsx tests/late-writes.test.ts — answers and boards that arrive late
import * as E from '../src/games/match-the-following/logic/engine';
import { currentPicks } from '../src/games/quiz-board/logic/board';

let pass = 0, fail = 0;
const check = (ok: boolean, what: string) => { if (ok) pass++; else { fail++; console.log('  ✗ ' + what); } };

// ── ✏️ Match the Following: a round-2 phone gets round 1's late save ──
{
    let gs = E.newGame(['a', 'b', 'c'], 3, 'wholesome', 0, () => 0.3);
    for (const id of gs.seats) gs = (E.submitAnswer(gs, id, { text: `answer ${id}` }, 1) as { ok: true; gs: typeof gs }).gs;
    gs = E.toMatch(gs, 2, () => 0.3, gs.seats);
    // a's round-1 board, saved and locked
    const lines1 = Object.fromEntries((gs.targets.a ?? []).map((n, i) => [n, gs.order.a[i]]));
    const saved = (E.submitBoard(gs, 'a', lines1, true, 5) as { ok: true; gs: typeof gs }).gs;
    check(E.isLockedIn(saved, 'a') && saved.boardRound?.a === saved.round, 'a save in its own round counts');
    // next round starts…
    let r2 = { ...saved, round: saved.round + 1 };
    r2 = E.toMatch({ ...r2, phase: 'answer', answers: Object.fromEntries(r2.seats.map((id) => [id, { text: `x ${id}`, at: 0 }])) } as typeof gs, 3, () => 0.3, r2.seats);
    // …then round 1's delayed write lands (exactly what mtfSaveBoard writes)
    const late = {
        ...r2,
        lines: { ...r2.lines, a: lines1 },
        locked: { ...r2.locked, a: true },
        boardRev: { ...(r2.boardRev ?? {}), a: 5 },
        boardRound: { ...(r2.boardRound ?? {}), a: saved.round },
    };
    check(!E.isLockedIn(late, 'a'), "a late save from last round doesn't lock you in");
    check(Object.keys(E.boardOf(late, 'a')).length === 0, "…and its lines don't show up");
    check(!E.allLocked({ ...late, locked: { a: true, b: true, c: true } as Record<string, boolean>, boardRound: { a: saved.round, b: late.round, c: late.round } }, ['a', 'b', 'c']), "…and it can't end the matching early");
    check(E.scoreRound(late).correct.a === 0, "…and it isn't scored");
    const fresh = E.submitBoard(late, 'a', {}, false, 1);
    check(fresh.ok, 'a new save this round still works (old round rev ignored)');
}

// ── 🧠 Quiz Board: a late answer for the previous tile ──
{
    const gs = {
        current: { tileIndex: 7 },
        picks: { a: { option: 1, at: 0, q: 3 }, b: { option: 2, at: 0, q: 7 }, c: { option: 0, at: 0 } },
    } as any;
    const p = currentPicks(gs);
    check(!('a' in p), "an answer for the previous tile doesn't count as answered");
    check('b' in p && 'c' in p, 'this tile\'s answers (and old-version ones) do');
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
