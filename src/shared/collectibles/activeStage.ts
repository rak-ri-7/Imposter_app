// 👥 The winner's stage the current group has switched on (shop → Group
// items). Set by GroupItemsLayer from the group it's watching; read by the
// winner podium, which every game's end screen shows without a group.
import { useSyncExternalStore } from 'react';

let stage = 'classic';
const subs = new Set<() => void>();
export const setActiveStage = (skin: string) => {
    if (skin === stage) return;
    stage = skin;
    subs.forEach((f) => f());
};
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const useActiveStage = () => useSyncExternalStore(subscribe, () => stage, () => stage);
