// 🛋️ Collectibles: what's in the shop, and the currency.
//
// Couch Coins are earned by playing (see wallet.ts). They're a separate pot
// from leaderboard points: buying things never touches anyone's points or
// records. Items are looks only: nothing here helps anyone win.
//
// Item ids are saved on players' profiles: never rename one.

import { EDITION_AVATARS } from '../avatars/sprites';
import type { EditionKey } from '../avatars/editions';

// The currency's name in one place, so it's a one-line change.
export const CURRENCY = { name: 'Couch Coins', one: 'coin', many: 'coins' } as const;

export type ItemKind = 'avatar' | 'bomb' | 'cardBack' | 'celebration' | 'pose' | 'reactions' | 'buzzer' | 'ink' | 'watch';
export type Rarity = 'free' | 'rare' | 'epic' | 'legendary';
export type Item = { id: string; kind: ItemKind; skin: string; name: string; rarity: Rarity; price: number; blurb: string };

export const RARITY: Record<Rarity, { label: string; color: string; deep: string }> = {
    free: { label: 'Free', color: '#9AA3B5', deep: '#232634' },
    rare: { label: 'Rare', color: '#5CB8FF', deep: '#0F2A44' },
    epic: { label: 'Epic', color: '#C08BFF', deep: '#2B1650' },
    legendary: { label: 'Legendary', color: '#FFC94A', deep: '#3D2A06' },
};

export const KIND_INFO: Record<ItemKind, { title: string; game: string }> = {
    avatar: { title: 'Avatars', game: 'Everywhere' },
    bomb: { title: 'Bomb skins', game: 'Pass the Bomb' },
    cardBack: { title: 'Card backs', game: 'Card Stats Callout' },
    celebration: { title: 'Celebrations', game: 'When you win' },
    pose: { title: 'Podium poses', game: 'When you win' },
    reactions: { title: 'Reactions', game: 'During any game' },
    buzzer: { title: 'Buzzers', game: 'Quiz Board' },
    ink: { title: 'Ink styles', game: 'Match the Following' },
    watch: { title: 'Watch faces', game: 'Stop the Timer' },
};

// The skins each of these has (art and sounds live with each game).
export const BUZZERS = ['classic', 'airhorn', 'ding', 'laser', 'retro', 'quack', 'drumroll'] as const;
export const INKS = ['classic', 'gold', 'neon', 'crayon', 'rainbow', 'marker'] as const;
export const WATCHES = ['classic', 'stopwatch', 'pocket', 'sand', 'digital', 'alarm'] as const;

export const ITEMS: Item[] = [
    { id: 'bomb:classic', kind: 'bomb', skin: 'classic', name: 'Classic', rarity: 'free', price: 0, blurb: 'The bomb everyone starts with.' },
    { id: 'bomb:watermelon', kind: 'bomb', skin: 'watermelon', name: 'Watermelon', rarity: 'rare', price: 400, blurb: 'Splatters seeds everywhere when it blows.' },
    { id: 'bomb:gift', kind: 'bomb', skin: 'gift', name: 'Surprise Gift', rarity: 'epic', price: 900, blurb: 'Bursts into ribbons and confetti.' },
    { id: 'bomb:disco', kind: 'bomb', skin: 'disco', name: 'Disco Ball', rarity: 'epic', price: 900, blurb: 'Throws coloured light across the screen.' },
    { id: 'bomb:firecracker', kind: 'bomb', skin: 'firecracker', name: 'Festival Firecracker', rarity: 'legendary', price: 2000, blurb: 'Sparks up while it waits. Gold rain on the boom.' },
    { id: 'cardBack:classic', kind: 'cardBack', skin: 'classic', name: 'Classic Crimson', rarity: 'free', price: 0, blurb: 'The deck everyone starts with.' },
    { id: 'cardBack:midnight', kind: 'cardBack', skin: 'midnight', name: 'Midnight Royal', rarity: 'rare', price: 400, blurb: 'Navy and silver, quietly expensive.' },
    { id: 'cardBack:jungle', kind: 'cardBack', skin: 'jungle', name: 'Jungle Canopy', rarity: 'rare', price: 400, blurb: 'Made for the Animals deck.' },
    { id: 'cardBack:cosmic', kind: 'cardBack', skin: 'cosmic', name: 'Cosmic Nebula', rarity: 'epic', price: 900, blurb: 'Stars, a ringed planet and a pink nebula.' },
    { id: 'cardBack:lotus', kind: 'cardBack', skin: 'lotus', name: 'Golden Lotus', rarity: 'legendary', price: 2000, blurb: 'Gold petals that catch the light on the flip.' },
    // 🎉 Win celebrations: on every phone, only when the owner finishes 1st
    { id: 'celebration:confetti', kind: 'celebration', skin: 'confetti', name: 'Confetti Storm', rarity: 'rare', price: 400, blurb: 'A blizzard of confetti across every phone.' },
    { id: 'celebration:fanfare', kind: 'celebration', skin: 'fanfare', name: 'Golden Fanfare', rarity: 'epic', price: 900, blurb: 'Trumpets up and gold coins raining down.' },
    { id: 'celebration:fireworks', kind: 'celebration', skin: 'fireworks', name: 'Fireworks Night', rarity: 'epic', price: 900, blurb: 'The screen goes dark, then the sky lights up.' },
    { id: 'celebration:disco', kind: 'celebration', skin: 'disco', name: 'Disco Fever', rarity: 'legendary', price: 2000, blurb: 'A disco ball drops, lights sweep, the floor glows.' },
    { id: 'celebration:lanterns', kind: 'celebration', skin: 'lanterns', name: 'Festival Lights', rarity: 'legendary', price: 2000, blurb: 'Glowing lanterns float up past your name.' },
    // 🏆 Podium poses: what your avatar does when you win
    { id: 'pose:jump', kind: 'pose', skin: 'jump', name: 'Victory Jump', rarity: 'rare', price: 400, blurb: 'Bounces up and lands with a thud.' },
    { id: 'pose:flex', kind: 'pose', skin: 'flex', name: 'The Flex', rarity: 'rare', price: 400, blurb: 'Both arms up. Nobody needs to ask who won.' },
    { id: 'pose:crown', kind: 'pose', skin: 'crown', name: 'Crown Drop', rarity: 'epic', price: 900, blurb: 'A crown falls from the sky and lands just right.' },
    { id: 'pose:trophy', kind: 'pose', skin: 'trophy', name: 'Trophy Lift', rarity: 'epic', price: 900, blurb: 'Hoists a gold trophy over their head.' },
    { id: 'pose:spin', kind: 'pose', skin: 'spin', name: 'Spotlight Spin', rarity: 'legendary', price: 2000, blurb: 'A spotlight snaps on and they spin into a bow.' },
    // 💬 Reaction packs (the starter pack is everyone's)
    { id: 'reactions:starter', kind: 'reactions', skin: 'starter', name: 'Starter pack', rarity: 'free', price: 0, blurb: 'LOL, GG, WOW and OOF. Everyone has these.' },
    { id: 'reactions:savage', kind: 'reactions', skin: 'savage', name: 'Savage pack', rarity: 'rare', price: 400, blurb: 'SUS, RIP, NOPE and BURN.' },
    { id: 'reactions:hype', kind: 'reactions', skin: 'hype', name: 'Hype pack', rarity: 'rare', price: 400, blurb: "FIRE, GOAT, CLUTCH and LET'S GO." },
    { id: 'reactions:wholesome', kind: 'reactions', skin: 'wholesome', name: 'Wholesome pack', rarity: 'rare', price: 400, blurb: 'AWW, HUG, LOVE IT and NICE ONE.' },
    // 🔔 Quiz Board buzzers: everyone hears yours when you buzz in
    { id: 'buzzer:classic', kind: 'buzzer', skin: 'classic', name: 'Game Show', rarity: 'free', price: 0, blurb: 'The classic buzzer everyone starts with.' },
    { id: 'buzzer:ding', kind: 'buzzer', skin: 'ding', name: 'Ding Ding', rarity: 'rare', price: 400, blurb: 'Two bright bell strikes.' },
    { id: 'buzzer:retro', kind: 'buzzer', skin: 'retro', name: 'Retro Coin', rarity: 'rare', price: 400, blurb: 'An 8-bit coin pickup.' },
    { id: 'buzzer:laser', kind: 'buzzer', skin: 'laser', name: 'Laser Zap', rarity: 'rare', price: 400, blurb: 'Pew. A falling sci-fi zap.' },
    { id: 'buzzer:quack', kind: 'buzzer', skin: 'quack', name: 'Quack Quack', rarity: 'epic', price: 900, blurb: 'Buzz in like a duck. Twice.' },
    { id: 'buzzer:airhorn', kind: 'buzzer', skin: 'airhorn', name: 'Air Horn', rarity: 'epic', price: 900, blurb: 'Nobody will miss that you got there first.' },
    { id: 'buzzer:drumroll', kind: 'buzzer', skin: 'drumroll', name: 'Drum Roll', rarity: 'legendary', price: 2000, blurb: 'A snare roll and a cymbal crash.' },
    // ✍️ Match the Following inks: your pad, and your answer at the reveal
    { id: 'ink:classic', kind: 'ink', skin: 'classic', name: 'Blue Pen', rarity: 'free', price: 0, blurb: 'The exam pen everyone starts with.' },
    { id: 'ink:crayon', kind: 'ink', skin: 'crayon', name: 'Crayon', rarity: 'rare', price: 400, blurb: 'Thick, waxy, a little rough at the edges.' },
    { id: 'ink:marker', kind: 'ink', skin: 'marker', name: 'Fat Marker', rarity: 'rare', price: 400, blurb: 'Bold black strokes.' },
    { id: 'ink:gold', kind: 'ink', skin: 'gold', name: 'Gold Ink', rarity: 'epic', price: 900, blurb: 'Gold with a dark edge, like a signature.' },
    { id: 'ink:neon', kind: 'ink', skin: 'neon', name: 'Neon Glow', rarity: 'epic', price: 900, blurb: 'Glowing cyan, like a sign at night.' },
    { id: 'ink:rainbow', kind: 'ink', skin: 'rainbow', name: 'Rainbow', rarity: 'legendary', price: 2000, blurb: 'Every colour, left to right.' },
    // ⏱️ Stop the Timer watch faces: your STOP button, and beside your name in the results
    { id: 'watch:classic', kind: 'watch', skin: 'classic', name: 'Red Button', rarity: 'free', price: 0, blurb: 'The big red button everyone starts with.' },
    { id: 'watch:stopwatch', kind: 'watch', skin: 'stopwatch', name: 'Silver Stopwatch', rarity: 'rare', price: 400, blurb: 'A coach’s stopwatch, crown and all.' },
    { id: 'watch:digital', kind: 'watch', skin: 'digital', name: 'Digital', rarity: 'rare', price: 400, blurb: 'A green LCD that shows nothing (no cheating).' },
    { id: 'watch:sand', kind: 'watch', skin: 'sand', name: 'Sand Timer', rarity: 'epic', price: 900, blurb: 'An hourglass in a wooden frame.' },
    { id: 'watch:alarm', kind: 'watch', skin: 'alarm', name: 'Alarm Clock', rarity: 'epic', price: 900, blurb: 'Twin bells on top, ready to ring.' },
    { id: 'watch:pocket', kind: 'watch', skin: 'pocket', name: 'Gold Pocket Watch', rarity: 'legendary', price: 2000, blurb: 'Engraved gold on a chain.' },
];

// 🦸 Special-edition avatars, one item per animal and edition.
const EDITION_PRICE: Record<EditionKey, { rarity: Rarity; price: number; blurb: string }> = {
    hero: { rarity: 'epic', price: 900, blurb: 'Mask on, comic burst behind.' },
    ghost: { rarity: 'epic', price: 900, blurb: 'See-through, with glowing eyes.' },
    zombie: { rarity: 'rare', price: 400, blurb: 'One X eye, stitches, a moon over the graves.' },
    golden: { rarity: 'legendary', price: 2000, blurb: 'Solid gold, with sparkles.' },
};
for (const a of EDITION_AVATARS) {
    const p = EDITION_PRICE[a.edition];
    ITEMS.push({ id: `avatar:${a.id}`, kind: 'avatar', skin: a.id, name: a.name, rarity: p.rarity, price: p.price, blurb: p.blurb });
}

export const itemById = (id: string | undefined | null): Item | undefined => ITEMS.find((i) => i.id === id);
export const itemsOf = (kind: ItemKind) => ITEMS.filter((i) => i.kind === kind);
export const isFree = (id: string) => itemById(id)?.price === 0;

// What a player has on, as the group sees it: skin names per kind. (Avatars
// aren't here: a player's avatar is already on their player entry.)
export type Looks = Partial<Record<LookKind, string>>;
export const LOOK_KINDS = ['bomb', 'cardBack', 'celebration', 'pose', 'buzzer', 'ink', 'watch'] as const;
export type LookKind = (typeof LOOK_KINDS)[number];
