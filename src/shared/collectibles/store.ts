// 🛍️ Buying and wearing collectibles, through the server.
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import type { Profile } from '../firebase/profiles';
import { callServer } from '../firebase/server';
import { walletOf, type BuyResult, type Wallet } from './wallet';

const profileRef = (uid: string) => doc(db, 'profiles', uid);

export const listenWallet = (uid: string, cb: (w: Wallet) => void): (() => void) =>
    onSnapshot(
        profileRef(uid),
        (s) => cb(walletOf(s.exists() ? (s.data() as Profile).wallet : undefined)),
        () => cb(walletOf(undefined))
    );

// Buying and wearing are done by the server (phones can't write wallets);
// it also tells the group you're in what you have on.
const change = async (name: 'buyItem' | 'equipItem', itemId: string, groupId?: string): Promise<BuyResult> => {
    const r = await callServer<{ wallet: Wallet }>(name, { itemId, groupId });
    return r.ok ? { ok: true, wallet: walletOf(r.data.wallet) } : r;
};

export const buyItem = (_uid: string, itemId: string, groupId?: string) => change('buyItem', itemId, groupId);
export const equipItem = (_uid: string, itemId: string, groupId?: string) => change('equipItem', itemId, groupId);
