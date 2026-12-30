// The real applyPassSuccess under each anti-stall rule.
import { applyPassSuccess } from '../src/games/pass-the-bomb/logic/timer/game';
import { HEAT_MAX_MS } from '../src/games/pass-the-bomb/logic/timer/stallRules';
import { allowanceFor } from '../src/games/pass-the-bomb/data/prompts';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));
const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), isReady: true }));
const group: any = { id: 'G', players, hostId: 'a' };
const base = (extra: any = {}): any => ({
  phase: 'playing', currentHolderId: 'a', timerMode: 'mixed', timerStartedAt: 0, timerDuration: 60, correctWire: 'red',
  personality: 'normal', personalityEffect: 'normal', personalityName: '', personalityEmoji: '', personalityDescription: '',
  instructions: { a: 'Name 3 fruits' }, instructionIds: {}, instructionFallbacks: {}, passHistory: [], lives: { a: 3, b: 3, c: 3, d: 3 },
  ghosts: [], everGhosted: [], roundNumber: 2, usedPersonalities: [], usedInstructions: [], boomerangUsed: {}, chainPassed: ['a'],
  ghostImmunePlayers: [], speedMultiplier: 1, seatingOrder: [], wrongPassCounts: {}, holdCounts: {}, disputes: [], fusePoints: { a: 10 },
  duelChips: {}, pointEvents: [], bettingTickets: {}, tbcTickets: {}, usedQuizQuestions: [], roundSummaries: [], profile: undefined, ...extra,
});

// ⚡ quick pass
let u: any = {};
applyPassSuccess(u, base({ stallRule: 'speed', combo: 1 }), group, 'a', 'b', 100000, { heldMs: 2500 });
let ev = u['gameState.passHistory'].at(-1);
ok(ev.quick === true && ev.fp === 4 && ev.heldMs === 2500, 'quick pass tagged +4 (combo x2)');
ok(u['gameState.fusePoints'].a === 14, 'FP paid');
ok(u['gameState.combo'] === 2, 'combo grows');
ok(!(u['gameState.pointEvents'] ?? []).some((e: any) => /Survived|Pot/.test(e.reason)), 'no flat +2, no pot');
ok(typeof u['gameState.instructions'].b === 'string' && !u['gameState.instructions'].b.includes('['), 'receiver gets a filled prompt');

// ⚡ slow pass
u = {};
applyPassSuccess(u, base({ stallRule: 'speed', combo: 3 }), group, 'a', 'b', 100000, { heldMs: 11000 }); // default 5 s task time
ev = u['gameState.passHistory'].at(-1);
ok(ev.quick === false && ev.fp === -10, 'slow pass costs 2/s past 5s (capped by FP 10)');
ok(u['gameState.fusePoints'].a === 0 && u['gameState.combo'] === 0, 'paid, combo reset');

// ⚡ long card: 10 s is still inside its 12 s task time
u = {};
applyPassSuccess(u, base({ stallRule: 'speed', combo: 0, instructionIds: { a: 'pf7' } }), group, 'a', 'b', 100000, { heldMs: 10000 });
ok(u['gameState.passHistory'].at(-1).quick === true, 'long card: 10 s counts as quick');
u = {};
applyPassSuccess(u, base({ stallRule: 'speed', combo: 0, instructionIds: { a: 'pf7' } }), group, 'a', 'b', 100000, { heldMs: 5000 });
ok(u['gameState.passHistory'].at(-1).fp === 4, 'long card in half the time: +1 clean bonus');

// ⚡ in panic: no speed economy
u = {};
applyPassSuccess(u, base({ stallRule: 'speed', phase: 'panic' }), group, 'a', 'b', 100000, { heldMs: 1000 });
ok(u['gameState.passHistory'].at(-1).quick === undefined, 'panic passes not scored');

// 🔥 heat
u = {};
const now = 200000;
// a's card is a long one (12 s task time): 4 s inside it adds no heat
applyPassSuccess(u, base({ stallRule: 'heat', instructionIds: { a: 'pf4' }, heat: { holderId: 'a', base: 2000, since: now - 4000 }, heatStore: { b: { ms: 6000, at: now - 8000 } } }), group, 'a', 'b', now, { heldMs: 4000 });
ok(u['gameState.heatStore'].a.ms === 2000, 'no heat built inside the task time');
const newId = u['gameState.instructionIds'].b;
ok(u['gameState.heat'].holderId === 'b' && u['gameState.heat'].base === 4000, 'receiver warm (6s cooled by 2s)');
ok(u['gameState.heat'].graceMs === allowanceFor(newId), "receiver's grace = their new card's task time");
ok(u['gameState.heatDeadline'] === now + allowanceFor(newId) + (HEAT_MAX_MS - 4000), 'overheat after task time + remaining heat');
u = {};
applyPassSuccess(u, base({ stallRule: 'heat', instructionIds: { a: 'pc3' }, heat: { holderId: 'a', base: 1000, since: now - 11000 } }), group, 'a', 'b', now, { heldMs: 11000 });
ok(u['gameState.heatStore'].a.ms === 7000, 'quick card: 6 s past its 5 s task time = +6 s heat');
ok(u['gameState.passHistory'].at(-1).heat === Math.round(7000 / HEAT_MAX_MS * 100), 'replay shows passer heat %');
ok((u['gameState.pointEvents'] ?? []).some((e: any) => /Survived/.test(e.reason)), 'heat mode keeps the +2');

// old games (no rule): pot still works in mixed mode
u = {};
applyPassSuccess(u, base({}), group, 'a', 'b', 100000, { heldMs: 3000 });
ok((u['gameState.pointEvents'] ?? []).some((e: any) => /Pot banked/.test(e.reason)), 'older game: pot unchanged');

// duel: no stall rules
u = {};
applyPassSuccess(u, base({ stallRule: 'heat', duelRound: true, phase: 'duel' }), group, 'a', 'b', now, { heldMs: 3000 });
ok(u['gameState.heat'] === undefined && u['gameState.heatStore'] === undefined, 'duel: no heat');

console.log(`bomb-pass-speed: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
