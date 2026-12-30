// src/games/cot-live/sim/protocol.ts
// The messages between a phone and the game server. Kept short: a snapshot
// goes to every phone 20 times a second.

import type { Role, Seen } from './world';
import type { Act, GameView, Pick } from './game';

export type HatStyle = 'beanie' | 'cap' | 'bowler' | 'hood' | 'beret' | 'tophat';
export type Look = { coat: string; hat: string; hatStyle: HatStyle };

// phone -> server
export type ClientMsg =
    | { t: 'hello'; token: string; name: string; role: Role; v: number }
    | { t: 'in'; s: number; x: number; y: number; tr: 0 | 1; a: number | null }   // one per tick
    | { t: 'role'; role: Role }
    | { t: 'bots'; n: number }
    | { t: 'ping'; c: number }
    | { t: 'start' }
    | { t: 'pick'; role: Pick }                // the group's 4th role, in the lobby
    | { t: 'act'; a: Act };

// server -> phone
export type RosterEntry = { id: string; name: string; look: Look; bot: boolean };
export type ServerMsg =
    | { t: 'welcome'; you: string; tick: number; hz: number }
    | { t: 'roster'; p: RosterEntry[] }
    // snapshot: me = [x, y, face, battery, torch, ack, role, speed, frozen, confined]
    //           o  = [[id, x, y, face, seen, flags, role?]]  people you can see right now
    //                flags: 1 = busy at a locker, 2 = carrying a sack, 4 = powdered, 8 = powder rubbed off (Detective only)
    //                role: only the Judge gets it, for people in his chamber
    //           g  = [[x, y, face]]             torch glows anyone can see
    //           f  = [[x, y, age, gen]]         glowing prints (Detective only; age in tenths of a second; gen 2 = rubbed off)
    //           e  = [[x, y]]                   envelopes of cash on the floor you can see
    | { t: 's'; k: number; me: [number, number, number, number, 0 | 1, number, Role, number, 0 | 1, 0 | 1]; o: ([string, number, number, number, Seen, number] | [string, number, number, number, Seen, number, Role])[]; g: [number, number, number][]; f?: [number, number, number, number][]; e?: [number, number][] }
    | { t: 'game'; v: GameView }
    | { t: 'pong'; c: number; s: number }
    | { t: 'error'; code: string };

export const PROTOCOL_VERSION = 6;

export const LOOKS: Look[] = [
    { coat: '#FF7A6B', hat: '#F2C14E', hatStyle: 'beanie' },
    { coat: '#3CC8B4', hat: '#2F4A7A', hatStyle: 'cap' },
    { coat: '#A98BFF', hat: '#3A3150', hatStyle: 'bowler' },
    { coat: '#FFB547', hat: '#6B8A4A', hatStyle: 'hood' },
    { coat: '#5AB0FF', hat: '#E5484D', hatStyle: 'beret' },
    { coat: '#7BD66B', hat: '#2E2A40', hatStyle: 'tophat' },
    { coat: '#FF8BD1', hat: '#3CC8B4', hatStyle: 'beanie' },
    { coat: '#E9E3A0', hat: '#8A5A2B', hatStyle: 'cap' },
];

// Round to one decimal so snapshots stay small.
export const r1 = (n: number) => Math.round(n * 10) / 10;
export const r2 = (n: number) => Math.round(n * 100) / 100;
