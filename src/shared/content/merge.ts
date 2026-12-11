// src/shared/content/merge.ts
// (Its own file so game data modules can use it without importing the pack checks.)

// Builds a game's bank: built-in items, minus retired ones, with fixes
// (same id) swapped in place, and new ones added at the end.
export const mergeById = <T>(builtin: readonly T[], add: readonly T[], retire: readonly string[], key: (t: T) => string): T[] => {
    const gone = new Set(retire);
    const byKey = new Map(add.map((t) => [key(t), t]));
    const merged = builtin.filter((t) => !gone.has(key(t))).map((t) => byKey.get(key(t)) ?? t);
    const have = new Set(merged.map(key));
    for (const t of add) if (!have.has(key(t)) && !gone.has(key(t))) merged.push(t);
    return merged;
};
