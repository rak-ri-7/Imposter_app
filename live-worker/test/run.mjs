// live-worker/test/run.mjs — connects test phones to a local `npm run dev`
// server, with fake bad connections, and checks nobody gets stuck.
// Usage: node test/run.mjs [ws://127.0.0.1:8787] [seconds] [phones]
const BASE = process.argv[2] || 'ws://127.0.0.1:8787';
const SECONDS = +(process.argv[3] || 30);
const PHONES = +(process.argv[4] || 6);
const room = 'test' + Math.floor(Math.random() * 1e6);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function phone(i) {
  // phone 0 has a bad connection: 150–400 ms late, 8% of messages lost
  const bad = i === 0;
  const lag = () => (bad ? 150 + Math.random() * 250 : 20 + Math.random() * 40);
  const lose = () => bad && Math.random() < 0.08;
  const st = { i, games: 0, phases: new Set(), role: null, snaps: 0, gaps: [], lastSnap: 0, me: null, stuckSecs: 0, wantMove: 0, moved: 0, seenNamed: 0, seenShape: 0, errors: [], ackLag: [], prints: 0, judgeRoles: 0, inbox: 0, confined: 0 };
  const ws = new WebSocket(`${BASE}/room/${room}`);
  let seq = 0, dir = [0, 0], prev = null, lastMoveAt = Date.now();
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: `guest:p${i}`, name: `Phone ${i}`, role: 'plain', v: 6 }));
  ws.onmessage = (e) => setTimeout(() => {
    if (lose()) return;
    const m = JSON.parse(e.data);
    if (m.t === 'error' && m.code !== 'act') st.errors.push(m.code);
    if (m.t === 'game') { st.games++; st.phases.add(m.v.phase); st.role = m.v.role; st.inbox = Math.max(st.inbox, m.v.inbox.length); }
    if (m.t !== 's') return;
    const now = Date.now();
    if (st.lastSnap) st.gaps.push(now - st.lastSnap);
    st.lastSnap = now; st.snaps++;
    st.me = m.me; st.ackLag.push(seq - m.me[5]);
    for (const o of m.o) { o[4] === 1 ? st.seenNamed++ : st.seenShape++; if (o[6]) st.judgeRoles++; }
    if (m.f) st.prints += m.f.length;
    if (m.me[9]) st.confined++;
    if (prev && Math.hypot(m.me[0] - prev[0], m.me[1] - prev[1]) > 0.5) { lastMoveAt = now; st.moved++; }
    const rr = Math.hypot(m.me[0] - 480, m.me[1] - 480);
    const nearWall = rr > 340 || Math.abs(rr - 128) < 50;
    if (Math.hypot(dir[0], dir[1]) > 0.5 && !nearWall && now - lastMoveAt > 3000) { st.stuckSecs++; lastMoveAt = now; console.log("STUCK", st.i, m.me.slice(0,3), dir.map(v=>v.toFixed(2)), "r", rr.toFixed(0), "ack", m.me[5], "seq", seq); }
    if (nearWall) lastMoveAt = Math.max(lastMoveAt, now - 2000);
    prev = [m.me[0], m.me[1]];
  }, lag());
  const tick = setInterval(() => {
    if (ws.readyState !== 1) return;
    if (Math.random() < 0.03) { const a = Math.random() * Math.PI * 2; dir = Math.random() < 0.15 ? [0, 0] : [Math.cos(a), Math.sin(a)]; lastMoveAt = Date.now(); }
    // steer away from the walls a bit, like a person would
    if (st.me) { const dx = st.me[0] - 480, dy = st.me[1] - 480, r = Math.hypot(dx, dy); if (r > 360) dir = [-dx / r, -dy / r]; }
    const msg = JSON.stringify({ t: 'in', s: ++seq, x: dir[0], y: dir[1], tr: i === 1 && seq % 60 < 30 ? 1 : 0, a: null });
    setTimeout(() => { if (!lose() && ws.readyState === 1) ws.send(msg); }, lag());
  }, 50);
  return { st, ws, stop: () => { clearInterval(tick); ws.close(); } };
}

const phones = [];
for (let i = 0; i < PHONES; i++) { phones.push(phone(i)); await sleep(100); }
await sleep(1000);
phones[0].ws.send(JSON.stringify({ t: 'bots', n: Math.max(0, 8 - PHONES) }));
phones[1].ws.send(JSON.stringify({ t: 'pick', role: 'judge' }));
await sleep(500);
phones[0].ws.send(JSON.stringify({ t: 'start' }));
await sleep(1500);
// everyone skips the tour
for (const ph of phones) ph.ws.send(JSON.stringify({ t: 'act', a: { k: 'ready' } }));
await sleep(SECONDS * 1000);
let failed = false;
for (const { st, stop } of phones) {
  stop();
  const gaps = st.gaps.sort((a, b) => a - b);
  const p99 = gaps[Math.floor(gaps.length * 0.99)] || 0;
  const rate = st.snaps / SECONDS;
  const ack = st.ackLag.reduce((a, b) => a + b, 0) / (st.ackLag.length || 1);
  console.log(`phone ${st.i}${st.i === 0 ? ' (bad line)' : ''} [${st.role}, phases ${[...st.phases].join('>')}, ${st.games} game msgs]: ${rate.toFixed(1)} snapshots/s, 99% gap ${p99} ms, stuck ${st.stuckSecs}x, moved in ${st.moved} snaps, saw ${st.seenNamed} named / ${st.seenShape} shapes, input lag ${ack.toFixed(1)} ticks, prints ${st.prints}, roles seen ${st.judgeRoles}, inbox ${st.inbox}, confined ${st.confined}${st.errors.length ? ', errors ' + st.errors.join(',') : ''}`);
  if (st.stuckSecs > 0 || st.errors.length || rate < (st.i === 0 ? 15 : 18) || !st.phases.has('blackout')) failed = true;
}
console.log(failed ? 'RESULT: problems found' : 'RESULT: ok');
process.exit(failed ? 1 : 0);
