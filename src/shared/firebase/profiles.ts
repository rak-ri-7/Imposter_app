// 🌍 All-time points. Each phone keeps one record, profiles/{uid}, for the
// player signed in on it: their total and per-game points across every
// session, an optional real name, their latest username, and everyone
// they've shared a session with (their "circle").
//
// Points get here by syncing, not at award time: whenever this phone sees
// its group update, it compares the group's points for this player with
// what it has already counted for that group (`synced`) and adds only the
// difference. Nothing is counted twice, a phone that was closed while points
// were awarded catches up later, and every phone only ever writes its own
// record.
//
// The All-time board merges records that share a real name (one person on
// two phones, or under different usernames); without a real name, a record
// shows under its latest username.
import {
    collection,
    doc,
    documentId,
    getDoc,
    getDocs,
    query,
    runTransaction,
    setDoc,
    updateDoc,
    where,
} from 'firebase/firestore';
import { db } from './config';
import { looksOf, walletOf, type Wallet } from '../collectibles/wallet';
import { callServer } from './server';
import type { Looks } from '../collectibles/catalog';
import type { GameType, Group } from '../types';
import { applyCrewRecord, applyToRecords, type PersonalBest, type Records } from '../records/logic';

type GamePoints = Partial<Record<GameType, number>>;

export type Profile = {
    uid: string;
    realName?: string;
    nameKey?: string; // realName, normalised: how records are merged
    lastName?: string;
    total: number;
    games: GamePoints;
    synced: Record<string, { total: number; games: GamePoints }>; // groupId -> already counted
    circle: Record<string, boolean>;
    updatedAt: number;
    records?: Records;   // 🏆 bests, wins, awards, game nights (shared/records)
    movedTo?: string;    // 🏷️ moved to a new phone with the player tag: that uid has it all now
    wallet?: Wallet;     // 🪙 Couch Coins and collectibles (shared/collectibles)
};

export const nameKeyOf = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

const profileRef = (uid: string) => doc(db, 'profiles', uid);

const emptyProfile = (uid: string): Profile => ({
    uid,
    total: 0,
    games: {},
    synced: {},
    circle: {},
    updatedAt: 0,
});

// The profile after counting this group's points (and its last game's
// result), or null if nothing changed. `best`: a personal best just beaten.
export const nextProfile = (prev: Profile | null, group: Group, uid: string): Profile | null => nextProfileWithNews(prev, group, uid).profile;

export const nextProfileWithNews = (prev: Profile | null, group: Group, uid: string): { profile: Profile | null; best?: PersonalBest; coins?: number } => {
    const p: Profile = prev
        ? { ...emptyProfile(uid), ...prev, games: { ...(prev.games ?? {}) }, synced: { ...(prev.synced ?? {}) }, circle: { ...(prev.circle ?? {}) } }
        : emptyProfile(uid);
    let changed = !prev;

    const before = p.synced[group.id] ?? { total: 0, games: {} };
    const nowTotal = group.scores?.[uid] ?? 0;
    const nowGames: GamePoints = {};
    for (const [game, byPlayer] of Object.entries(group.gameScores ?? {})) {
        const v = byPlayer?.[uid];
        if (v) nowGames[game as GameType] = v;
    }
    const delta = nowTotal - before.total;
    if (delta > 0) p.total += delta;
    for (const [game, v] of Object.entries(nowGames)) {
        const d = (v ?? 0) - (before.games[game as GameType] ?? 0);
        if (d > 0) p.games[game as GameType] = (p.games[game as GameType] ?? 0) + d;
    }
    const gamesChanged = JSON.stringify(nowGames) !== JSON.stringify(before.games ?? {});
    if (delta !== 0 || gamesChanged) {
        // A drop (scores reset) just moves the baseline down: nothing is taken away.
        p.synced[group.id] = { total: nowTotal, games: nowGames };
        changed = true;
    }

    for (const pl of group.players) {
        if (pl.id !== uid && !p.circle[pl.id]) {
            p.circle[pl.id] = true;
            changed = true;
        }
    }
    const myName = group.players.find((pl) => pl.id === uid)?.name;
    if (myName && myName !== p.lastName) {
        p.lastName = myName;
        changed = true;
    }
    // 🏆 The last game's result and any crew record of mine
    let best: PersonalBest | undefined;
    if (group.lastResult) {
        const r = applyToRecords(p.records ?? {}, group.lastResult, uid);
        if (r) {
            p.records = r.rec;
            best = r.best;
            changed = true;
        }
    }
    // 🪙 Couch Coins are paid by the server (syncAllTime asks it).
    const coins: number | undefined = undefined;
    const cr = applyCrewRecord(p.records ?? {}, group.recordNews, uid);
    if (cr) {
        p.records = cr;
        changed = true;
    }
    if (!changed) return { profile: null };
    p.updatedAt = Date.now();
    return { profile: p, best, coins };
};

// Returns a personal best this sync just set and the coins just earned, if
// any (for toasts), and what this player has on (for the group to show).
export type SyncNews = { best?: PersonalBest; coins?: number; looks: Looks };
export const syncAllTime = async (group: Group, uid: string): Promise<SyncNews | undefined> => {
    if (!uid || !group?.id) return;
    try {
        const news = await runTransaction(db, async (tx) => {
            const snap = await tx.get(profileRef(uid));
            const prev = snap.exists() ? (snap.data() as Profile) : null;
            const { profile, best, coins } = nextProfileWithNews(prev, group, uid);
            if (profile) tx.set(profileRef(uid), profile);
            return { best, coins, looks: looksOf((profile ?? prev)?.wallet), wallet: (profile ?? prev)?.wallet };
        });
        // 🪙🎨 The server pays this game's coins (once) and tells the group
        // what I have on. Only asked when there's something to do, so it's
        // about one call per game.
        const w = walletOf(news.wallet);
        const res = group.lastResult;
        const unpaid = !!res?.key && res.rows.some((r) => r.id === uid) && !w.seen.includes(res.key);
        const looksOff = JSON.stringify(group.looks?.[uid] ?? {}) !== JSON.stringify(news.looks);
        if (unpaid || looksOff) {
            const r = await callServer<{ coins: number; looks: Looks }>('syncMe', { groupId: group.id });
            if (r.ok && r.data.coins > 0) return { best: news.best, coins: r.data.coins, looks: r.data.looks };
        }
        return { best: news.best, looks: news.looks };
    } catch (e) {
        if (__DEV__) console.warn('[profiles] sync failed (check the Firestore rule for /profiles)', e);
    }
};
const profileGroupRef = (groupId: string) => doc(db, 'groups', groupId);

export const getProfile = async (uid: string): Promise<Profile | null> => {
    const snap = await getDoc(profileRef(uid));
    return snap.exists() ? (snap.data() as Profile) : null;
};

// Empty name clears it (back to showing the latest username).
export const setRealName = async (uid: string, name: string): Promise<void> => {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 30);
    await setDoc(
        profileRef(uid),
        clean ? { uid, realName: clean, nameKey: nameKeyOf(clean) } : { uid, realName: '', nameKey: '' },
        { merge: true }
    );
};

// ── The All-time board ───────────────────────────────────────────────
export type AllTimeRow = {
    key: string;
    name: string;
    total: number;
    games: GamePoints;
    isMe: boolean;
    phones: number;
};

// Same real name usually means the same person on another phone, so those
// records share a row. But two people who have played in a game TOGETHER
// (one is in the other's circle) can't be one person, so they stay apart
// even with the same name.
export const mergeProfiles = (profiles: Profile[], myUid: string): AllTimeRow[] => {
    type Row = AllTimeRow & { uids: string[] };
    const rows: Row[] = [];
    const seen = new Set<string>();
    const metEachOther = (p: Profile, row: Row, byUid: Map<string, Profile>) =>
        row.uids.some((u) => !!p.circle?.[u] || !!byUid.get(u)?.circle?.[p.uid]);
    const byUid = new Map(profiles.filter((p) => p?.uid).map((p) => [p.uid, p]));
    for (const p of profiles) {
        if (!p?.uid || seen.has(p.uid) || p.movedTo) continue; // moved records live on under their new phone
        seen.add(p.uid);
        const name = p.nameKey ? `name:${p.nameKey}` : null;
        let row = name ? rows.find((r) => r.key.split('#')[0] === name && !metEachOther(p, r, byUid)) : undefined;
        if (!row) {
            const twins = name ? rows.filter((r) => r.key.split('#')[0] === name).length : 0;
            row = {
                key: name ? (twins ? `${name}#${twins + 1}` : name) : `uid:${p.uid}`,
                name: p.realName || p.lastName || 'Player',
                total: 0,
                games: {},
                isMe: false,
                phones: 0,
                uids: [],
            };
            rows.push(row);
        }
        row.total += p.total ?? 0;
        for (const [g, v] of Object.entries(p.games ?? {})) {
            row.games[g as GameType] = (row.games[g as GameType] ?? 0) + (v ?? 0);
        }
        row.phones += 1;
        row.uids.push(p.uid);
        if (p.uid === myUid) row.isMe = true;
    }
    return rows
        .map(({ uids: _uids, ...r }) => r)
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
};

const chunks = <T,>(arr: T[], n: number): T[][] => {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
};

// Me + everyone I've played with: nobody else. (It used to add every phone
// in the app with the same name as someone here, which pulled strangers'
// points in. Moving records to a new phone is what player tags are for.)
export const loadAllTime = async (myUid: string): Promise<AllTimeRow[]> => {
    const col = collection(db, 'profiles');
    const me = await getProfile(myUid);
    const ids = [myUid, ...Object.keys(me?.circle ?? {})];
    const found: Profile[] = [];
    for (const part of chunks(ids, 30)) {
        const snap = await getDocs(query(col, where(documentId(), 'in', part)));
        snap.forEach((d) => found.push(d.data() as Profile));
    }
    return mergeProfiles(found, myUid);
};
