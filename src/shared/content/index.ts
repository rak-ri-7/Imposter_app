// src/shared/content/index.ts
// 🌐 Online question bank: keeps the games' questions fresh without an app
// update, and never needs the internet to play.
//
//   1. On start-up, packs saved on this phone earlier are applied straight
//      away (no waiting, works offline).
//   2. Then, quietly, a small manifest is fetched from Firebase Hosting. Any
//      pack that's newer is downloaded, checked item by item (anything
//      broken is dropped), applied, and saved for next time.
//   3. No internet, a slow network or a broken file? The phone keeps what
//      it already had: the last saved packs, or just the built-in bank.
//
// Multiplayer stays in step even when phones hold different packs: the host
// picks each question and its full text travels in the game itself.
//
// Publishing new content: edit the files in content/ and run
// `npm run content:publish` (see content/README.md).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { INVITE_HOST } from '../config/invite';
import { CHECKS, PACK_NAMES, type PackName, type PackOf } from './packs';
import { applyQuizPack } from '../quiz';
import { applyMtfPack } from '../../games/match-the-following/data/remote';
import { applyTimerPack } from '../../games/stop-the-timer/data/questions';
import { applyImposterPack } from '../../games/imposter/data/remote';
import { applyBombPack } from '../../games/pass-the-bomb/data/remote';

export const CONTENT_URL = `https://${INVITE_HOST}/content/`;
export const CONTENT_SCHEMA = 1;
const FETCH_TIMEOUT_MS = 8000;
const MAX_PACK_BYTES = 4_000_000;
const storageKey = (name: PackName) => `content:${name}`;

export type Manifest = { schema: number; packs: Partial<Record<PackName, { version: string; file: string }>> };
type Saved = { version: string; pack: unknown };

const APPLY: { [K in PackName]: (p: PackOf[K]) => void } = {
    quiz: applyQuizPack,
    mtf: applyMtfPack,
    timer: applyTimerPack,
    imposter: applyImposterPack,
    bomb: applyBombPack,
};

// What's in use on this phone right now, by pack (for a debug screen).
const inUse: Partial<Record<PackName, string>> = {};
export const contentVersions = (): Partial<Record<PackName, string>> => ({ ...inUse });

const apply = <K extends PackName>(name: K, raw: unknown, version: string): boolean => {
    try {
        const { pack, problems } = CHECKS[name](raw);
        if (__DEV__ && problems.length) console.warn(`[content] ${name} ${version}: ${problems.length} item(s) skipped`, problems.slice(0, 5));
        (APPLY[name] as (p: PackOf[K]) => void)(pack as PackOf[K]);
        inUse[name] = version;
        return true;
    } catch (e) {
        if (__DEV__) console.warn(`[content] ${name}: could not apply`, e);
        return false;
    }
};

const fetchJson = async (url: string): Promise<unknown> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (text.length > MAX_PACK_BYTES) throw new Error('too big');
        return JSON.parse(text);
    } finally {
        clearTimeout(timer);
    }
};

const isManifest = (m: unknown): m is Manifest =>
    !!m && typeof m === 'object' && (m as Manifest).schema === CONTENT_SCHEMA && typeof (m as Manifest).packs === 'object';

let started = false;

// Call once when the app starts. Never throws; never blocks the app.
export const startContentSync = async (): Promise<void> => {
    if (started) return;
    started = true;

    // 1 · What this phone saved last time.
    const saved: Partial<Record<PackName, Saved>> = {};
    for (const name of PACK_NAMES) {
        try {
            const raw = await AsyncStorage.getItem(storageKey(name));
            if (!raw) continue;
            const s = JSON.parse(raw) as Saved;
            if (s && typeof s.version === 'string' && apply(name, s.pack, s.version)) saved[name] = s;
        } catch {
            // a corrupt save is simply ignored
        }
    }

    // 2 · Anything newer online.
    let manifest: unknown;
    try {
        manifest = await fetchJson(`${CONTENT_URL}manifest.json?t=${Date.now()}`);
    } catch {
        return; // offline or the site is unreachable: keep what we have
    }
    if (!isManifest(manifest)) return;

    for (const name of PACK_NAMES) {
        const entry = manifest.packs[name];
        // A pack taken out of the manifest is withdrawn: forget the saved
        // copy and go back to the built-in bank.
        if (!entry) {
            if (saved[name]) {
                apply(name, {}, 'built-in');
                delete inUse[name];
                try {
                    await AsyncStorage.removeItem(storageKey(name));
                } catch {
                    // the next start retries
                }
            }
            continue;
        }
        if (typeof entry.version !== 'string' || typeof entry.file !== 'string') continue;
        if (saved[name]?.version === entry.version) continue;
        if (!/^[a-z]+-[0-9A-Za-z-]+\.json$/.test(entry.file)) continue; // only files from our own folder
        try {
            const data = await fetchJson(CONTENT_URL + entry.file);
            const { pack } = CHECKS[name](data);
            if (apply(name, pack, entry.version)) {
                await AsyncStorage.setItem(storageKey(name), JSON.stringify({ version: entry.version, pack } satisfies Saved));
            }
        } catch {
            // this pack failed to download: the next app start tries again
        }
    }
};
