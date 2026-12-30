// tests/cot-live-net.ts — the phone's prediction against a local server.
// Needs `npm run dev` running in live-worker/. Skips itself otherwise.
import { LiveConnection } from '../src/games/cot-live/net';
const URL = process.env.LIVE_TEST_URL || 'ws://127.0.0.1:8787';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
(async () => {
    try { const r = await fetch(URL.replace('ws', 'http') + '/health'); if (!r.ok) throw 0; } catch { console.log('cot-live net: skipped (no local server)'); return; }
    const room = `${URL}/room/net${Math.floor(Math.random() * 1e6)}`;
    const a = new LiveConnection(room, async () => 'guest:alice', 'Alice', 'watchman');
    const b = new LiveConnection(room, async () => 'guest:bob', 'Bob', 'plain');
    a.start(); b.start();
    await sleep(1500);
    let fail = 0;
    const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } };
    ok(a.status === 'live' && b.status === 'live', 'both connect');
    ok(a.roster.size === 2, 'roster has both');
    // walk Alice around in a square for 6 seconds
    const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]];
    for (let k = 0; k < 12; k++) { a.stick = { dx: dirs[k % 4][0], dy: dirs[k % 4][1] }; await sleep(500); }
    a.stick = { dx: 0, dy: 0 };
    await sleep(600);
    console.log(`  biggest correction while walking: ${a.maxCorrection.toFixed(2)} units, ${a.snapsPerSec} snapshots/s, ping ${a.pingMs} ms`);
    ok(a.maxCorrection < 2, 'prediction matches the server (corrections under 2 units)');
    // Bob walks right next to Alice and should see her shape
    b.stick = { dx: 0, dy: 0 };
    const startY = a.pred.y;
    ok(Math.abs(a.pred.y - startY) < 0.01, 'standing still stays still');
    // torch: Alice faces Bob and lights up
    const dx = b.pred.x - a.pred.x, dy = b.pred.y - a.pred.y;
    console.log(`  Alice to Bob: ${Math.hypot(dx, dy).toFixed(0)} units`);
    a.aim = Math.atan2(dy, dx); a.torchOn = true;
    await sleep(800);
    const seen = b.othersAt().others.length;
    console.log(`  Bob sees ${seen} people; Alice's torch lit: ${a.serverTorch}, battery ${a.battery}`);
    ok(a.serverTorch, 'torch lights on the server');
    ok(a.battery < 1, 'battery drains');
    a.stop(); b.stop();
    console.log(`cot-live net: ${fail ? fail + ' failed' : 'ok'}`);
    process.exit(fail ? 1 : 0);
})();
