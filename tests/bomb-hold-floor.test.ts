// The hold time a phone reports is checked against the shared timestamps,
// and the bomb game reads the shared server clock, never a phone's own.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { addHoldPause, holdFloorMs, holdKeyOf, HOLD_FLOOR_SLACK_MS, applyPassSuccess } from '../src/games/pass-the-bomb/logic/timer/game';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), isReady: true }));
const group: any = { id: 'G', players, hostId: 'a' };
const base = (extra: any = {}): any => ({
  phase: 'playing', currentHolderId: 'b', timerMode: 'mixed', timerStartedAt: 50_000, timerDuration: 60, correctWire: 'red',
  personality: 'normal', personalityEffect: 'normal', personalityName: '', personalityEmoji: '', personalityDescription: '',
  instructions: { b: 'Name 3 fruits' }, instructionIds: {}, instructionFallbacks: {},
  passHistory: [{ from: 'a', to: 'b', timestamp: 100_000 }], lives: { a: 3, b: 3, c: 3, d: 3 },
  ghosts: [], everGhosted: [], roundNumber: 2, usedPersonalities: [], usedInstructions: [], boomerangUsed: {}, chainPassed: ['a'],
  ghostImmunePlayers: [], speedMultiplier: 1, seatingOrder: [], wrongPassCounts: {}, holdCounts: {}, disputes: [], fusePoints: { a: 10, b: 10 },
  duelChips: {}, pointEvents: [], bettingTickets: {}, tbcTickets: {}, usedQuizQuestions: [], roundSummaries: [], profile: undefined, ...extra,
});
// what passBomb does with a reported hold
const clampHold = (gs: any, holder: string, now: number, reported: number) =>
  Math.min(Math.max(holdFloorMs(gs, holder, now), reported), Math.max(0, now - 100_000) + 10_000);

// ── The floor ─────────────────────────────────────────────────────
{
  const gs = base();
  // b caught it at 100 s; now it's 108 s: held 8 s by the shared timestamps
  ok(holdFloorMs(gs, 'b', 108_000) === 8000 - HOLD_FLOOR_SLACK_MS, 'floor = time since the catch, minus 2 s slack');
  ok(clampHold(gs, 'b', 108_000, 0) === 6000, 'a phone claiming 0 ms is held to 6 s: no fake quick pass');
  ok(clampHold(gs, 'b', 108_000, 7500) === 7500, 'an honest report inside the window is kept as is');
  ok(holdFloorMs(gs, 'b', 101_000) === 0, 'a genuinely quick pass has no floor to speak of');
}
// ── Time the holder couldn't play doesn't count ───────────────────
{
  let gs = base();
  const u: Record<string, unknown> = {};
  addHoldPause(u, gs, 4000);                       // a quirk card / calm pause, now resumed
  gs = { ...gs, holdPause: u['gameState.holdPause'] };
  ok(holdFloorMs(gs, 'b', 108_000) === 8000 - 4000 - HOLD_FLOOR_SLACK_MS, 'a 4 s pause comes off the floor');
  const u2: Record<string, unknown> = { 'gameState.holdPause': gs.holdPause };
  addHoldPause(u2, gs, 3000);                      // then a clingy lock
  ok((u2['gameState.holdPause'] as any).ms === 7000, 'pauses in one hold add up');
  gs = { ...gs, holdPause: u2['gameState.holdPause'] };
  ok(clampHold(gs, 'b', 108_000, 1000) === 1000, 'so an honest quick pass after long pauses still counts as quick');
  // a pause still running when they pass (a calm bomb lets you pass while frozen)
  const frozen = base({ isPaused: true, pausedAt: 104_000 });
  ok(holdFloorMs(frozen, 'b', 108_000) === 8000 - 4000 - HOLD_FLOOR_SLACK_MS, 'a pause still running comes off too');
}
// ── A tally belongs to one hold only ──────────────────────────────
{
  const gs = base();
  const u: Record<string, unknown> = {};
  addHoldPause(u, gs, 5000);
  ok((u['gameState.holdPause'] as any).key === holdKeyOf(gs), 'the tally is tied to this hold');
  // the bomb moves on: c's hold starts fresh, b's old pause doesn't help c
  const next = base({ currentHolderId: 'c', holdPause: u['gameState.holdPause'], passHistory: [...gs.passHistory, { from: 'b', to: 'c', timestamp: 110_000 }] });
  ok(holdFloorMs(next, 'c', 118_000) === 8000 - HOLD_FLOOR_SLACK_MS, 'a new holder starts with no pause credit');
  // a pause staged in the same write that hands the bomb over goes to the new holder
  const u3: Record<string, unknown> = { 'gameState.currentHolderId': 'c', 'gameState.passHistory': next.passHistory };
  addHoldPause(u3, gs, 2000);
  ok((u3['gameState.holdPause'] as any).key === holdKeyOf(next), 'a pause in the same write as the pass counts for the new holder');
}
// ── The checked hold time still drives Speed and Heat ─────────────
{
  let u: any = {};
  applyPassSuccess(u, base({ stallRule: 'speed', combo: 1, currentHolderId: 'a', instructions: { a: 'x' } }), group, 'a', 'b', 108_000, { heldMs: 6000 });
  const ev = u['gameState.passHistory'].at(-1);
  ok(ev.quick !== true, 'held to the 6 s floor, a faked 0 ms is not a quick pass');
  u = {};
  applyPassSuccess(u, base({ stallRule: 'speed', combo: 1, currentHolderId: 'a', instructions: { a: 'x' } }), group, 'a', 'b', 108_000, { heldMs: 1000 });
  ok(u['gameState.passHistory'].at(-1).quick === true, 'a real 1 s pass is still quick');
}
// ── No phone clocks in the bomb game ──────────────────────────────
{
  const root = join(__dirname, '../src/games/pass-the-bomb');
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && files.push(p); } };
  walk(root);
  const offenders = files.filter((f) => readFileSync(f, 'utf8').includes('Date.now()'));
  ok(files.length > 40 && offenders.length === 0, `every bomb file reads the shared server clock (${offenders.map((f) => f.split('pass-the-bomb/')[1]).join(', ') || 'none use Date.now()'})`);
}
console.log(`bomb-hold-floor: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
