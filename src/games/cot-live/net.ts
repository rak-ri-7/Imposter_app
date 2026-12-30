// src/games/cot-live/net.ts
// The phone's side of the live game: one WebSocket to the game server, plus
//   • prediction: your own pawn moves the instant you push the stick, using
//     the same movement rules as the server, and is quietly corrected when
//     the server's answer arrives (inputs it hasn't applied yet are replayed);
//   • interpolation: other people are drawn a little in the past, gliding
//     smoothly between the server's updates instead of jumping.
// No React in here, so it can be tested against a local server from Node.

import { DT, IDLE, movePawn, type Input, type Role, type Seen } from './sim/world';
import { PROTOCOL_VERSION, type RosterEntry, type ServerMsg } from './sim/protocol';
import type { Act, GameView, Pick } from './sim/game';

export type OtherView = { id: string; x: number; y: number; face: number; seen: Seen; busy: boolean; sack: boolean; dusted: boolean; rubbed?: boolean; role: Role | null };
export type Print = { x: number; y: number; age: number; gen: number };
export type Glow = { x: number; y: number; face: number };
export type Status = 'connecting' | 'live' | 'reconnecting' | 'error';

const INTERP_DELAY_MS = 110;
const SNAP_KEEP = 30;

type Snap = { at: number; o: Map<string, [number, number, number, Seen, number, Role | null]>; g: Glow[] };

export class LiveConnection {
    status: Status = 'connecting';
    error: string | null = null;
    you: string | null = null;
    roster = new Map<string, RosterEntry>();
    role: Role;
    battery = 1;
    serverTorch = false;
    pingMs = 0;
    game: GameView | null = null;
    gameAt = 0;                // when the game view arrived, to count timers down
    speed = 128;
    frozen = false;
    confined = false;
    prints: Print[] = [];
    drops: { x: number; y: number }[] = [];
    toast: string | null = null;
    toastAt = 0;
    correction = 0;          // how far the last server answer moved your pawn (should be ~0)
    maxCorrection = 0;
    snapsPerSec = 0;

    // prediction
    pred = { x: 480, y: 800, face: -Math.PI / 2 };
    private prevPred = { x: 480, y: 800, face: -Math.PI / 2 };
    private predAt = 0;
    private history: Input[] = [];
    private seq = 0;
    private haveServerPos = false;
    stick = { dx: 0, dy: 0 };
    torchOn = false;
    aim: number | null = null;

    private snaps: Snap[] = [];
    private ws: WebSocket | null = null;
    private tickTimer: ReturnType<typeof setInterval> | null = null;
    private pingTimer: ReturnType<typeof setInterval> | null = null;
    private retry = 0;
    private closed = false;
    private snapCount = 0;
    private snapCountAt = 0;
    onChange: (() => void) | null = null;

    constructor(
        private url: string,
        private getToken: () => Promise<string>,
        private name: string,
        role: Role,
        private now: () => number = () => Date.now(),
    ) {
        this.role = role;
    }

    start() {
        this.closed = false;
        this.connect();
        this.tickTimer = setInterval(() => this.tick(), DT * 1000);
        this.pingTimer = setInterval(() => this.send({ t: 'ping', c: this.now() }), 2000);
    }

    stop() {
        this.closed = true;
        if (this.tickTimer) clearInterval(this.tickTimer);
        if (this.pingTimer) clearInterval(this.pingTimer);
        try { this.ws?.close(); } catch {}
        this.ws = null;
    }

    setRole(role: Role) { this.role = role; this.send({ t: 'role', role }); }
    setBots(n: number) { this.send({ t: 'bots', n }); }
    startGame() { this.send({ t: 'start' }); }
    setPick(role: Pick) { this.send({ t: 'pick', role }); }
    act(a: Act) { this.send({ t: 'act', a }); }
    // seconds left on the current timer, counted down locally between updates
    secondsLeft(): number | null {
        if (!this.game || this.game.left === null) return null;
        return Math.max(0, Math.ceil((this.game.left - (this.now() - this.gameAt)) / 1000));
    }

    private async connect() {
        if (this.closed) return;
        let token = '';
        try { token = await this.getToken(); } catch { this.fail('no-sign-in'); return; }
        const ws = new WebSocket(this.url);
        this.ws = ws;
        ws.onopen = () => {
            this.retry = 0;
            ws.send(JSON.stringify({ t: 'hello', token, name: this.name, role: this.role, v: PROTOCOL_VERSION }));
        };
        ws.onmessage = (e) => this.onMessage(JSON.parse(String(e.data)) as ServerMsg);
        ws.onclose = () => {
            if (this.ws !== ws || this.closed || this.status === 'error') return;
            this.status = 'reconnecting';
            this.onChange?.();
            const wait = Math.min(5000, 500 * 2 ** this.retry++);
            setTimeout(() => this.connect(), wait);
        };
        ws.onerror = () => {};
    }

    private fail(code: string) {
        this.status = 'error';
        this.error = code;
        this.onChange?.();
    }

    private send(msg: object) {
        if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg));
    }

    private onMessage(m: ServerMsg) {
        switch (m.t) {
            case 'welcome':
                this.you = m.you;
                this.status = 'live';
                this.history = [];
                this.haveServerPos = false;
                this.onChange?.();
                return;
            case 'roster':
                this.roster = new Map(m.p.map((r) => [r.id, r]));
                this.onChange?.();
                return;
            case 'pong':
                this.pingMs = Math.max(0, this.now() - m.c);
                return;
            case 'game':
                this.game = m.v;
                this.gameAt = this.now();
                this.onChange?.();
                return;
            case 'error':
                if (m.code === 'unauthenticated' || m.code === 'update-app' || m.code === 'room-full') this.fail(m.code);
                else { this.toast = m.code === 'need-three' ? 'Needs at least 3 in the room (add bots).' : (m as { msg?: string }).msg ?? null; this.toastAt = this.now(); }
                return;
            case 's': {
                const at = this.now();
                this.snapCount++;
                if (at - this.snapCountAt > 1000) { this.snapsPerSec = this.snapCount; this.snapCount = 0; this.snapCountAt = at; }
                const [x, y, face, battery, torch, ack, role, speed, frozen, confined] = m.me;
                this.speed = speed ?? 128;
                this.frozen = frozen === 1;
                this.confined = confined === 1;
                this.prints = (m.f ?? []).map(([px, py, age, gen]) => ({ x: px, y: py, age: age / 10, gen: gen ?? 1 }));
                this.drops = (m.e ?? []).map(([dx, dy]) => ({ x: dx, y: dy }));
                this.battery = battery;
                this.serverTorch = torch === 1;
                this.role = role;
                this.reconcile(x, y, face, ack);
                const o = new Map<string, [number, number, number, Seen, number, Role | null]>();
                for (const [id, ox, oy, of, seen, fl, r] of m.o as [string, number, number, number, Seen, number, Role?][]) o.set(id, [ox, oy, of, seen, fl ?? 0, r ?? null]);
                this.snaps.push({ at, o, g: m.g.map(([gx, gy, gf]) => ({ x: gx, y: gy, face: gf })) });
                if (this.snaps.length > SNAP_KEEP) this.snaps.shift();
                return;
            }
        }
    }

    // The server says where you were after input `ack`. Start from there and
    // replay everything you've done since; the result is where you are now.
    private reconcile(x: number, y: number, face: number, ack: number) {
        this.history = this.history.filter((i) => i.seq > ack);
        const p = { x, y, face };
        for (const i of this.history) movePawn(p, i, this.frozen ? 0 : this.speed, this.confined);
        if (!this.haveServerPos) {
            this.haveServerPos = true;
            this.prevPred = { ...p };
        } else {
            this.correction = Math.hypot(p.x - this.pred.x, p.y - this.pred.y);
            this.maxCorrection = Math.max(this.maxCorrection, this.correction);
        }
        this.pred = p;
    }

    // 20 times a second: read the stick, send it, move your own pawn now.
    private tick() {
        if (this.status !== 'live' || !this.haveServerPos) return;
        const input: Input = {
            seq: ++this.seq,
            dx: this.frozen ? 0 : this.stick.dx,
            dy: this.frozen ? 0 : this.stick.dy,
            torch: this.torchOn && this.role === 'watchman',
            aim: this.aim,
        };
        this.history.push(input);
        if (this.history.length > 60) this.history.shift();
        this.send({ t: 'in', s: input.seq, x: round3(input.dx), y: round3(input.dy), tr: input.torch ? 1 : 0, a: input.aim === null ? null : round3(input.aim) });
        this.prevPred = { ...this.pred };
        movePawn(this.pred, input, this.frozen ? 0 : this.speed, this.confined);
        this.predAt = this.now();
    }

    // Where to draw your own pawn this frame (smoothed between ticks).
    myDrawPos() {
        const t = Math.min(1, (this.now() - this.predAt) / (DT * 1000));
        return {
            x: this.prevPred.x + (this.pred.x - this.prevPred.x) * t,
            y: this.prevPred.y + (this.pred.y - this.prevPred.y) * t,
            face: this.pred.face,
        };
    }

    // Everyone else, drawn slightly in the past so they glide.
    othersAt(): { others: OtherView[]; glows: Glow[] } {
        const n = this.snaps.length;
        if (n === 0) return { others: [], glows: [] };
        const target = this.now() - INTERP_DELAY_MS;
        let i = n - 1;
        while (i > 0 && this.snaps[i - 1].at > target) i--;
        const b = this.snaps[i];
        const a = i > 0 ? this.snaps[i - 1] : b;
        const t = b.at === a.at ? 1 : Math.max(0, Math.min(1, (target - a.at) / (b.at - a.at)));
        const others: OtherView[] = [];
        for (const [id, [bx, by, bf, seen, fl, r]] of b.o) {
            const pa = a.o.get(id);
            const extra = { seen, busy: (fl & 1) === 1, sack: (fl & 2) === 2, dusted: (fl & 12) !== 0, rubbed: (fl & 8) === 8, role: r };
            if (pa) others.push({ id, x: pa[0] + (bx - pa[0]) * t, y: pa[1] + (by - pa[1]) * t, face: bf, ...extra });
            else others.push({ id, x: bx, y: by, face: bf, ...extra });
        }
        return { others, glows: this.snaps[n - 1].g };
    }

    isTorchLit() { return this.role === 'watchman' && this.torchOn && this.battery > 0; }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
export { IDLE };
