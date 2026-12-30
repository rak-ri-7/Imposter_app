// 💬 Reaction stickers: what's in each pack. Everyone has the starter pack;
// the others are bought in the shop (one item per pack).
// Sticker ids are sent between phones: never rename one.

export type StickerIcon = 'eyes' | 'tomb' | 'flame' | 'star' | 'heart';
export type Sticker = { id: string; text: string; color: string; icon?: StickerIcon };
export type PackId = 'starter' | 'savage' | 'hype' | 'wholesome';

export const PACKS: Record<PackId, { name: string; blurb: string; stickers: Sticker[] }> = {
    starter: {
        name: 'Starter pack',
        blurb: 'Everyone has these four.',
        stickers: [
            { id: 'lol', text: 'LOL', color: '#FFE45C' },
            { id: 'gg', text: 'GG', color: '#7EE2A8' },
            { id: 'wow', text: 'WOW', color: '#5CE1FF' },
            { id: 'oof', text: 'OOF', color: '#FF8A3D' },
        ],
    },
    savage: {
        name: 'Savage pack',
        blurb: 'For the friend who needs to hear it.',
        stickers: [
            { id: 'sus', text: 'SUS', color: '#FF5C7A', icon: 'eyes' },
            { id: 'rip', text: 'RIP', color: '#C9D2E3', icon: 'tomb' },
            { id: 'nope', text: 'NOPE', color: '#B98AFF' },
            { id: 'burn', text: 'BURN', color: '#FF8A3D', icon: 'flame' },
        ],
    },
    hype: {
        name: 'Hype pack',
        blurb: 'When someone pulls off the impossible.',
        stickers: [
            { id: 'fire', text: 'FIRE', color: '#FF5C3A', icon: 'flame' },
            { id: 'goat', text: 'GOAT', color: '#FFE45C', icon: 'star' },
            { id: 'clutch', text: 'CLUTCH', color: '#5CE1FF' },
            { id: 'letsgo', text: "LET'S GO", color: '#7EE2A8' },
        ],
    },
    wholesome: {
        name: 'Wholesome pack',
        blurb: 'Good vibes only.',
        stickers: [
            { id: 'aww', text: 'AWW', color: '#FFB3D1', icon: 'heart' },
            { id: 'hug', text: 'HUG', color: '#FFE08A' },
            { id: 'loveit', text: 'LOVE IT', color: '#FF8FB7', icon: 'heart' },
            { id: 'niceone', text: 'NICE ONE', color: '#B5F0C9' },
        ],
    },
};

export const stickerById = (id: string): Sticker | undefined =>
    Object.values(PACKS).flatMap((p) => p.stickers).find((s) => s.id === id);
export const packOfSticker = (id: string): PackId | undefined =>
    (Object.keys(PACKS) as PackId[]).find((k) => PACKS[k].stickers.some((s) => s.id === id));
