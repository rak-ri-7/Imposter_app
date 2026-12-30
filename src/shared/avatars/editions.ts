// 🦸 Special-edition avatars: whole redraws of the animals in the same pixel
// style (Superhero, Ghost, Zombie, Golden), each with its own tile
// background. Bought in the shop (shared/collectibles). Built from the base
// sprites at load, so they always match them.
//
// Ids are `<animal>.<edition>` (e.g. "fox.hero"), saved with players: never
// rename one.
import type { Pixel, Sprite } from './sprites';

export type EditionKey = 'hero' | 'ghost' | 'zombie' | 'golden';
export type TileKind = 'burst' | 'ghost' | 'grave' | 'gold';
export type EditionSprite = Sprite & { base: string; edition: EditionKey; tile: TileKind; alpha?: number };

export const EDITION_ANIMALS = ['fox', 'cat', 'panda', 'lion', 'bunny', 'penguin'] as const;
export const EDITIONS: { key: EditionKey; label: string }[] = [
    { key: 'hero', label: 'Superhero' },
    { key: 'ghost', label: 'Ghost' },
    { key: 'zombie', label: 'Zombie' },
    { key: 'golden', label: 'Golden' },
];
const HERO_NAMES: Record<string, string> = {
    fox: 'Super Fox', cat: 'Captain Cat', panda: 'Blue Panda', lion: 'Night Lion', bunny: 'Pink Bolt', penguin: 'Gold Flipper',
};
const HERO_MASK: Record<string, string> = {
    fox: '#1C1C2E', cat: '#D92B3A', panda: '#2F7BFF', lion: '#7B2FF7', bunny: '#FF5CA8', penguin: '#F5A623',
};

const N = 14;
const OUTLINE = '#2A1E1C';
type XY = [number, number];
const rect = (x0: number, y0: number, x1: number, y1: number): XY[] => {
    const out: XY[] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
    return out;
};
const copy = (g: Pixel[][]) => g.map((r) => [...r]);
const paint = (g: Pixel[][], cells: XY[], c: Pixel) => cells.forEach(([x, y]) => x >= 0 && y >= 0 && x < N && y < N && (g[y][x] = c));

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
const hex = (v: number[]) => '#' + v.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const lum = (c: string) => {
    const [r, g, b] = rgb(c);
    return 0.3 * r + 0.59 * g + 0.11 * b;
};
const ramp = (stops: string[], t: number) => {
    t = Math.max(0, Math.min(1, t));
    const n = stops.length - 1;
    const i = Math.min(Math.floor(t * n), n - 1);
    const f = t * n - i;
    const a = rgb(stops[i]);
    const b = rgb(stops[i + 1]);
    return hex(a.map((v, k) => v + (b[k] - v) * f));
};
// Recolour every filled cell by its brightness along a colour ramp.
const remap = (grid: Pixel[][], stops: string[]) =>
    grid.map((row) => row.map((c) => (c && c !== OUTLINE ? ramp(stops, lum(c)) : c)));
// Redraw the dark outline around whatever is filled now.
const reoutline = (g0: Pixel[][], color = OUTLINE) => {
    const g = g0.map((row) => row.map((c) => (c === OUTLINE ? null : c)));
    const fill = g.map((row) => row.map((c) => c !== null));
    for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
            if (fill[y][x]) continue;
            const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => fill[y + dy]?.[x + dx]);
            if (near) g[y][x] = color;
        }
    return g;
};

const hero = (b: Sprite): Pixel[][] => {
    const g = copy(b.grid);
    const mask = HERO_MASK[b.id] ?? '#D92B3A';
    paint(g, rect(2, 6, 11, 8), mask);
    paint(g, [[1, 6], [1, 7], [12, 6], [12, 7], [0, 6], [13, 7]], mask);
    paint(g, [[4, 7], [9, 7]], '#FFFFFF');
    paint(g, [[4, 8], [9, 8]], '#1C1C2E');
    return reoutline(g);
};
const ghost = (b: Sprite): Pixel[][] => {
    const g = remap(b.grid, ['#5F6FC4', '#AEBDFF', '#F2F5FF']);
    // a wispy bottom: every other column ends a cell early
    for (let x = 0; x < N; x += 2) {
        let last = -1;
        for (let y = 0; y < N; y++) if (g[y][x] && g[y][x] !== OUTLINE) last = y;
        if (last >= 0) g[last][x] = null;
    }
    const out = reoutline(g, '#2E3780');
    paint(out, [[4, 7], [4, 8], [9, 7], [9, 8]], '#1A1F45');
    paint(out, [[4, 7], [9, 7]], '#7DF9FF');
    return out;
};
const zombie = (b: Sprite): Pixel[][] => {
    const g = remap(b.grid, ['#3E5C2E', '#7FA65A', '#C2D99A']);
    paint(g, [[4, 7], [4, 8]], '#7FA65A');
    paint(g, [[3, 6], [5, 6], [4, 7], [3, 8], [5, 8]], '#3A1E1E'); // an X for one eye
    paint(g, [[9, 7], [9, 8]], '#2A1E1C');
    paint(g, [[9, 7]], '#E8F59A');
    paint(g, [[6, 4], [7, 5], [8, 4]], '#5A2A2A'); // stitches
    paint(g, [[6, 11], [7, 11]], '#5A2A2A');
    paint(g, [[8, 11]], '#F4F1E8');
    return reoutline(g);
};
const golden = (b: Sprite): Pixel[][] => {
    const g = remap(b.grid, ['#8A5A12', '#E0A526', '#FFF0A8']).map((row) => row.map((c) => (c === OUTLINE ? '#5A3A08' : c)));
    paint(g, [[4, 7], [9, 7]], '#FFFFFF');
    return g;
};

const DRAW: Record<EditionKey, { draw: (b: Sprite) => Pixel[][]; bg: string; tile: TileKind; alpha?: number }> = {
    hero: { draw: hero, bg: '#1B4FB8', tile: 'burst' },
    ghost: { draw: ghost, bg: '#2B2350', tile: 'ghost', alpha: 0.94 },
    zombie: { draw: zombie, bg: '#1F3326', tile: 'grave' },
    golden: { draw: golden, bg: '#3D2A06', tile: 'gold' },
};

export const editionName = (base: Sprite, e: EditionKey): string =>
    e === 'hero' ? HERO_NAMES[base.id] ?? `Super ${base.name}` : `${EDITIONS.find((x) => x.key === e)!.label} ${base.name}`;

export const makeEditions = (bases: Sprite[]): EditionSprite[] => {
    const out: EditionSprite[] = [];
    for (const e of EDITIONS) {
        for (const id of EDITION_ANIMALS) {
            const b = bases.find((s) => s.id === id);
            if (!b) continue;
            const d = DRAW[e.key];
            out.push({ id: `${id}.${e.key}`, name: editionName(b, e.key), bg: d.bg, grid: d.draw(b), base: id, edition: e.key, tile: d.tile, alpha: d.alpha });
        }
    }
    return out;
};
