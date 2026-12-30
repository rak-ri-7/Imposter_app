// ☁️ Calling the Cloud Functions (hosting/functions). Coins and items are
// decided on the server; the app asks, and shows the answer.
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './config';
import { FUNCTIONS_REGION } from './region';

const fns = getFunctions(app, FUNCTIONS_REGION);

export type ServerResult<T> = { ok: true; data: T } | { ok: false; reason: string };

export const callServer = async <T>(name: string, data: Record<string, unknown>): Promise<ServerResult<T>> => {
    try {
        const r = await httpsCallable(fns, name, { timeout: 20_000 })(data);
        return { ok: true, data: r.data as T };
    } catch (e) {
        const err = e as { code?: string; message?: string };
        // A refusal from the server (not enough coins, already over…) is
        // written for players; anything else is a connection problem.
        if (err.code?.endsWith('failed-precondition') && err.message) return { ok: false, reason: err.message };
        if (__DEV__) console.warn(`[server] ${name} failed`, e);
        return { ok: false, reason: 'Network trouble. Try again.' };
    }
};
