// Name 3 doesn't wait for judges who've gone, and Pass the Bomb pays the
// leaderboard by final place only (plus the capped game-winner bet).
import { readFileSync } from 'fs';
import { join } from 'path';
import { newShowdown, settle, withVote, INTRO_MS, pickKind } from '../src/games/pass-the-bomb/logic/timer/showdownRules';
import { duelShowdownFields } from '../src/games/pass-the-bomb/logic/timer/showdown';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
const nm = (id: string) => id.toUpperCase();
const rng = () => 0.3;
const after = INTRO_MS + 1000;

// ── Name 3 judges ─────────────────────────────────────────────────
{
  const s = newShowdown({ context: 'duel', a: 'a', b: 'b', judges: ['c', 'd', 'e'], now: 0, kind: 'name3', rng });
  const one = withVote(s, 'c', 'a')!;
  ok(settle(one, after, nm, rng) === null, 'still waits while two judges are here and have not voted');
  const r1 = settle(one, after, nm, rng, ['d', 'e'])!;
  ok(!!r1?.resolvedAt && r1.winnerId === 'a', 'the other two left: the vote closes now and c\'s vote decides');
  ok(r1.resolvedAt === after, 'closed at once, not after the full wait');
  ok(settle(one, INTRO_MS - 1, nm, rng, ['d', 'e']) === null, 'never closes before the intro card ends');
  const r2 = settle(s, after, nm, rng, ['c', 'd', 'e'])!;
  ok(!!r2?.resolvedAt && /bomb picked/.test(r2.reason!), 'every judge gone: the bomb picks straight away');
  const two = withVote(withVote(s, 'c', 'b')!, 'd', 'b')!;
  const r3 = settle(two, after, nm, rng, ['d', 'e'])!;
  ok(r3?.winnerId === 'b' && /2–0/.test(r3.reason!), 'a judge who voted and then left still counts');
  const all = withVote(withVote(withVote(s, 'c', 'a')!, 'd', 'b')!, 'e', 'a')!;
  ok(settle(all, after, nm, rng)?.winnerId === 'a', 'everyone here voted: closes as before');
  ok(settle(one, (s.voteBy ?? 0) + 1, nm, rng)?.resolvedAt !== undefined, 'time running out still closes it');
}

// ── Away phones aren't picked to judge ────────────────────────────
{
  const players = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  const gs: any = { profile: undefined };
  const realRandom = Math.random;
  Math.random = () => 0.99; // steer the pick to Name 3
  const f = duelShowdownFields(gs, players, ['a', 'b'], ['d']) as any;
  const judges = f['gameState.showdown'].judges as string[];
  ok(judges.join() === 'c,e', 'away player d is left out of the judges');
  const none = duelShowdownFields(gs, players, ['a', 'b'], ['c', 'd', 'e']) as any;
  ok(none['gameState.showdown'].kind !== 'name3', 'no judges online: Name 3 is never picked');
  Math.random = realRandom;
  ok(f['gameState.showdown'].kind === 'name3' && pickKind(2, () => 0.99) === 'name3', 'with judges online, Name 3 can still come up');
}

// ── Leaderboard: places only ──────────────────────────────────────
{
  const dir = join(__dirname, '../src/games/pass-the-bomb');
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');
  for (const f of ['logic/timer/hotPotatoDuel.ts', 'logic/timer/duelFastestFinger.ts', 'logic/timer/game.ts', 'logic/timer/ghostTournament.ts', 'logic/pass/passGame.ts']) {
    ok(!/addScore\s*\(/.test(read(f)), `${f}: no per-round addScore`);
  }
  const bet = read('logic/timer/betEngine.ts');
  const calls = bet.split(/addScore\s*\(/).length - 1;
  const winnerPart = bet.slice(bet.indexOf('export const settleWinnerBets'));
  ok(calls === 1 && /addScore\s*\(/.test(winnerPart), 'bets: only the game-winner bet adds leaderboard points');
  ok(!/scorePoints/.test(bet.slice(bet.indexOf('export const settleBets'), bet.indexOf('export const settleWinnerBets'))), 'duel and match bets carry no leaderboard points');
  const hp = read('logic/timer/hotPotatoDuel.ts');
  ok(!/ROUND_WIN_SCORE/.test(hp), 'Hot Potato survivor gets FP, not leaderboard points');
}

console.log(`bomb-showdown-judges: ${pass} pass, ${fail} fail`);
if (fail) process.exit(1);
