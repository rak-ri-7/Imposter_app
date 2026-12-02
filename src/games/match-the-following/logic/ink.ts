// src/games/match-the-following/logic/ink.ts
// ✍️ Handwritten answers, stored small. A drawing is a list of strokes on a
// 900 × 450 card (2 : 1); each point is two 6-bit-pair characters (x, y), and
// strokes are separated by "|". A full answer is usually 1–3 KB.
export const INK_W = 900;
export const INK_H = 450;
export const INK_MAX = 9000;            // characters: about 2,200 points
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const VALID = /^[A-Za-z0-9\-_|]+$/;

export type Pt = [number, number];
export type Stroke = Pt[];

const enc = (n: number) => {
    const v = Math.max(0, Math.min(4095, Math.round(n)));
    return ABC[v >> 6] + ABC[v & 63];
};
const dec = (s: string, i: number) => (ABC.indexOf(s[i]) << 6) + ABC.indexOf(s[i + 1]);

export const encodeInk = (strokes: Stroke[]): string =>
    strokes.filter((s) => s.length > 0).map((s) => s.map(([x, y]) => enc(x) + enc(y)).join('')).join('|');

export const decodeInk = (ink: string): Stroke[] =>
    ink.split('|').map((s) => {
        const pts: Stroke = [];
        for (let i = 0; i + 3 < s.length; i += 4) pts.push([dec(s, i), dec(s, i + 2)]);
        return pts;
    }).filter((s) => s.length > 0);

/** Is this a usable drawing (right characters, not too big, has ink)? */
export const isInk = (ink: unknown): ink is string =>
    typeof ink === 'string' && ink.length >= 4 && ink.length <= INK_MAX && VALID.test(ink)
    && ink.split('|').every((s) => s.length % 4 === 0);

/** Smooth SVG path for a stroke (a dot for a single tap). */
export const strokePath = (s: Stroke): string => {
    if (s.length === 1) { const [x, y] = s[0]; return `M${x} ${y} l0.1 0`; }
    let d = `M${s[0][0]} ${s[0][1]}`;
    for (let i = 1; i < s.length - 1; i++) {
        const [x, y] = s[i], [nx, ny] = s[i + 1];
        d += ` Q${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
    }
    const [lx, ly] = s[s.length - 1];
    return d + ` L${lx} ${ly}`;
};
