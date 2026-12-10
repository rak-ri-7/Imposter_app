// 🏆 Records in Firestore: crews (crews/{id}) and player tags (tags/{hash}).
// The rules for both live in hosting/firestore.rules. The logic is in
// ./logic.ts; personal records ride on profiles/{uid} (firebase/profiles.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    onSnapshot,
    query,
    runTransaction,
    updateDoc,
    where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import type { GameResult, GameResultRow, GameType, Group } from '../types';
import { applyToCrew, cleanTag, makeTag, mergeRecords, MIN_CREW, moveMember, newCrew, pickCrew, type Crew } from './logic';
import { sha256Hex } from './sha256';
import type { Profile } from '../firebase/profiles';

const crewRef = (id: string) => doc(db, 'crews', id);

// ── Writing a result (each game's finish step) ───────────────────────
/** The group fields to add to a game's finish update: its result, once. */
export const resultFields = (
    game: GameType,
    rows: GameResultRow[],
    players: { id: string; name: string }[],
    awards?: Record<string, string | undefined>
): Record<string, unknown> => {
    if (rows.length === 0) return {};
    const names = Object.fromEntries(players.filter((p) => rows.some((r) => r.id === p.id)).map((p) => [p.id, p.name]));
    const cleanAwards = Object.fromEntries(Object.entries(awards ?? {}).filter((e): e is [string, string] => !!e[1]));
    const res: GameResult = {
        key: `${game}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
        game,
        at: Date.now(),
        rows,
        names,
        ...(Object.keys(cleanAwards).length ? { awards: cleanAwards } : {}),
    };
    return { lastResult: res };
};

// ── 👥 Crews ────────────────────────────────────────────────────────
export const listenCrew = (id: string, cb: (c: Crew | null) => void) =>
    onSnapshot(crewRef(id), (s) => cb(s.exists() ? (s.data() as Crew) : null), () => cb(null));

/** The crew these players are, if any (3+ in common, most of the table). */
export const findCrew = async (uids: string[]): Promise<Crew | null> => {
    if (uids.length < MIN_CREW) return null;
    const snap = await getDocs(query(collection(db, 'crews'), where('members', 'array-contains-any', uids.slice(0, 30)), limit(20)));
    return pickCrew(snap.docs.map((d) => d.data() as Crew), uids);
};

/** Host: point the group at its crew when the table matches one. */
export const matchGroupCrew = async (group: Group): Promise<void> => {
    const uids = group.players.map((p) => p.id);
    if (uids.length < MIN_CREW) return;
    const crew = await findCrew(uids);
    if (crew && crew.id !== group.crewId) await updateDoc(doc(db, 'groups', group.id), { crewId: crew.id });
};

/** Host: fold the last result into the crew (making one if needed), once. */
export const processResult = async (group: Group): Promise<void> => {
    const res = group.lastResult;
    if (!res || res.crewDone) return;
    const players = res.rows.map((r) => r.id);
    // Find the crew outside the transaction (queries can't run inside one)
    let crewId = group.crewId ?? null;
    if (!crewId && players.length >= MIN_CREW) crewId = (await findCrew(players))?.id ?? null;
    if (!crewId && players.length >= MIN_CREW) crewId = doc(collection(db, 'crews')).id;
    const groupRef = doc(db, 'groups', group.id);
    await runTransaction(db, async (tx) => {
        const g = await tx.get(groupRef);
        if (!g.exists()) return;
        const cur = (g.data() as Group).lastResult;
        if (!cur || cur.key !== res.key || cur.crewDone) return;
        if (!crewId) {
            tx.update(groupRef, { 'lastResult.crewDone': true });
            return;
        }
        const cs = await tx.get(crewRef(crewId));
        const crew = cs.exists() ? (cs.data() as Crew) : newCrew(crewId, res.at);
        const out = applyToCrew(crew, res);
        if (out) tx.set(crewRef(crewId), out.crew);
        tx.update(groupRef, {
            'lastResult.crewDone': true,
            crewId,
            ...(out?.news ? { recordNews: out.news } : {}),
        });
    });
};

/** Host: rename the crew (max 30 characters). */
export const renameCrew = async (id: string, name: string): Promise<void> => {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 30);
    if (clean) await updateDoc(crewRef(id), { name: clean, named: true });
};

// ── 🏷️ Player tags ─────────────────────────────────────────────────
// The tag lives only on the player's phone (and wherever they saved it).
// Firestore holds tags/{sha256(tag)} = { uid }: a doc you can only fetch if
// you already know the tag (listing is blocked in the rules).
const TAG_KEY = 'playerTag';
const tagId = (tag: string) => sha256Hex(`wgawpt-tag:${tag}`);
const tagRef = (tag: string) => doc(db, 'tags', tagId(tag));

/** This phone's tag, made the first time it's asked for. */
export const myTag = async (uid: string): Promise<string> => {
    const saved = await AsyncStorage.getItem(TAG_KEY);
    if (saved) {
        const [tag, owner] = saved.split('|');
        if (owner === uid && tag) return tag;
    }
    const tag = makeTag();
    await runTransaction(db, async (tx) => {
        const t = await tx.get(tagRef(tag));
        if (t.exists()) throw new Error('tag clash');
        tx.set(tagRef(tag), { uid, createdAt: Date.now() });
    });
    await AsyncStorage.setItem(TAG_KEY, `${tag}|${uid}`);
    return tag;
};

export type TagLookup = { uid: string; profile: Profile | null } | null;
/** Who a typed tag belongs to (null: no such tag). */
export const lookupTag = async (raw: string): Promise<TagLookup> => {
    const tag = cleanTag(raw);
    if (!tag) return null;
    const t = await getDoc(tagRef(tag));
    if (!t.exists()) return null;
    const uid = (t.data() as { uid: string }).uid;
    const p = await getDoc(doc(db, 'profiles', uid));
    return { uid, profile: p.exists() ? (p.data() as Profile) : null };
};

const addPts = (a: Record<string, number> = {}, b: Record<string, number> = {}) => {
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + (v ?? 0);
    return out;
};

/** Bring the tag's records onto this phone: merged into my profile, the old
 *  record marked as moved, the tag now pointing here, and every crew that
 *  knew the old phone updated. */
export const claimTag = async (raw: string, myUid: string): Promise<'ok' | 'missing' | 'mine'> => {
    const tag = cleanTag(raw);
    if (!tag) return 'missing';
    const ref = tagRef(tag);
    let oldUid = '';
    const result = await runTransaction(db, async (tx) => {
        const t = await tx.get(ref);
        if (!t.exists()) return 'missing' as const;
        oldUid = (t.data() as { uid: string }).uid;
        if (oldUid === myUid) return 'mine' as const;
        const oldRef = doc(db, 'profiles', oldUid);
        const myRef = doc(db, 'profiles', myUid);
        const [os, ms] = [await tx.get(oldRef), await tx.get(myRef)];
        const old = os.exists() ? (os.data() as Profile) : null;
        const mine = ms.exists() ? (ms.data() as Profile) : null;
        const merged: Profile = {
            uid: myUid,
            realName: mine?.realName || old?.realName || '',
            nameKey: mine?.nameKey || old?.nameKey || '',
            lastName: mine?.lastName ?? old?.lastName,
            total: (old?.total ?? 0) + (mine?.total ?? 0),
            games: addPts(old?.games as Record<string, number>, mine?.games as Record<string, number>),
            synced: { ...(old?.synced ?? {}), ...(mine?.synced ?? {}) },
            circle: { ...(old?.circle ?? {}), ...(mine?.circle ?? {}) },
            records: mergeRecords(old?.records ?? {}, mine?.records ?? {}),
            updatedAt: Date.now(),
        };
        delete merged.circle[myUid];
        delete merged.circle[oldUid];
        tx.update(ref, { uid: myUid, prev: oldUid, movedAt: Date.now() });
        tx.set(myRef, merged);
        if (old) tx.update(oldRef, { movedTo: myUid, claim: tagId(tag), total: 0, games: {}, records: {}, updatedAt: Date.now() });
        return 'ok' as const;
    });
    if (result !== 'ok') return result;
    await AsyncStorage.setItem(TAG_KEY, `${tag}|${myUid}`);
    // Crews that knew the old phone now know this one
    try {
        const snap = await getDocs(query(collection(db, 'crews'), where('members', 'array-contains', oldUid), limit(30)));
        for (const d of snap.docs) {
            await runTransaction(db, async (tx) => {
                const s = await tx.get(d.ref);
                if (s.exists()) tx.set(d.ref, moveMember(s.data() as Crew, oldUid, myUid));
            });
        }
    } catch (e) {
        if (__DEV__) console.warn('[records] moving crews failed', e);
    }
    return 'ok';
};
