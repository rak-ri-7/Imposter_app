// src/games/cot-live/mapArt.ts
// The house drawn with simple shapes for the movement test, in the same
// layout as the art references. The painted art replaces this later.

import { CX, CY, R_WALK, CH_R, DOOR_DEG } from './sim/world';

const p = (a: number, r: number) => [CX + r * Math.cos((a * Math.PI) / 180), CY + r * Math.sin((a * Math.PI) / 180)];
const f = (n: number) => n.toFixed(1);

export function sector(r1: number, r2: number, a1: number, a2: number): string {
    const [ax, ay] = p(a1, r2), [bx, by] = p(a2, r2), [cx, cy] = p(a2, r1), [dx, dy] = p(a1, r1);
    const large = (a2 - a1 + 360) % 360 > 180 ? 1 : 0;
    return `M${f(ax)} ${f(ay)} A${r2} ${r2} 0 ${large} 1 ${f(bx)} ${f(by)} L${f(cx)} ${f(cy)} A${r1} ${r1} 0 ${large} 0 ${f(dx)} ${f(dy)} Z`;
}
export function arc(r: number, a1: number, a2: number): string {
    const [ax, ay] = p(a1, r), [bx, by] = p(a2, r);
    return `M${f(ax)} ${f(ay)} A${r} ${r} 0 0 1 ${f(bx)} ${f(by)}`;
}

const R2 = 428;
const SECTIONS: [number, number][] = [[14, 40], [44, 70], [112, 138], [142, 168], [192, 218], [222, 248], [292, 318]];
const COLS = ['#7FB8A8', '#E8C26A', '#E58A7A', '#7A98C8', '#B49BD8', '#5FB8B0', '#9AAE6A'];

export const lockerDoors: { d: string; fill: string }[] = [];
SECTIONS.forEach(([a1, a2], i) => {
    const w = (a2 - a1) / 4;
    for (let k = 0; k < 4; k++) lockerDoors.push({ d: sector(R_WALK, R2, a1 + k * w + 0.3, a1 + (k + 1) * w - 0.3), fill: COLS[i] });
});
export const shopStripes = Array.from({ length: 8 }, (_, k) => ({ d: sector(R_WALK, R2, -10 + k * 2.5, -7.5 + k * 2.5), fill: k % 2 ? '#FFF3DE' : '#E5484D' }));
export const booths = [180, 270].map((a, i) => {
    const [x, y] = p(a, 386);
    return { x, y, fill: i === 0 ? '#E5484D' : '#F6E7B8', band: sector(R_WALK, R2, a - 8, a + 8) };
});
export const aquarium = sector(R_WALK, R2, 322, 346);
export const wallRing = sector(R_WALK, R2, 0.01, 359.99);
export const chamberWall = `${arc(CH_R, DOOR_DEG, 180 - DOOR_DEG)} ${arc(CH_R, 180 + DOOR_DEG, 360 - DOOR_DEG)}`;
export const lobby = sector(318, R_WALK, 70, 110);
export const planks = Array.from({ length: 26 }, (_, i) => {
    const y = 72 + i * 32;
    const h = Math.sqrt(Math.max(0, 426 * 426 - (y - CY) ** 2));
    return { x1: CX - h, x2: CX + h, y };
});
export const shopLamp = p(0, 402);
export { CX, CY };
