// Bomb game rework: prompt deck, pass-back rule, anti-stall rules, showdowns, door.
import { getRandomInstruction, getRandomPersonality, bombPersonalities, instructions, instructionAnswerTypes } from '../src/games/pass-the-bomb/data/content';
import { PROMPTS } from '../src/games/pass-the-bomb/data/prompts';
import { speedOutcome, heatAt, heatAfterHold, HEAT_MAX_MS, SPEED_FREE_MS } from '../src/games/pass-the-bomb/logic/timer/stallRules';
import { newShowdown, settle, withTap, withPick, withVote, pickKind, REFLEX_WINDOW_MS, REFLEX_MAX_TRIES } from '../src/games/pass-the-bomb/logic/timer/showdownRules';
import { passBackBlocked, spotOf } from '../src/games/pass-the-bomb/logic/timer/game';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => (c ? pass++ : (fail++, console.log('FAIL', m)));

// ── prompt deck ──
import { DROPPED_IDS } from '../src/games/pass-the-bomb/data/content';
ok(PROMPTS.every((p) => instructions.includes(p)) && instructions.length >= 200, 'deck = look cards + prompts');
ok(!instructions.some((i) => DROPPED_IDS.has(i.id)), 'no dropped cards in the deck');
ok(!instructions.some((i) => /raise a hand|everyone points|Everyone (touch|freeze)|says .* next|whoever .* next(?! to)\b/i.test(i.text)), 'nothing that waits on other players');
ok(Object.keys(instructionAnswerTypes).length > 0, 'memory cards still checked');
ok(PROMPTS.every((p) => !/^pass to/i.test(p.text)), 'prompts are all "do this"');
ok(instructions.filter((i) => i.text.includes('[NOT]')).length >= 10, '[NOT] cards');
ok(new Set(PROMPTS.map((p) => p.id)).size === PROMPTS.length, 'unique ids');
const ids = ['a', 'b', 'c', 'd'];
const names = { a: 'Rakesh', b: 'Swathi', c: 'Bharat', d: 'Radhika' };
const ctx: any = { passHistoryLength: 0, roundNumber: 4, chainPassed: [], activePlayerIds: ids, holderId: 'a', everGhosted: [], seatingOrder: ids, holdCounts: {}, wireCutters: [], passCounts: {}, profile: { crowd: 'friends', spice: 'savage', tastes: ['cricket'] }, playerNames: names };
let sawPlayer = false, leftToken = false, namedHolder = false;
for (let i = 0; i < 400; i++) {
  const ins = getRandomInstruction([], ctx);
  if (/\[[A-Z_]+\]/.test(ins.text)) leftToken = true;
  if (['Swathi', 'Bharat', 'Radhika'].some((n) => ins.text.includes(n))) sawPlayer = true;
  if (ins.text.includes('Rakesh')) namedHolder = true;
}
ok(!leftToken, 'every token filled');
ok(sawPlayer, '[PLAYER] prompts name someone else');
ok(!namedHolder, 'never names the holder themselves');
let noNamesHasPlayer = false;
for (let i = 0; i < 300; i++) { const t = getRandomInstruction([], { ...ctx, playerNames: undefined }).text; if (t.includes('[PLAYER]')) noNamesHasPlayer = true; }
ok(!noNamesHasPlayer, 'no names: [PLAYER] prompts skipped');
const wholesome = { ...ctx, profile: { crowd: 'family', spice: 'wholesome', tastes: [] } };
let spicy = false;
for (let i = 0; i < 300; i++) { const ins = getRandomInstruction([], wholesome); if (ins.spice) spicy = true; }
ok(!spicy, 'wholesome group never gets cheeky/savage prompts');

// ── NOT twists + fallbacks ──
import { allowanceFor, PROMPT_TIME_MS, NOT_EXTRA_MS } from '../src/games/pass-the-bomb/data/prompts';
ok(PROMPTS.every((p) => !!p.fallback), 'every prompt has a fallback');
ok(PROMPTS.filter((p) => p.nots?.length).length >= 50, 'most prompts have NOT twists');
let twisted = 0, twistable = 0, badTwist = false, fbLeft = false, fbEmpty = false;
const pctx = { ...ctx, promptsOnly: true };
for (let i = 0; i < 1000; i++) {
  const ins = getRandomInstruction([], pctx);
  const hasTwists = !!PROMPTS.find((p) => p.id === ins.id.split('~')[0])?.nots?.length;
  if (hasTwists) twistable++;
  if (ins.id.includes('~n')) {
    twisted++;
    if (!/NOT/.test(ins.text)) badTwist = true;
  }
  if (!ins.fallbackText) fbEmpty = true;
  if (/\[[A-Z_]+\]/.test(ins.fallbackText ?? '')) fbLeft = true;
}
ok(twisted / twistable > 0.3 && twisted / twistable < 0.5, `about 40% of twistable cards twisted (${twisted}/${twistable})`);
ok(!badTwist, 'a twisted card says NOT');
ok(!fbEmpty && !fbLeft, 'every dealt card has a filled-in fallback');
ok(allowanceFor('pf4') === PROMPT_TIME_MS.long && allowanceFor('pf4~n1') === PROMPT_TIME_MS.long + NOT_EXTRA_MS, 'a twist adds task time');
const usedAll = PROMPTS.filter((p) => p.id !== 'po8').map((p) => p.id + '~n0');
let onlyPo8 = true;
for (let i = 0; i < 50; i++) if (getRandomInstruction(usedAll, pctx).id.split('~')[0] !== 'po8') onlyPo8 = false;
ok(onlyPo8, 'a twisted card counts as its base when avoiding repeats');

// promptsOnly (pass mode): never a "pass to" card
let lookInPass = false;
for (let i = 0; i < 300; i++) if (/^Pass to/i.test(getRandomInstruction([], pctx).text)) lookInPass = true;
ok(!lookInPass, 'pass mode only gets "do this" cards');
// [NOT] flips both ways, in capitals
let withNot = 0, withoutNot = 0;
// (i6 is one card of many: draw enough that it reliably turns up both ways)
for (let i = 0; i < 20000; i++) {
  const ins = getRandomInstruction([], ctx);
  if (ins.id === 'i6') (ins.text.includes(' NOT wearing') ? withNot++ : withoutNot++);
}
ok(withNot > 0 && withoutNot > 0, `i6 comes both ways (${withNot}/${withoutNot})`);
// both kinds get dealt
let looks = 0, prompts = 0;
for (let i = 0; i < 500; i++) (/^Pass to/i.test(getRandomInstruction([], ctx).text) ? looks++ : prompts++);
ok(looks > 50 && prompts > 50, `mixed deck (${looks} pass-to / ${prompts} other)`);

// 🔢 counts
import { applyCount, pickCount, isInstructionEligible } from '../src/games/pass-the-bomb/data/content';
ok(applyCount('Name {n} {thing|things} that {is|are} red', 1) === 'Name 1 thing that is red', 'count 1 singular');
ok(applyCount('Name {n} {thing|things} that {is|are} red', 3) === 'Name 3 things that are red', 'count 3 plural');
ok(applyCount('Name {n} {[TOPIC_THING]|[TOPIC_THINGS]}', 2) === 'Name 2 [TOPIC_THINGS]', 'topic plural token');
const spread = { 1: 0, 2: 0, 3: 0 } as Record<number, number>;
let rr = 1; const lcg = () => ((rr = (rr * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 3000; i++) spread[pickCount(lcg)]++;
ok(spread[1] > 600 && spread[1] < 900 && spread[3] > spread[2], `count spread 1:${spread[1]} 2:${spread[2]} 3:${spread[3]}`);
ok(allowanceFor('pn7~c1') === PROMPT_TIME_MS.quick && allowanceFor('pn14~c2') === PROMPT_TIME_MS.medium && allowanceFor('pn14~c3') === PROMPT_TIME_MS.long, 'task time follows the count');
ok(PROMPTS.length >= 215, `prompt deck size ${PROMPTS.length}`);
let dish = false;
for (let i = 0; i < 400; i++) if (/dishs|animes\b/.test(getRandomInstruction([], { ...pctx, profile: { crowd: 'friends', spice: 'cheeky', tastes: ['food', 'anime'] } }).text)) dish = true;
ok(!dish, 'no "dishs" / "animes"');
let twoOn1 = false;
for (let i = 0; i < 3000; i++) { const r = getRandomInstruction([], pctx); if (/~c1/.test(r.id) && /\btwo\b|same letter/.test(r.text)) twoOn1 = true; }
ok(!twoOn1, 'no "two…" twists on a count of 1');

// 🧠 memory timing + dropped shop/bet cards
ok(['m14','m15','m16','m17','m18','m19','m20','m21','m22'].every((id) => !instructions.some((i) => i.id === id)), 'shop/bet/auction memory cards dropped');
const m7 = instructions.find((i) => i.id === 'm7')!;
const m1 = instructions.find((i) => i.id === 'm1')!;
ok(!isInstructionEligible(m1, { ...ctx, roundNumber: 4, passHistoryLength: 0 }), 'no memory card as a round\'s first card');
ok(!isInstructionEligible(m7, { ...ctx, roundNumber: 2, passHistoryLength: 3 }), 'lost-a-life card waits for round 3');

// ── quiz gone ──
ok(!bombPersonalities.some((p) => p.effect === 'quiz'), 'no Quiz Bomb');
for (let i = 0; i < 200; i++) if (getRandomPersonality([], 8, 'on', 5).effect === 'quiz') { ok(false, 'quiz dealt'); break; }

// ── pass back ──
const gs: any = { passHistory: [{ from: 'b', to: 'a', timestamp: 1, instruction: '' }], personalityEffect: 'normal', boomerangUsed: {}, duelRound: false };
ok(passBackBlocked(gs, 4, 'a', 'b'), 'cannot hand straight back');
ok(!passBackBlocked(gs, 4, 'a', 'c'), 'anyone else fine');
ok(!passBackBlocked(gs, 2, 'a', 'b'), 'two left: allowed');
ok(!passBackBlocked({ ...gs, personalityEffect: 'boomerang' }, 4, 'a', 'b'), 'boomerang send-back allowed');
ok(passBackBlocked({ ...gs, personalityEffect: 'boomerang', boomerangUsed: { a: true } }, 4, 'a', 'b'), 'boomerang used up');
ok(!passBackBlocked({ ...gs, duelRound: true }, 4, 'a', 'b'), 'duel: allowed');

// ── ⚡ pass speed ──
let o = speedOutcome(3000, 0, 10);
ok(o.quick && o.fp === 3 && o.combo === 1, 'quick pass +3');
o = speedOutcome(SPEED_FREE_MS, 2, 10);
ok(o.quick && o.fp === 5 && o.combo === 3, 'combo x3: +5');
o = speedOutcome(1000, 9, 0);
ok(o.fp === 7, 'combo bonus caps at +7');
o = speedOutcome(9400, 3, 50);
ok(!o.quick && o.fp === -8 && o.combo === 0, '4 whole seconds over: −8, combo broken');
o = speedOutcome(30000, 0, 5);
ok(o.fp === -5, 'cost capped at what you have');
o = speedOutcome(30000, 0, 0);
ok(o.fp === 0, 'broke player pays nothing');

// ── ⏱ task time ──
ok(PROMPTS.every((p) => !!p.time), 'every prompt has a task time');
ok(speedOutcome(7900, 0, 10, 8000).quick && !speedOutcome(8100, 0, 10, 8000).quick, 'task time sets the quick window');
ok(speedOutcome(4000, 0, 10, 8000).fp === 4 && speedOutcome(4100, 0, 10, 8000).fp === 3, 'clean bonus at half a medium card');
ok(speedOutcome(2000, 0, 10, 5000).fp === 3, 'no clean bonus on quick cards');
ok(speedOutcome(13000, 0, 50, 8000).fp === -10, 'cost counts from the task time');
ok(heatAfterHold(1000, 6000, 8000) === 1000 && heatAfterHold(1000, 10000, 8000) === 3000, 'heat waits for the task time');

// ── 🔥 heat ──
ok(heatAt(undefined, 'a', 0) === 0, 'cold start');
ok(heatAfterHold(0, 5000) === 5000 && heatAfterHold(9000, 9000) === HEAT_MAX_MS, 'heat fills and caps');
const store = { a: { ms: 8000, at: 1000 } };
ok(heatAt(store, 'a', 1000) === 8000, 'no cooling instantly');
ok(heatAt(store, 'a', 5000) === 7000, 'cools 1s per 4s away');
ok(heatAt(store, 'a', 100000) === 0, 'fully cools');

// ── showdowns ──
const nm = (id: string) => id.toUpperCase();
let r = 0; const rng = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
ok(pickKind(0, () => 0.99) !== 'name3', 'no judges: no Name 3');
// reflex
let s = newShowdown({ context: 'duel', a: 'a', b: 'b', judges: [], now: 0, kind: 'reflex', rng });
ok(settle(s, (s.goAt ?? 0) + 100, nm) === null, 'reflex waits for taps');
let s2 = withTap(s, 'a', 210)!; s2 = withTap(s2, 'b', 180)!;
let res = settle(s2, (s.goAt ?? 0) + 500, nm)!;
ok(res.winnerId === 'b' && res.loserId === 'a', 'faster tap wins');
ok(withTap(s2, 'a', 100) === null, 'one tap each');
ok(withTap(s, 'c', 100) === null, 'onlookers cannot tap');
res = settle(withTap(s, 'a', -50)!, 0, nm)!;
ok(res.winnerId === 'b' && /jumped/.test(res.reason!), 'early tap loses on the spot');
const both = withTap(withTap(s, 'a', -10)!, 'b', -20)!;
const again = settle(both, (s.goAt ?? 0) + REFLEX_WINDOW_MS + 1, nm)!;
ok(!again.resolvedAt && again.tries === 2 && Object.keys(again.taps!).length === 0, 'both early: go again');
let x: any = { ...s, tries: REFLEX_MAX_TRIES };
x = settle(x, (s.goAt ?? 0) + REFLEX_WINDOW_MS + 1, nm);
ok(!!x.resolvedAt && /bomb picked/.test(x.reason), 'too many retries: the bomb picks');
res = settle(withTap(s, 'a', 300)!, (s.goAt ?? 0) + REFLEX_WINDOW_MS + 1, nm)!;
ok(res.winnerId === 'a', 'only one tapped: they win');
// bluff
let b = newShowdown({ context: 'tbc', a: 'a', b: 'b', judges: ['c'], now: 0, kind: 'bluff', rng });
ok(!!b.hider && !!b.cutter && b.hider !== b.cutter, 'roles split');
ok(withPick(b, 'c', 'red') === null, 'judge cannot pick');
let b2 = withPick(withPick(b, b.hider!, 'red')!, b.cutter!, 'red')!;
res = settle(b2, 1, nm)!;
ok(res.winnerId === b.cutter, 'cutter finds it: cutter wins');
b2 = withPick(withPick(b, b.hider!, 'red')!, b.cutter!, 'blue')!;
res = settle(b2, 1, nm)!;
ok(res.winnerId === b.hider, 'cutter misses: hider wins');
ok(settle(withPick(b, b.hider!, 'red')!, 1, nm) === null, 'waits for both picks');
res = settle(withPick(b, b.hider!, 'red')!, (b.pickBy ?? 0) + 1, nm)!;
ok(!!res.resolvedAt && /random/.test(res.reason!), 'time up: missing pick made at random');
// name 3
let n = newShowdown({ context: 'duel', a: 'a', b: 'b', judges: ['c', 'd', 'e'], now: 0, kind: 'name3', rng });
ok(!!n.prompt && /^Name 3/.test(n.prompt), 'has a prompt');
ok(withVote(n, 'a', 'b') === null, 'players cannot vote');
ok(withVote(n, 'c', 'c') === null, 'vote must be for a player');
let n2 = withVote(withVote(n, 'c', 'a')!, 'd', 'a')!;
ok(settle(n2, 1, nm) === null, 'waits for all judges');
n2 = withVote(n2, 'e', 'b')!;
res = settle(n2, 1, nm)!;
ok(res.winnerId === 'a' && /2–1/.test(res.reason!), 'majority wins');
res = settle(n, (n.voteBy ?? 0) + 1, nm)!;
ok(!!res.resolvedAt && /No votes/.test(res.reason!), 'no votes: bomb picks');
ok(settle(res, 99999, nm) === null, 'settled once');

// ── door ──
ok(spotOf({ doorArrived: ['a'], pitStop: ['b'] }, 'a') === 'door', 'at door');
ok(spotOf({ doorArrived: ['a'], pitStop: ['b'] }, 'b') === 'pitstop', 'at pit stop');
ok(spotOf({}, 'c') === 'replay', 'still on replay');

console.log(`bomb-rework: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
