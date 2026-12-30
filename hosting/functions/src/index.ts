// 🪙 Cloud Functions for What Game Are We Playing Today?
// Coins and items are decided here, never on a phone (see ops.ts).
//
// Deploy from the hosting folder:   firebase deploy --only functions
// (the first time: cd functions && npm install).
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type DocumentReference } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { setGlobalOptions } from 'firebase-functions/v2';
import { FUNCTIONS_REGION } from '../../../src/shared/firebase/region';
import * as ops from './ops';

initializeApp();
const fs = getFirestore();
setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 20, memory: '256MiB' });

// Firestore behind the small Db interface ops.ts is written against.
const swap = (fields: ops.Fields): ops.Fields => {
    const out: ops.Fields = {};
    for (const [k, v] of Object.entries(fields)) out[k] = v === ops.DELETE ? FieldValue.delete() : v;
    return out;
};
const db: ops.Db = {
    now: () => Date.now(),
    run: (fn) =>
        fs.runTransaction((t) =>
            fn({
                get: async (path) => {
                    const s = await t.get(fs.doc(path) as DocumentReference);
                    return s.exists ? (s.data() as ops.Fields) : null;
                },
                set: (path, data) => void t.set(fs.doc(path), swap(data)),
                update: (path, fields) => void t.update(fs.doc(path), swap(fields)),
            }),
        ),
};

// A callable: signed-in phones only; a refusal comes back as a message
// the app can show.
const call = <T>(fn: (uid: string, data: Record<string, unknown>) => Promise<T>) =>
    onCall(async (req: CallableRequest<Record<string, unknown>>) => {
        const uid = req.auth?.uid;
        if (!uid) throw new HttpsError('unauthenticated', 'Open the app again and retry.');
        try {
            return await fn(uid, req.data ?? {});
        } catch (e) {
            if (e instanceof ops.Refused) throw new HttpsError('failed-precondition', e.message);
            console.error(e);
            throw new HttpsError('internal', 'Something went wrong. Try again.');
        }
    });

const newId = () => `gb${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const syncMe = call((uid, d) => ops.syncMe(db, uid, d.groupId));
export const buyItem = call((uid, d) => ops.buyItem(db, uid, d.itemId, d.groupId));
export const equipItem = call((uid, d) => ops.equipItem(db, uid, d.itemId, d.groupId));
export const startGroupBuy = call((uid, d) => ops.startGroupBuy(db, uid, d.groupId, d.itemId, newId()));
export const chipInGroupBuy = call((uid, d) => ops.chipInGroupBuy(db, uid, d.groupId, d.buyId));
export const cancelGroupBuy = call((uid, d) => ops.cancelGroupBuy(db, uid, d.groupId, d.buyId));
export const claimTagWallet = call((uid, d) => ops.claimTagWallet(db, uid, d.tagId));

// ⏰ Every hour: end group buys that ran out of time, and refund everyone.
export const expireGroupBuys = onSchedule({ schedule: 'every 60 minutes', timeoutSeconds: 120 }, async () => {
    const late = await fs.collection('groups').where('groupBuy.until', '<', Date.now()).limit(200).get();
    for (const d of late.docs) {
        const buyId = (d.get('groupBuy') as { id?: string } | undefined)?.id;
        if (buyId) await ops.cancelGroupBuy(db, null, d.id, buyId).catch((e) => console.error('expire', d.id, e));
    }
    if (late.size) console.log(`ended ${late.size} group buys`);
});
