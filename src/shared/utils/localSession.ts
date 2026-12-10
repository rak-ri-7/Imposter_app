import AsyncStorage from '@react-native-async-storage/async-storage';

const LOCAL_SESSION_KEY = 'localPartySession';

export type LocalPlayer = {
    name: string;
    score: number;
};

export type LocalSession = {
    players: LocalPlayer[];
};

export const saveLocalSession = async (session: LocalSession): Promise<void> => {
    await AsyncStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
};

export const getLocalSession = async (): Promise<LocalSession | null> => {
    const data = await AsyncStorage.getItem(LOCAL_SESSION_KEY);
    if (!data) return null;
    return JSON.parse(data);
};

export const updateLocalScores = async (
    pointsMap: Record<string, number>
): Promise<void> => {
    const session = await getLocalSession();
    if (!session) return;
    const updatedPlayers = session.players.map((p) => ({
        ...p,
        score: p.score + (pointsMap[p.name] || 0),
    }));
    await saveLocalSession({ players: updatedPlayers });
};

export const clearLocalSession = async (): Promise<void> => {
    await AsyncStorage.removeItem(LOCAL_SESSION_KEY);
};
// 📇 Everyone who has played Quick Play on this phone, so their names can be
// tapped instead of typed (and "Rak" stays "Rak"). A player taken off the
// list keeps their points here, and gets them back when they're added again.
const ROSTER_KEY = 'localRoster';
export type RosterEntry = { name: string; score: number; lastAt: number };

export const getRoster = async (): Promise<RosterEntry[]> => {
    try {
        const raw = await AsyncStorage.getItem(ROSTER_KEY);
        return raw ? (JSON.parse(raw) as RosterEntry[]) : [];
    } catch {
        return [];
    }
};

/** Remembers these players (with their points), newest first, max 30. */
export const rememberPlayers = async (players: LocalPlayer[]): Promise<void> => {
    const now = Date.now();
    const old = await getRoster();
    const byName = new Map(old.map((r) => [r.name.toLowerCase(), r]));
    for (const p of players) byName.set(p.name.toLowerCase(), { name: p.name, score: p.score, lastAt: now });
    const list = [...byName.values()].sort((a, b) => b.lastAt - a.lastAt).slice(0, 30);
    await AsyncStorage.setItem(ROSTER_KEY, JSON.stringify(list));
};

/** A roster name this one is probably a typo of ("Rakk" → "Rak"), if any. */
export const closeName = (typed: string, names: string[]): string | null => {
    const t = typed.trim().toLowerCase();
    if (t.length < 2) return null;
    let best: string | null = null;
    for (const n of names) {
        const m = n.toLowerCase();
        if (m === t) return null; // exactly a regular
        if (editDistance(t, m) <= (Math.min(t.length, m.length) <= 4 ? 1 : 2)) best = best ?? n;
    }
    return best;
};
const editDistance = (a: string, b: string): number => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++)
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
};
