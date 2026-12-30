// src/games/cot-live/sim/world.ts
// Court of Thieves (live): the movement rules. Plain TypeScript with no app
// or server imports, so the game server and the phone run exactly the same
// code: the server to decide what really happened, the phone to move your
// own pawn the instant you push the stick.
//
// Units are the layout's pixels: the house is 960 across, one tile is 32.

export const TILE = 32;
export const CX = 480;
export const CY = 480;
export const R_WALK = 392;          // inner face of the locker wall
export const CH_R = 128;            // chamber wall centre line
export const CH_HALF = 9;           // half the chamber wall's thickness
export const DOOR_DEG = 11;         // half-width of each chamber doorway, in degrees
export const PAWN_R = 12;
export const SPEED = 128;           // 4 tiles a second
export const TICK_HZ = 20;
export const DT = 1 / TICK_HZ;
export const TORCH_RANGE = 3 * TILE;
export const TORCH_HALF_DEG = 25;
export const NEAR_R = 44;           // anyone this close shows as a shape
export const NIGHT_R = 3 * TILE;    // the Thief sees shapes this far
export const BATTERY_FULL_S = 40;   // seconds of torch from a full battery
export const INPUT_TIMEOUT_MS = 400;

export type Role = 'plain' | 'watchman' | 'thief' | 'locksmith' | 'detective' | 'trader' | 'judge';
export const CHAMBER_CAP = 3;          // visitors allowed in the Judge's chamber at once
export const CANDLE_R = 56;            // a candle lights this far around it
export const CANDLE_SEEN = 320;        // and can be seen from this far
export type Input = { seq: number; dx: number; dy: number; torch: boolean; aim: number | null };
export type Pawn = {
    id: string;
    x: number;
    y: number;
    face: number;          // radians, 0 = east
    role: Role;
    battery: number;       // 0..1
    torch: boolean;
    bot: boolean;
    queue: Input[];        // inputs waiting to be applied, one per tick
    last: Input;           // the input applied on the last tick
    lastInputAt: number;   // ms, server clock
    ack: number;           // seq of the last input applied
    speed: number;         // tiles a second × 32; slower when carrying a lot
    frozen: boolean;       // busy at a locker or the shop: can't walk
    confined: boolean;     // the Judge: can't leave the chamber
};

const rad = (d: number) => (d * Math.PI) / 180;
const DOORS = [0, 180];
const JAMBS = [DOOR_DEG, 180 - DOOR_DEG, 180 + DOOR_DEG, 360 - DOOR_DEG];

const angDeg = (x: number, y: number) => {
    const a = (Math.atan2(y - CY, x - CX) * 180) / Math.PI;
    return a < 0 ? a + 360 : a;
};
const angDiff = (a: number, b: number) => {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
};
const inDoorway = (deg: number) => DOORS.some((d) => angDiff(deg, d) < DOOR_DEG);

export const inChamber = (x: number, y: number) => Math.hypot(x - CX, y - CY) < CH_R - CH_HALF;

// Push a pawn back out of every wall it overlaps. `prevR` is the distance
// from the centre before the move, so a pawn never tunnels through the
// chamber wall: it stays on the side it came from.
export function collide(x: number, y: number, prevR: number, confined = false): [number, number] {
    let dx = x - CX;
    let dy = y - CY;
    let r = Math.hypot(dx, dy) || 0.0001;
    // the Judge stays inside his chamber, doorways or not
    const cMax = CH_R - CH_HALF - PAWN_R;
    if (confined) {
        if (r > cMax) { dx *= cMax / r; dy *= cMax / r; }
        return [CX + dx, CY + dy];
    }
    // outer wall
    const maxR = R_WALK - PAWN_R;
    if (r > maxR) {
        dx *= maxR / r;
        dy *= maxR / r;
        r = maxR;
    }
    // chamber wall, except in the doorways
    const deg = angDeg(CX + dx, CY + dy);
    const inner = CH_R - CH_HALF - PAWN_R;
    const outer = CH_R + CH_HALF + PAWN_R;
    if (r > inner && r < outer && !inDoorway(deg)) {
        const target = prevR < CH_R ? inner : outer;
        dx *= target / r;
        dy *= target / r;
        r = target;
    }
    // door jambs: the rounded ends of the chamber wall
    for (const j of JAMBS) {
        const jx = CX + CH_R * Math.cos(rad(j));
        const jy = CY + CH_R * Math.sin(rad(j));
        const ex = CX + dx - jx;
        const ey = CY + dy - jy;
        const d = Math.hypot(ex, ey);
        const min = CH_HALF + PAWN_R;
        if (d < min && d > 0.0001) {
            dx += (ex / d) * (min - d);
            dy += (ey / d) * (min - d);
        }
    }
    return [CX + dx, CY + dy];
}

// One tick of movement for one pawn. Used by the server for everyone, and by
// the phone to predict its own pawn.
export function movePawn(p: { x: number; y: number; face: number }, input: Input, speed = SPEED, confined = false): void {
    let { dx, dy } = input;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    if (len > 0.05) p.face = Math.atan2(dy, dx);
    if (input.aim !== null && Number.isFinite(input.aim)) p.face = input.aim;
    const prevR = Math.hypot(p.x - CX, p.y - CY);
    const [nx, ny] = collide(p.x + dx * speed * DT, p.y + dy * speed * DT, prevR, confined);
    p.x = nx;
    p.y = ny;
}

export const IDLE: Input = { seq: 0, dx: 0, dy: 0, torch: false, aim: null };

export function newPawn(id: string, role: Role, bot = false, rng = Math.random): Pawn {
    // everyone starts in the lobby patch at the bottom of the hall
    const a = rad(80 + rng() * 20);
    const r = 330 + rng() * 40;
    return {
        id, role, bot,
        x: CX + r * Math.cos(a), y: CY + r * Math.sin(a), face: -Math.PI / 2,
        battery: 1, torch: false, queue: [], last: IDLE, lastInputAt: 0, ack: 0, speed: SPEED, frozen: false, confined: false,
    };
}

// Apply one tick to every pawn. `now` is the server clock in ms.
// The chamber takes at most CHAMBER_CAP visitors (the Judge doesn't count):
// a fourth person walking in is held at the door.
export function stepWorld(pawns: Pawn[], now: number, cap = CHAMBER_CAP): void {
    const insideCount = (except: Pawn) => pawns.filter((q) => q !== except && !q.confined && inChamber(q.x, q.y)).length;
    const step = (p: Pawn, input: Input) => {
        const wasIn = inChamber(p.x, p.y);
        const bx = p.x, by = p.y;
        movePawn(p, input, p.frozen ? 0 : p.speed, p.confined);
        if (!p.confined && !wasIn && inChamber(p.x, p.y) && insideCount(p) >= cap) { p.x = bx; p.y = by; }
    };
    for (const p of pawns) {
        // a phone whose clock runs a little fast builds up a backlog: catch up
        // by applying two inputs this tick instead of letting the delay grow
        if (p.queue.length > 2) step(p, p.queue.shift()!);
        let input = p.queue.shift();
        if (input) {
            p.last = input;
            p.ack = input.seq;
            p.lastInputAt = now;
        } else if (now - p.lastInputAt > INPUT_TIMEOUT_MS && !p.bot) {
            // the phone went quiet: stand still instead of sliding into a wall
            input = { ...p.last, dx: 0, dy: 0 };
            p.last = input;
        } else {
            input = p.last;
        }
        step(p, input);
        const wantsTorch = p.role === 'watchman' && input.torch && p.battery > 0;
        p.torch = wantsTorch;
        if (wantsTorch) p.battery = Math.max(0, p.battery - DT / BATTERY_FULL_S);
    }
}

// ---- what one player can see -------------------------------------------

export type Seen = 0 | 1 | 2;       // 0 shape, 1 named, 2 grey (inside the chamber)

// Does the chamber wall block the straight line between two points outside it?
function chamberBlocks(ax: number, ay: number, bx: number, by: number): boolean {
    const vx = bx - ax, vy = by - ay;
    const L2 = vx * vx + vy * vy || 1;
    let t = ((CX - ax) * vx + (CY - ay) * vy) / L2;
    t = Math.max(0, Math.min(1, t));
    const px = ax + vx * t - CX, py = ay + vy * t - CY;
    return Math.hypot(px, py) < CH_R + CH_HALF;
}

export { chamberBlocks };

export function inTorch(viewer: { x: number; y: number; face: number }, x: number, y: number): boolean {
    const d = Math.hypot(x - viewer.x, y - viewer.y);
    if (d > TORCH_RANGE + PAWN_R) return false;
    const a = Math.atan2(y - viewer.y, x - viewer.x);
    let diff = Math.abs(a - viewer.face) % (2 * Math.PI);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    return diff < rad(TORCH_HALF_DEG) + Math.atan2(PAWN_R, Math.max(d, 1));
}

export type SeeCtx = { candles?: { x: number; y: number }[]; chamberDark?: boolean };

export function visibility(viewer: Pawn, other: Pawn, lightsOn = false, ctx: SeeCtx = {}): Seen | null {
    const d = Math.hypot(other.x - viewer.x, other.y - viewer.y);
    const vIn = inChamber(viewer.x, viewer.y);
    const oIn = inChamber(other.x, other.y);
    const chamberLit = !ctx.chamberDark;
    // the Judge only ever sees his own chamber, lights on or not
    if (viewer.role === 'judge') {
        if (!oIn) return null;
        return chamberLit ? 2 : d < NEAR_R ? 0 : null;
    }
    if (vIn && oIn) return chamberLit || lightsOn ? 2 : d < NEAR_R ? 0 : null;   // lit room, everyone alike
    if (lightsOn) return oIn ? 2 : 1;               // power's back: everyone in the hall by name
    if (oIn) return chamberLit && d < 260 ? 2 : null;   // seen through the frosted glass
    if (vIn) return d < NEAR_R ? 0 : null;
    if (chamberBlocks(viewer.x, viewer.y, other.x, other.y)) return null;
    if (viewer.torch && inTorch(viewer, other.x, other.y)) return 1;
    if (ctx.candles && d < CANDLE_SEEN && ctx.candles.some((c) => Math.hypot(other.x - c.x, other.y - c.y) < CANDLE_R + PAWN_R)) return 1;
    if (d < NEAR_R) return 0;
    if (viewer.role === 'thief' && d < NIGHT_R) return 0;
    return null;
}

// ---- bots ---------------------------------------------------------------

export type BotBrain = { tx: number; ty: number; wait: number; torchFor: number };

export function botThink(p: Pawn, brain: BotBrain, now: number, rng = Math.random): void {
    const d = Math.hypot(brain.tx - p.x, brain.ty - p.y);
    if (brain.wait > 0) {
        brain.wait -= DT;
        p.last = { ...p.last, dx: 0, dy: 0 };
        return;
    }
    if (d < 16) {
        // pick somewhere new in the hall, sometimes pause first
        const a = rng() * Math.PI * 2;
        const r = 160 + rng() * (R_WALK - 190);
        brain.tx = CX + r * Math.cos(a);
        brain.ty = CY + r * Math.sin(a);
        brain.wait = rng() < 0.3 ? 0.5 + rng() * 1.5 : 0;
    }
    if (brain.torchFor > 0) brain.torchFor -= DT;
    else if (p.role === 'watchman' && rng() < 0.01) brain.torchFor = 1 + rng() * 2;
    // steer around the chamber: aim at a point on the far side of it if it's in the way
    let tx = brain.tx, ty = brain.ty;
    if (chamberBlocks(p.x, p.y, tx, ty)) {
        const side = Math.sign((p.x - CX) * (ty - CY) - (p.y - CY) * (tx - CX)) || 1;
        const a = Math.atan2(p.y - CY, p.x - CX) + side * 0.6;
        tx = CX + 190 * Math.cos(a);
        ty = CY + 190 * Math.sin(a);
    }
    const len = Math.hypot(tx - p.x, ty - p.y) || 1;
    p.last = { seq: 0, dx: (tx - p.x) / len, dy: (ty - p.y) / len, torch: brain.torchFor > 0, aim: null };
    p.lastInputAt = now;
}
