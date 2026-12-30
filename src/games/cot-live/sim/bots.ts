// src/games/cot-live/sim/bots.ts
// Bots that actually play the heist, so one person with bots can try a full
// session: the Thief robs and hides the money, the Locksmith locks lockers,
// the Detective powders people and lockers, the Judge paces his chamber,
// owners shuffle their bags, buy things and phone each other, the Watchman
// flashes the torch and changes batteries.

import { CX, CY, NEAR_R, R_WALK, inChamber, type Pawn } from './world';
import { act, atShop, atInverter, dropsFor, INVERTER, lockerAt, spotFor, phoneAt, LOCKER_ARCS, SHOP_ARC, BOOTHS, CHAMBER, boothsOpen, type Act, type Game, type ItemKind } from './game';

type Plan = 'wander' | 'rob' | 'home' | 'lock' | 'shuffle' | 'dust' | 'shop' | 'call' | 'sabotage';
export type HeistBrain = { tx: number; ty: number; wait: number; torchFor: number; plan: Plan; target: number; courtDone?: string };

export const newHeistBrain = (p: Pawn): HeistBrain => ({ tx: p.x, ty: p.y, wait: 0, torchFor: 0, plan: 'wander', target: -1 });

const LINES = ['I saw you near the shop.', 'Meet me by the aquarium.', 'I know who the Thief is.', 'Leave my locker alone.', 'Want to make a deal?'];

const towards = (p: Pawn, tx: number, ty: number, torch: boolean, now: number) => {
    let x = tx, y = ty;
    // go round the chamber rather than into it
    if (!p.confined) {
        const vx = tx - p.x, vy = ty - p.y, L2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((CX - p.x) * vx + (CY - p.y) * vy) / L2));
        if (Math.hypot(p.x + vx * t - CX, p.y + vy * t - CY) < 160) {
            const side = Math.sign((p.x - CX) * (ty - CY) - (p.y - CY) * (tx - CX)) || 1;
            const a = Math.atan2(p.y - CY, p.x - CX) + side * 0.7;
            x = CX + 230 * Math.cos(a); y = CY + 230 * Math.sin(a);
        }
    }
    const len = Math.hypot(x - p.x, y - p.y) || 1;
    p.last = { seq: 0, dx: (x - p.x) / len, dy: (y - p.y) / len, torch, aim: null };
    p.lastInputAt = now;
};
const stand = (p: Pawn, now: number, torch = false) => { p.last = { seq: 0, dx: 0, dy: 0, torch, aim: null }; p.lastInputAt = now; };
const pickOne = <T,>(a: T[], rng: () => number) => a[Math.floor(rng() * a.length)];

export function heistBot(g: Game, id: string, p: Pawn, b: HeistBrain, now: number, rng = Math.random, pawns?: Map<string, Pawn>): Game {
    const role = g.roles[id];
    const torch = role === 'watchman' && b.torchFor > 0 && p.battery > 0;
    if (b.torchFor > 0) b.torchFor -= 0.05;
    else if (role === 'watchman' && g.phase === 'blackout' && rng() < 0.015) b.torchFor = 1 + rng() * 2;
    if (g.busy[id]) { stand(p, now, torch); return g; }
    if (g.phase === 'court') { if (role === 'judge') wander(p, b, now, rng, false, 85); else stand(p, now); return courtBot(g, id, b, now, rng); }
    if (g.phase !== 'blackout' && g.phase !== 'lit') { if (role === 'judge') wander(p, b, now, rng, false, 85); else wander(p, b, now, rng, false); return g; }
    const tryAct = (a: Act) => { const r = act(g, id, p, a, now, pawns); return r.ok ? r.g : g; };

    // the Judge paces his chamber, adds a bag now and then, summons someone
    if (role === 'judge') {
        if ((g.items[id]?.summons ?? 0) > 0 && rng() < 0.003) {
            const others = Object.keys(g.roles).filter((x) => x !== id);
            if (others.length) return tryAct({ k: 'use', item: 'summons', target: pickOne(others, rng) });
        }
        if (g.lockers[CHAMBER].bags.length < 2 && rng() < 0.01) return tryAct({ k: 'bag' });
        if (g.lockers[CHAMBER].bags.length > 1 && rng() < 0.004) return tryAct({ k: 'move', from: 0, to: 1, amount: 1000 });
        wander(p, b, now, rng, false, 85);
        return g;
    }
    // a summoned bot heads for the chamber (most of the time)
    if (g.summons.some((x) => x.to === id && !x.came && !x.ignored) && b.plan === 'wander' && rng() < 0.02) { b.plan = 'shuffle'; b.target = CHAMBER; }
    // the Watchman whistles now and then
    if (role === 'watchman' && (g.items[id]?.whistle ?? 0) > 0 && g.phase === 'blackout' && rng() < 0.002) return tryAct({ k: 'use', item: 'whistle' });
    // the Watchman changes a flat battery
    if (role === 'watchman' && p.battery < 0.1 && (g.items[id]?.battery ?? 0) > 0) return tryAct({ k: 'use', item: 'battery' });
    // the Detective powders whoever wanders close
    if (role === 'detective' && (g.dustLeft[id] ?? 0) > 0 && pawns && rng() < 0.04) {
        for (const [oid, q] of pawns) if (oid !== id && !g.dusted[oid] && Math.hypot(q.x - p.x, q.y - p.y) < NEAR_R) return tryAct({ k: 'dust', at: 'person' });
    }

    // the Thief's tricks: a rattle to pull guards away, now and then the inverter
    if (role === 'thief' && g.phase === 'blackout') {
        if ((g.rattles[id] ?? 0) > 0 && rng() < 0.004) {
            const opts = LOCKER_ARCS.map((_, i) => i).filter((i) => g.lockers[i].owner && i !== g.lockerOf[id]);
            if (opts.length) return tryAct({ k: 'rattle', locker: pickOne(opts, rng) });
        }
        if (atInverter(p) && !g.sabotaged) return tryAct({ k: 'sabotage' });
        if (b.plan === 'wander' && !g.sabotaged && rng() < 0.002) { b.plan = 'sabotage'; b.target = -1; }
        if (b.plan === 'sabotage') {
            if (g.sabotaged) b.plan = 'wander';
            else { if (!inChamber(p.x, p.y) && rng() < 0.003) b.plan = 'wander'; const len = Math.hypot(INVERTER.x - p.x, INVERTER.y - p.y) || 1; p.last = { seq: 0, dx: (INVERTER.x - p.x) / len, dy: (INVERTER.y - p.y) / len, torch: false, aim: null }; p.lastInputAt = now; return g; }
        }
    }
    if (b.plan === 'sabotage') b.plan = 'wander';   // the lights came on first
    // an envelope in sight: go and get it
    if (b.plan === 'wander') {
        const seen = dropsFor(g, id, p);
        if (seen.length) { const [dx, dy] = seen[0]; towards(p, dx, dy, torch, now); return g; }
    }
    const mine = g.lockerOf[id];
    const carrying = (g.carry[id]?.real ?? 0) + (g.carry[id]?.fake ?? 0) > 0;
    const all = (pred: (i: number) => boolean) => [...LOCKER_ARCS.map((_, i) => i), CHAMBER].filter((i) => g.lockers[i].owner && pred(i));
    // choose a plan
    if (b.plan === 'wander' && rng() < 0.02) {
        const r = rng();
        if (role === 'thief' && g.phase === 'blackout') {
            const options = all((i) => i !== mine && !(g.spent[id] ?? []).includes(i) && (i !== CHAMBER || rng() < 0.2));
            if (options.length) { b.plan = 'rob'; b.target = pickOne(options, rng); }
        } else if (role === 'locksmith' && r < 0.5) {
            const options = all((i) => i !== CHAMBER && g.lockers[i].lockedBy !== id);
            if (options.length) { b.plan = 'lock'; b.target = pickOne(options, rng); }
        } else if (role === 'detective' && r < 0.4 && (g.dustLeft[id] ?? 0) > 0) {
            const options = all((i) => i !== CHAMBER && !g.lockers[i].dust);
            if (options.length) { b.plan = 'dust'; b.target = pickOne(options, rng); }
        } else if (r < 0.12 && g.lockers[mine]?.bags.length < 2) b.plan = 'shop';
        else if (r < 0.2) { b.plan = 'call'; b.target = Math.floor(rng() * boothsOpen(Object.keys(g.roles).length)); }
        else if (mine !== undefined && mine !== CHAMBER && g.lockers[mine].bags.length > 1 && r < 0.35) { b.plan = 'shuffle'; b.target = mine; }
    }
    if (carrying && b.plan !== 'home' && mine !== CHAMBER) { b.plan = 'home'; b.target = mine; }
    if (b.plan === 'wander') { wander(p, b, now, rng, torch); return g; }

    // walk to the place the plan needs
    if (b.plan === 'shop' || b.plan === 'call') {
        const arc: [number, number] = b.plan === 'shop' ? SHOP_ARC : [BOOTHS[b.target] - 2, BOOTHS[b.target] + 2];
        const spot = spotFor(arc);
        const shop = b.plan === 'shop';
        const there = shop ? atShop(p) && Math.hypot(p.x - spot.x, p.y - spot.y) < 14 : phoneAt(p, Object.keys(g.roles).length) === `booth${b.target}`;
        if (!there) { towards(p, spot.x, spot.y, torch, now); return g; }
        stand(p, now, torch);
        b.plan = 'wander';
        if (shop) {
            const item: ItemKind | undefined = rng() < 0.6 ? undefined : pickOne<ItemKind>(['doorbell', 'lantern', 'shoes'], rng);
            return tryAct({ k: 'buy', item });
        }
        const others = Object.keys(g.roles).filter((x) => x !== id);
        // the Thief bribes the Judge now and then; others pay for tips
        const judge = Object.keys(g.roles).find((x) => g.roles[x] === 'judge');
        if (role === 'thief' && judge && rng() < 0.5) return tryAct({ k: 'call', to: { id: judge }, text: 'Rule for me and this is yours.', money: 1000 });
        return tryAct({ k: 'call', to: { id: pickOne(others, rng) }, text: pickOne(LINES, rng), money: rng() < 0.25 ? 500 : 0 });
    }
    const spot = b.target === CHAMBER ? { x: CX + 40, y: CY } : spotFor(LOCKER_ARCS[b.target]);
    if (lockerAt(p) !== b.target) {
        // a full chamber holds you at the door: give up after a while
        if (b.target === CHAMBER && !inChamber(p.x, p.y) && rng() < 0.005) { b.plan = 'wander'; return g; }
        if (b.target === CHAMBER) { const len = Math.hypot(spot.x - p.x, spot.y - p.y) || 1; p.last = { seq: 0, dx: (spot.x - p.x) / len, dy: (spot.y - p.y) / len, torch, aim: null }; p.lastInputAt = now; return g; }
        towards(p, spot.x, spot.y, torch, now);
        return g;
    }
    stand(p, now, torch);
    const l = g.lockers[b.target];
    const bag = Math.floor(rng() * Math.max(1, l.bags.length));
    const plan = b.plan;
    b.plan = 'wander';
    if (plan === 'rob') return tryAct({ k: 'rob', bag, quiet: rng() < 0.4 });
    if (plan === 'home') return tryAct({ k: 'deposit', bag: 0 });
    if (plan === 'lock') return tryAct({ k: 'lock' });
    if (plan === 'dust') return tryAct({ k: 'dust', at: 'locker' });
    return tryAct({ k: 'move', from: 0, to: l.bags.length - 1, amount: 1000 });
}

function wander(p: Pawn, b: HeistBrain, now: number, rng: () => number, torch: boolean, maxR?: number) {
    if (b.wait > 0) { b.wait -= 0.05; stand(p, now, torch); return; }
    const far = maxR !== undefined && Math.hypot(b.tx - CX, b.ty - CY) > maxR;
    if (far || Math.hypot(b.tx - p.x, b.ty - p.y) < 16) {
        const a = rng() * Math.PI * 2;
        const r = maxR !== undefined ? rng() * maxR : 170 + rng() * (R_WALK - 200);
        b.tx = CX + r * Math.cos(a); b.ty = CY + r * Math.sin(a);
        b.wait = rng() < 0.3 ? 0.5 + rng() * 1.5 : 0;
    }
    if (maxR !== undefined) {
        const len = Math.hypot(b.tx - p.x, b.ty - p.y) || 1;
        p.last = { seq: 0, dx: (b.tx - p.x) / len, dy: (b.ty - p.y) / len, torch, aim: null };
        p.lastInputAt = now;
        return;
    }
    towards(p, b.tx, b.ty, torch, now);
}

// Bots in court: accuse someone (the Detective goes after whoever it powdered),
// rule (the Judge usually gets the Thief right, unless the accused paid him),
// appeal a verdict that went against them, and vote.
function courtBot(g: Game, id: string, b: HeistBrain, now: number, rng: () => number): Game {
    const c = g.court;
    if (!c) return g;
    const key = `${c.step}:${c.cases.length}:${c.cases.filter((x) => x.appeal).length}`;
    if (b.courtDone === key || rng() > 0.05) return g;      // think for a moment first
    b.courtDone = key;
    const role = g.roles[id];
    const others = Object.keys(g.roles).filter((x) => x !== id && x !== c.ruler);
    const tryAct = (a: Act) => { const r = act(g, id, null as unknown as Pawn, a, now); return r.ok ? r.g : g; };
    let out = g;
    const run = (a: Act) => { const r = act(out, id, null as unknown as Pawn, a, now); if (r.ok) out = r.g; };
    switch (c.step) {
        case 'accuse': {
            if (id === c.ruler) return g;
            const powdered = others.filter((x) => g.dusted[x]);
            const thieves = others.filter((x) => g.roles[x] === 'thief');
            let pick: string | null = null;
            if (role === 'detective' && powdered.length) pick = pickOne(powdered, rng);
            else if (role !== 'thief' && thieves.length && rng() < 0.35) pick = pickOne(thieves, rng);   // a hunch that's right
            else if (rng() < 0.6 && others.length) pick = pickOne(others, rng);
            return tryAct({ k: 'accuse', who: pick });
        }
        case 'verdict': {
            if (id !== c.ruler) return g;
            for (const x of c.cases) {
                const paid = g.msgs.some((m) => m.to === id && m.from === x.who && m.money > 0);
                const thief = g.roles[x.who] === 'thief';
                run({ k: 'rule', who: x.who, guilty: paid ? false : thief ? rng() < 0.75 : rng() < 0.25 });
            }
            return out;
        }
        case 'appeal': {
            for (const x of c.cases) {
                const mine = x.guilty ? x.who === id : x.accusers.includes(id);
                if (mine && !x.appeal && rng() < 0.5) run({ k: 'appeal', who: x.who });
            }
            return out;
        }
        case 'vote': {
            for (const x of c.cases) if (x.appeal && id !== c.ruler && id !== x.appeal.by) run({ k: 'vote', who: x.who, rigged: rng() < (x.who === id ? 0.9 : 0.45) });
            return out;
        }
        case 'guess': {
            const all = Object.keys(g.roles).filter((x) => x !== id);
            const roles = [...new Set(Object.values(g.roles))];
            for (const x of all) if (rng() < 0.5) run({ k: 'guess', who: x, role: rng() < 0.3 ? g.roles[x] : pickOne(roles, rng) });
            run({ k: 'guess', who: null });
            return out;
        }
    }
    return g;
}
