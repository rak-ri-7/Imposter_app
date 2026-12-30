// live-worker/src/index.js
// 🕵️ Live game server for the new Court of Thieves.
//
// Each group gets its own Room (a Cloudflare Durable Object). Phones connect
// with a WebSocket to /room/<groupId>, then send a "hello" with their
// Firebase sign-in token. The Room:
//   • holds every pawn's true position and runs the clock 20 times a second,
//   • applies each phone's stick input in order, one per tick,
//   • works out what each player can see and sends them only that, so a
//     phone never receives the positions of people hidden in the dark.
// Movement rules live in ../src/games/cot-live/sim/world.ts and are shared
// with the app, so the phone predicts its own pawn with the same code.

import {
    TICK_HZ, CX, CY, newPawn, stepWorld, visibility,
} from "../../src/games/cot-live/sim/world";
import { LOOKS, PROTOCOL_VERSION, r1, r2 } from "../../src/games/cot-live/sim/protocol";
import * as G from "../../src/games/cot-live/sim/game";
import { heistBot, newHeistBrain } from "../../src/games/cot-live/sim/bots";

const MAX_PAWNS = 12;
const MAX_BOTS = 7;
const RECONNECT_GRACE_MS = 20000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return new Response("ok");
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9_-]{1,64})$/);
    if (!m) return new Response("not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("expected a websocket", { status: 426 });
    const room = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
    return room.fetch(request);
  },
};

export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.pawns = new Map();     // id -> pawn
    this.info = new Map();      // id -> { name, look, bot }
    this.brains = new Map();    // bot id -> brain
    this.sockets = new Map();   // ws -> id (null until hello)
    this.gone = new Map();      // id -> ms when their phone disconnected
    this.tick = 0;
    this.timer = null;
    this.lookNext = 0;
    this.botCount = 0;
    this.game = G.newLobby(Date.now());
    this.sentSeq = new Map();   // ws -> game seq last sent
    this.lastGameSend = 0;
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.sockets.set(server, null);
    server.addEventListener("message", (e) => this.onMessage(server, e.data).catch(() => {}));
    const drop = () => this.onClose(server);
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);
    return new Response(null, { status: 101, webSocket: client });
  }

  async onMessage(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const id = this.sockets.get(ws);
    if (!id) {
      if (msg.t !== "hello") return;
      return this.onHello(ws, msg);
    }
    const p = this.pawns.get(id);
    if (!p) return;
    switch (msg.t) {
      case "in": {
        const dx = clamp(+msg.x, -1, 1), dy = clamp(+msg.y, -1, 1);
        const aim = msg.a === null || msg.a === undefined ? null : clamp(+msg.a, -10, 10);
        if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isInteger(msg.s)) return;
        p.queue.push({ seq: msg.s, dx, dy, torch: msg.tr === 1, aim: Number.isFinite(aim) ? aim : null });
        if (p.queue.length > 4) p.queue.splice(0, p.queue.length - 4);
        return;
      }
      case "role":
        // free choice only in the lobby, to try a role's sight; in a session the game deals roles
        if (this.game.phase === "lobby" && ["plain", "watchman", "thief", "locksmith", "detective", "trader"].includes(msg.role)) { p.role = msg.role; p.battery = 1; }
        return;
      case "pick":
        this.game = G.setPick(this.game, msg.role);
        return;
      case "bots":
        if (this.game.phase !== "lobby") return;
        return this.setBots(clamp(Math.floor(+msg.n) || 0, 0, MAX_BOTS));
      case "start": {
        if (this.game.phase !== "lobby") return;
        // people before bots, if there are more than eight
        const ids = [...this.pawns.values()].sort((a, b) => Number(a.bot) - Number(b.bot)).map((q) => q.id);
        if (ids.length < 3) return send(ws, { t: "error", code: "need-three" });
        this.game = G.startSession(this.game, ids, Date.now());
        for (const [pid, pawn] of this.pawns) {
          pawn.role = this.game.roles[pid] ?? "plain"; pawn.battery = 1; pawn.torch = false;
          // the Judge starts at his desk
          if (pawn.role === "judge") { pawn.x = CX; pawn.y = CY + 60; pawn.confined = true; }
        }
        return;
      }
      case "act": {
        if (!msg.a || typeof msg.a.k !== "string") return;
        const res = G.act(this.game, id, p, msg.a, Date.now(), this.pawns);
        if (res.ok) this.game = res.g;
        else send(ws, { t: "error", code: "act", msg: res.reason });
        return;
      }
      case "ping":
        return send(ws, { t: "pong", c: msg.c, s: Date.now() });
    }
  }

  async onHello(ws, msg) {
    if (msg.v !== PROTOCOL_VERSION) return send(ws, { t: "error", code: "update-app" });
    const uid = await this.checkToken(String(msg.token || ""));
    if (!uid) { send(ws, { t: "error", code: "unauthenticated" }); return ws.close(4001, "unauthenticated"); }
    // the same player on a second socket replaces the first
    for (const [other, oid] of this.sockets) if (oid === uid && other !== ws) { this.sockets.delete(other); try { other.close(4002, "replaced"); } catch {} }
    let p = this.pawns.get(uid);
    if (!p) {
      if (this.pawns.size >= MAX_PAWNS) this.removeOneBot();
      if (this.pawns.size >= MAX_PAWNS) { send(ws, { t: "error", code: "room-full" }); return ws.close(4003, "full"); }
      const role = ["plain", "watchman", "thief"].includes(msg.role) ? msg.role : "plain";
      p = newPawn(uid, role);
      this.pawns.set(uid, p);
      this.info.set(uid, { name: String(msg.name || "Player").slice(0, 20), look: LOOKS[this.lookNext++ % LOOKS.length], bot: false });
    }
    this.gone.delete(uid);
    this.sockets.set(ws, uid);
    send(ws, { t: "welcome", you: uid, tick: this.tick, hz: TICK_HZ });
    this.broadcastRoster();
    this.start();
  }

  async checkToken(token) {
    if (this.env.ALLOW_GUESTS === "1" && /^guest:[A-Za-z0-9_-]{1,32}$/.test(token)) return token;
    const user = await verifyFirebaseToken(token, this.env.FIREBASE_PROJECT_ID).catch(() => null);
    return user ? user.uid : null;
  }

  onClose(ws) {
    const id = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (id && ![...this.sockets.values()].includes(id)) this.gone.set(id, Date.now());
  }

  setBots(n) {
    const bots = [...this.pawns.values()].filter((p) => p.bot);
    while (bots.length > n) { const b = bots.pop(); this.pawns.delete(b.id); this.info.delete(b.id); this.brains.delete(b.id); }
    let have = bots.length;
    while (have < n && this.pawns.size < MAX_PAWNS) {
      const id = `bot${++this.botCount}`;
      const role = have === 0 ? "watchman" : have === 1 ? "thief" : "plain";
      const p = newPawn(id, role, true);
      this.pawns.set(id, p);
      this.info.set(id, { name: `Bot ${this.botCount}`, look: LOOKS[this.lookNext++ % LOOKS.length], bot: true });
      this.brains.set(id, newHeistBrain(p));
      have++;
    }
    this.broadcastRoster();
  }

  nameEvents(v) {
    v.events = v.events.map((e) => ({ ...e, text: e.text.replace(/\{name:([^}]+)\}/g, (_, pid) => this.info.get(pid)?.name ?? "someone") }));
    return v;
  }

  removeOneBot() {
    const b = [...this.pawns.values()].find((p) => p.bot);
    if (b) { this.pawns.delete(b.id); this.info.delete(b.id); this.brains.delete(b.id); }
  }

  broadcastRoster() {
    const p = [...this.info.entries()].map(([id, i]) => ({ id, name: i.name, look: i.look, bot: i.bot }));
    for (const ws of this.sockets.keys()) send(ws, { t: "roster", p });
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.step(), 1000 / TICK_HZ);
  }

  step() {
    const now = Date.now();
    // people whose phone has been gone too long leave the room
    let left = false;
    for (const [id, at] of this.gone) if (now - at > RECONNECT_GRACE_MS) { this.gone.delete(id); this.pawns.delete(id); this.info.delete(id); left = true; }
    if (left) this.broadcastRoster();
    if (this.sockets.size === 0) {
      if (![...this.pawns.values()].some((p) => !p.bot)) { clearInterval(this.timer); this.timer = null; this.pawns.clear(); this.info.clear(); this.brains.clear(); this.game = G.newLobby(now); return; }
    }
    for (const [id, brain] of this.brains) { const p = this.pawns.get(id); if (p) this.game = heistBot(this.game, id, p, brain, now, Math.random, this.pawns); }
    const all = [...this.pawns.values()];
    stepWorld(all, now);
    const before = this.game.phase;
    this.game = G.tick(this.game, this.pawns, now);
    if (before !== "lobby" && this.game.phase === "lobby") for (const pawn of all) { pawn.role = "plain"; pawn.torch = false; pawn.confined = false; }
    this.tick++;
    const lightsOn = this.game.phase !== "blackout";
    const ctx = { candles: this.game.candles, chamberDark: now < this.game.chamberDarkUntil };
    const glows = all.filter((p) => p.torch).map((p) => [r1(p.x), r1(p.y), r2(p.face)]);
    const g = this.game;
    const flags = (p) => (g.busy[p.id] && !g.busy[p.id].quiet ? 1 : 0) | (((g.carry[p.id]?.real ?? 0) + (g.carry[p.id]?.fake ?? 0)) > 0 ? 2 : 0);
    const sendGame = now - this.lastGameSend > 1000;
    if (sendGame) this.lastGameSend = now;
    for (const [ws, id] of this.sockets) {
      const me = id && this.pawns.get(id);
      if (!me) continue;
      const detective = me.role === "detective";
      const judge = me.role === "judge" && g.phase !== "lobby";
      const o = [];
      for (const other of all) {
        if (other === me) continue;
        const seen = visibility(me, other, lightsOn, ctx);
        if (seen === null) continue;
        let fl = seen === 0 ? 0 : flags(other);
        if (detective && g.dusted[other.id]) fl |= g.dusted[other.id] === 2 ? 8 : 4;
        const row = [other.id, r1(other.x), r1(other.y), r2(other.face), seen, fl];
        if (judge && seen === 2) row.push(g.roles[other.id] ?? "plain");
        o.push(row);
      }
      const msg = { t: "s", k: this.tick, me: [r1(me.x), r1(me.y), r2(me.face), r2(me.battery), me.torch ? 1 : 0, me.ack, me.role, me.speed, me.frozen ? 1 : 0, me.confined ? 1 : 0], o, g: glows };
      if (detective) { const f = G.printsFor(g, id, me, now); if (f.length) msg.f = f; }
      const e = G.dropsFor(g, id, me); if (e.length) msg.e = e;
      send(ws, msg);
      if (sendGame || this.sentSeq.get(ws) !== g.seq) {
        this.sentSeq.set(ws, g.seq);
        send(ws, { t: "game", v: this.nameEvents(G.viewFor(g, id, me, now, this.pawns)) });
      }
    }
  }
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch {} }

// ── Firebase sign-in check (same as the voice worker) ─────────────────────
const GOOGLE_JWKS = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const enc = new TextEncoder();
const fromB64url = (str) => {
  const s = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};
const parseJson = (part) => JSON.parse(new TextDecoder().decode(fromB64url(part)));
let jwksCache = { keys: null, until: 0 };
async function googleKeys() {
  if (jwksCache.keys && Date.now() < jwksCache.until) return jwksCache.keys;
  const res = await fetch(GOOGLE_JWKS);
  if (!res.ok) throw new Error(`fetching Google's sign-in keys failed (${res.status})`);
  const { keys } = await res.json();
  const maxAge = Number((res.headers.get("Cache-Control") || "").match(/max-age=(\d+)/)?.[1] || 3600);
  jwksCache = { keys, until: Date.now() + Math.min(maxAge, 6 * 3600) * 1000 };
  return keys;
}
async function verifyFirebaseToken(token, projectId) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let header, claims;
  try { header = parseJson(parts[0]); claims = parseJson(parts[1]); } catch { return null; }
  if (header.alg !== "RS256" || !header.kid) return null;
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== projectId) return null;
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (!claims.sub || typeof claims.sub !== "string") return null;
  if (typeof claims.exp !== "number" || claims.exp <= now) return null;
  if (typeof claims.iat !== "number" || claims.iat > now + 300) return null;
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64url(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
  return ok ? { uid: claims.sub } : null;
}
