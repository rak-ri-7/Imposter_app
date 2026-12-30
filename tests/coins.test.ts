// 🪙 Couch Coins: earning, buying, equipping, merging. Run: npx tsx tests/coins.test.ts
import * as W from '../src/shared/collectibles/wallet';
import { ITEMS, itemById, BUZZERS, INKS, WATCHES, LOOK_KINDS } from '../src/shared/collectibles/catalog';
import { WATCH_ART } from '../src/shared/collectibles/watchArt';
import { bombXml, cardBackXml, BOMB_SKINS, CARD_BACKS } from '../src/shared/collectibles/artwork';
import type { GameResult } from '../src/shared/types';
import { AVATARS, avatarById, isEdition } from '../src/shared/avatars/sprites';
import { PACKS, stickerById } from '../src/shared/collectibles/stickers';
import { CELEBRATIONS, FRESH_MS, POSES, winMoment } from '../src/shared/collectibles/moments';

let passed = 0, failed = 0;
const check = (c: unknown, name: string) => { if (c) passed++; else { failed++; console.error('FAIL ', name); } };
const day = new Date(2026, 11, 15, 20).getTime();
const res = (key: string, ranks: Record<string, number>, at = day): GameResult =>
    ({ key, game: 'quiz-board', at, rows: Object.entries(ranks).map(([id, rank]) => ({ id, score: 10 - rank, rank })) } as GameResult);

// Earning
let w = W.emptyWallet();
let r = W.applyCoins(w, res('g1', { a: 1, b: 2, c: 3, d: 4 }), 'a')!;
check(r.earned === W.PLAY + W.PLACE[1] + W.DAILY, `winner, first game of the day: ${r.earned}`);
w = r.wallet;
check(W.applyCoins(w, res('g1', { a: 1, b: 2 }), 'a') === null, 'the same game never pays twice');
r = W.applyCoins(w, res('g2', { a: 4, b: 1, c: 2, d: 3 }), 'a')!;
check(r.earned === W.PLAY, 'last place: just for playing, no daily bonus again');
w = r.wallet;
check(W.applyCoins(w, res('g3', { b: 1, c: 2 }), 'a') === null, 'not in the game: nothing');
const tie = W.applyCoins(W.emptyWallet(), res('t', { a: 1, b: 1 }), 'a')!;
check(tie.earned === W.PLAY + W.DAILY, 'a tie for 1st with nobody behind: no place bonus');
const next = W.applyCoins(w, res('g4', { a: 1, b: 2 }, day + 24 * 3600e3), 'a')!;
check(next.earned === W.PLAY + W.PLACE[1] + W.DAILY, 'next day: the daily bonus again');
// Cap
let c = W.emptyWallet(); let total = 0;
for (let i = 0; i < 40; i++) { const x = W.applyCoins(c, res('k' + i, { a: 1, b: 2 }), 'a')!; c = x.wallet; total += x.earned; }
check(total === W.DAILY_CAP && c.coins === W.DAILY_CAP, `daily cap holds (${total})`);
check(c.seen.length <= 40, 'remembers a bounded number of games');

// Buying and equipping
let b = { ...W.emptyWallet(), coins: 500 };
check(!W.buy(b, 'bomb:gift').ok, 'can’t afford: refused');
const bought = W.buy(b, 'bomb:watermelon');
check(bought.ok && bought.wallet.coins === 100 && bought.wallet.equipped.bomb === 'watermelon', 'buy: pays, owns, puts it on');
if (bought.ok) b = bought.wallet;
check(!W.buy(b, 'bomb:watermelon').ok, 'can’t buy twice');
check(!W.buy(b, 'bomb:classic').ok, 'free items are already yours');
check(W.equip(b, 'bomb:classic').ok, 'can switch back to the classic');
check(!W.equip(b, 'cardBack:lotus').ok, 'can’t wear what you don’t own');
check(JSON.stringify(W.looksOf(b)) === JSON.stringify({ bomb: 'watermelon' }), 'looks: only the skin you own and wear');
check(JSON.stringify(W.looksOf({ ...b, equipped: { bomb: 'disco' } })) === '{}', 'looks: an unowned skin is never shown');

// Tag move
const m = W.mergeWallets({ ...W.emptyWallet(), coins: 100, owned: ['bomb:gift'] }, { ...W.emptyWallet(), coins: 50, owned: ['cardBack:jungle'], equipped: { cardBack: 'jungle' } });
check(m.coins === 150 && m.owned.length === 2 && m.equipped.cardBack === 'jungle', 'moving phones keeps coins and items from both');

// Catalog and art
check(new Set(ITEMS.map((i) => i.id)).size === ITEMS.length, 'item ids are unique');
const ART: Record<string, (s: string) => boolean> = {
    avatar: (s) => !!avatarById(s) && isEdition(s),
    bomb: (s) => BOMB_SKINS.includes(s),
    cardBack: (s) => CARD_BACKS.includes(s),
    celebration: (s) => CELEBRATIONS.includes(s as never),
    pose: (s) => POSES.includes(s as never),
    reactions: (s) => s in PACKS,
    buzzer: (s) => BUZZERS.includes(s as never),
    ink: (s) => INKS.includes(s as never),
    watch: (s) => WATCHES.includes(s as never) && (s === 'classic' || s in WATCH_ART),
};
check(ITEMS.every((i) => ART[i.kind]?.(i.skin)), 'every item has artwork');
for (const k of ['buzzer', 'ink', 'watch'] as const) {
    check(ITEMS.filter((i) => i.kind === k && i.price === 0).length === 1, `one free ${k} to start with`);
    check(LOOK_KINDS.includes(k), `${k} is shown to the group`);
}
// The watch faces never show a time: no digits in the art
check(Object.values(WATCH_ART).every((x) => !/>\s*\d/.test(x) && !/<text/.test(x)), 'watch faces show no time');
const bb = W.buy({ ...W.emptyWallet(), coins: 2000 }, 'buzzer:drumroll');
const wb = bb.ok ? W.equip(bb.wallet, 'buzzer:drumroll') : bb;
check(wb.ok && W.looksOf(wb.wallet).buzzer === 'drumroll', 'an equipped buzzer is part of your look');
// Reactions
check(W.stickersOf(W.emptyWallet()).map((s) => s.id).join() === 'lol,gg,wow,oof', 'everyone has the starter stickers');
const rb = W.buy({ ...W.emptyWallet(), coins: 400 }, 'reactions:savage');
check(rb.ok && W.stickersOf(rb.wallet).some((s) => s.id === 'sus') && W.stickersOf(rb.wallet).length === 8, 'a pack adds its four stickers');
check(rb.ok && !rb.wallet.equipped.reactions, 'packs aren\'t "worn"');
check(new Set(Object.values(PACKS).flatMap((p) => p.stickers.map((s) => s.id))).size === 16, 'sticker ids are unique');
check(!!stickerById('letsgo') && !stickerById('nope2'), 'stickers by id');
// Celebrations and poses are looks the group shows
const cb = W.buy({ ...W.emptyWallet(), coins: 2000 }, 'celebration:fireworks');
check(cb.ok && W.looksOf(cb.wallet).celebration === 'fireworks', 'a celebration is shown to the group once bought');
const av = ITEMS.filter((i) => i.kind === 'avatar');
check(av.length === 24, `24 special-edition avatars (${av.length})`);
check(itemById('avatar:fox.hero')?.name === 'Super Fox' && itemById('avatar:fox.golden')?.price === 2000 && itemById('avatar:cat.zombie')?.price === 400, 'edition names and prices');
check(!AVATARS.some((a) => isEdition(a.id)), 'editions are never handed out at random');
const avBuy = W.buy({ ...W.emptyWallet(), coins: 1000 }, 'avatar:panda.ghost');
check(avBuy.ok && W.owns(avBuy.wallet, 'avatar:panda.ghost') && JSON.stringify(W.looksOf(avBuy.wallet)) === '{}', 'buying an avatar: owned, not a bomb/card look');
check(ITEMS.every((i) => i.id === `${i.kind}:${i.skin}`), 'ids are kind:skin');
check(bombXml('nope') === bombXml('classic') && cardBackXml(undefined) === cardBackXml('classic'), 'unknown skins fall back to classic');
check(!!itemById('cardBack:lotus') && itemById('cardBack:lotus')!.price === 2000, 'prices as designed');


// Winner moments
{
    const g = { players: [{ id: 'a', name: 'Rakesh', avatar: 'fox.hero' }, { id: 'b', name: 'Swathi' }], looks: { a: { celebration: 'fireworks', pose: 'crown' } } } as any;
    const r = (rows: [string, number][], at = 1000) => ({ key: 'k', game: 'quiz-board', at, rows: rows.map(([id, rank]) => ({ id, rank, score: 0 })) } as any);
    const m = winMoment(g, r([['a', 1], ['b', 2]]), 2000);
    check(m?.celebration === 'fireworks' && m.pose === 'crown' && m.name === 'Rakesh', 'the winner\'s celebration and pose play');
    check(winMoment(g, r([['a', 1], ['b', 1]]), 2000) === null, 'a shared 1st: no celebration');
    check(winMoment(g, r([['a', 1]]), 2000) === null, 'nobody behind: no celebration');
    check(winMoment(g, r([['b', 1], ['a', 2]]), 2000) === null, 'the winner owns nothing: nothing plays');
    check(winMoment(g, r([['a', 1], ['b', 2]], 1000), 1000 + FRESH_MS + 1) === null, 'an old result doesn\'t replay');
    check(winMoment({ ...g, looks: { a: { pose: 'spin' } } }, r([['a', 1], ['b', 3]]), 2000)?.celebration === undefined, 'a pose alone still plays (no celebration)');
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
