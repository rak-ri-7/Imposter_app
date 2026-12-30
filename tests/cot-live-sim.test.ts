// tests/cot-live-sim.test.ts — movement rules for the live Court of Thieves
import {
    CX, CY, R_WALK, CH_R, CH_HALF, PAWN_R, DT, SPEED, TORCH_RANGE, IDLE,
    collide, movePawn, newPawn, stepWorld, visibility, inChamber, botThink,
    type Pawn, type BotBrain,
} from '../src/games/cot-live/sim/world';

let pass = 0, fail = 0;
const ok = (cond: boolean, msg: string) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const dist = (x: number, y: number) => Math.hypot(x - CX, y - CY);
const inp = (dx: number, dy: number, seq = 1, torch = false) => ({ seq, dx, dy, torch, aim: null });

// 1. outer wall holds
{
    const p = { x: CX, y: CY + 300, face: 0 };
    for (let i = 0; i < 200; i++) movePawn(p, inp(0, 1));
    ok(Math.abs(dist(p.x, p.y) - (R_WALK - PAWN_R)) < 0.5, 'stops at the outer wall');
}
// 2. chamber wall blocks from outside (straight at it, not at a door)
{
    const p = { x: CX, y: CY - 250, face: 0 };
    for (let i = 0; i < 200; i++) movePawn(p, inp(0, 1));
    ok(dist(p.x, p.y) >= CH_R + CH_HALF + PAWN_R - 0.5, 'chamber wall blocks from above');
    ok(!inChamber(p.x, p.y), 'did not get inside');
}
// 3. the doorways let you in and out (east door at 0°, west at 180°)
{
    const p = { x: CX + 250, y: CY, face: 0 };
    for (let i = 0; i < 39; i++) movePawn(p, inp(-1, 0));
    ok(inChamber(p.x, p.y), 'walks in through the east door');
    for (let i = 0; i < 80; i++) movePawn(p, inp(-1, 0));
    ok(!inChamber(p.x, p.y) && p.x < CX - CH_R, 'walks out through the west door');
}
// 4. never tunnels through the wall at full speed, from any angle
{
    let tunnels = 0;
    for (let a = 0; a < 360; a += 7) {
        if (Math.abs(a) < 15 || Math.abs(a - 180) < 15 || a > 345) continue;
        const r = (a * Math.PI) / 180;
        const p = { x: CX + 200 * Math.cos(r), y: CY + 200 * Math.sin(r), face: 0 };
        for (let i = 0; i < 80; i++) movePawn(p, inp(-Math.cos(r), -Math.sin(r)));
        if (inChamber(p.x, p.y)) tunnels++;
    }
    ok(tunnels === 0, `no tunnelling into the chamber (${tunnels})`);
}
// 5. sliding along the outer wall keeps moving (no sticking)
{
    const p = { x: CX + (R_WALK - PAWN_R), y: CY, face: 0 };
    const start = Math.atan2(p.y - CY, p.x - CX);
    for (let i = 0; i < 40; i++) movePawn(p, inp(0.7, 0.7));
    const moved = Math.abs(Math.atan2(p.y - CY, p.x - CX) - start);
    ok(moved > 0.2, 'slides along the curved wall');
}
// 6. random walk stress: 20,000 random moves, never outside the walk area or inside a wall
{
    let bad = 0;
    const p = { x: CX + 300, y: CY, face: 0 };
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 20000; i++) {
        movePawn(p, inp(rnd() * 2 - 1, rnd() * 2 - 1));
        const r = dist(p.x, p.y);
        if (r > R_WALK - PAWN_R + 0.5) bad++;
        const deg = ((Math.atan2(p.y - CY, p.x - CX) * 180) / Math.PI + 360) % 360;
        const door = Math.min(Math.abs(deg), Math.abs(deg - 360), Math.abs(deg - 180)) < 11;
        if (!door && r > CH_R - CH_HALF - PAWN_R + 0.5 && r < CH_R + CH_HALF + PAWN_R - 0.5) bad++;
    }
    ok(bad === 0, `random walk never ends up inside a wall (${bad})`);
}
// 7. a phone that goes quiet stops its pawn
{
    const p = newPawn('a', 'plain');
    p.queue.push(inp(0, -1, 1));
    stepWorld([p], 1000);
    const y1 = p.y;
    stepWorld([p], 1100);
    ok(p.y < y1, 'keeps moving with the last input for a moment');
    const y2 = p.y;
    stepWorld([p], 1600);
    ok(Math.abs(p.y - y2) < 0.001, 'stops after the phone goes quiet');
    ok(p.ack === 1, 'acks the input it applied');
}
// 8. torch and battery
{
    const w = newPawn('w', 'watchman');
    w.x = CX + 300; w.y = CY; w.face = Math.PI;
    for (let i = 0; i < 20; i++) { w.queue.push({ seq: i + 1, dx: 0, dy: 0, torch: true, aim: Math.PI }); stepWorld([w], i * 50); }
    ok(w.torch && w.battery < 1 && w.battery > 0.9, 'torch drains the battery while on');
    const t = newPawn('t', 'plain');
    t.x = w.x - TORCH_RANGE + 10; t.y = w.y;
    ok(visibility(w, t) === 1, 'someone in the beam is seen by name');
    t.y = w.y + 80;
    ok(visibility(w, t) === null, 'someone beside the beam is not seen');
    const plain = newPawn('p', 'plain');
    plain.queue.push({ seq: 1, dx: 0, dy: 0, torch: true, aim: 0 });
    stepWorld([plain], 0);
    ok(!plain.torch, 'only the Watchman has a torch');
}
// 9. darkness rules
{
    const a = newPawn('a', 'plain'), b = newPawn('b', 'plain'), th = newPawn('t', 'thief');
    a.x = CX + 300; a.y = CY; b.x = CX + 300; b.y = CY + 30;
    ok(visibility(a, b) === 0, 'right next to someone: a shape, no name');
    b.y = CY + 80;
    ok(visibility(a, b) === null, 'two tiles away in the dark: nothing');
    th.x = a.x; th.y = a.y;
    ok(visibility(th, b) === 0, 'the Thief sees a shape two tiles away');
    // chamber
    const j = newPawn('j', 'plain'); j.x = CX; j.y = CY;
    const v = newPawn('v', 'plain'); v.x = CX + 20; v.y = CY;
    ok(visibility(j, v) === 2, 'inside the chamber, everyone is grey');
    a.x = CX + 200; a.y = CY;
    ok(visibility(a, j) === 2, 'from the hall, chamber occupants show as grey shapes');
    // wall blocks the beam across the chamber
    const w = newPawn('w', 'watchman'); w.x = CX + 200; w.y = CY; w.face = Math.PI; w.torch = true;
    const far = newPawn('f', 'plain'); far.x = CX - 200; far.y = CY;
    ok(visibility(w, far) === null, 'the chamber wall blocks sight across the hall');
}
// 10. bots wander for a long time without getting stuck
{
    const bots: Pawn[] = []; const brains: BotBrain[] = [];
    for (let i = 0; i < 7; i++) { bots.push(newPawn('b' + i, i === 0 ? 'watchman' : 'plain', true)); brains.push({ tx: bots[i].x, ty: bots[i].y, wait: 0, torchFor: 0 }); }
    const lastMoveAt = bots.map(() => 0); const pos = bots.map((b) => [b.x, b.y]);
    let stuck = 0;
    for (let tick = 0; tick < 20 * 600; tick++) {   // ten minutes
        const now = tick * 50;
        bots.forEach((b, i) => botThink(b, brains[i], now));
        stepWorld(bots, now);
        bots.forEach((b, i) => {
            if (Math.hypot(b.x - pos[i][0], b.y - pos[i][1]) > 1) { lastMoveAt[i] = now; pos[i] = [b.x, b.y]; }
            if (now - lastMoveAt[i] > 8000) { stuck++; lastMoveAt[i] = now; }
        });
    }
    ok(stuck === 0, `bots never stand stuck for 8 s in ten minutes (${stuck})`);
}
// 11. speed sanity
{
    const p = { x: CX + 200, y: CY - 200, face: 0 };
    movePawn(p, inp(1, 0));
    ok(Math.abs(p.x - (CX + 200 + SPEED * DT)) < 0.01, 'one tick moves speed × dt');
}

console.log(`cot-live sim: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
