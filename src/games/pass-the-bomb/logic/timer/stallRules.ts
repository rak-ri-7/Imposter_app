// ── ANTI-STALL RULES ──────────────────────────────────────────────────
// Holding the bomb until the last second used to be the smart play (the
// receiver got blown up). The host picks one of two rules before the game:
//
//  ⚡ Pass Speed: a quick pass pays Fuse Points and builds a combo; every
//     second past the free window costs FP. Quick passes are flagged in
//     the replay, so a pass made without doing the prompt can be called out.
//  🔥 Heat Meter: your heat fills while you hold and only cools slowly
//     while you don't. Hit 100% and the bomb blows in your hands.
//
// Pure maths only; game.ts applies it.

export type StallRule = 'speed' | 'heat';

export const STALL_RULES: Record<StallRule, { emoji: string; name: string; short: string; how: string }> = {
    speed: {
        emoji: '⚡',
        name: 'Pass Speed',
        short: 'Quick passes pay, slow ones cost',
        how: 'Every card comes with task time (5, 8 or 12 seconds, by how long it fairly takes). Pass inside it: +3 FP, +1 more for every quick pass in a row (up to +7), and +1 for finishing a long card in half the time. Hold past it and every extra second costs 2 FP. Faked a prompt to pass quick? The replay shows every ⚡ pass, so call it out.',
    },
    heat: {
        emoji: '🔥',
        name: 'Heat Meter',
        short: 'Hold too long and you overheat',
        how: 'Every card comes with task time (5, 8 or 12 seconds). Your heat only builds once that runs out (full after 15 seconds of stalling) and cools slowly while you don\'t hold it, all round. Hit 100% and you overheat: the bomb is stuck to you and you have to cut a wire, 50/50.',
    },
};

// ── ⚡ Pass Speed ──
export const SPEED_FREE_MS = 5000;     // default task time (each card brings its own)
export const SPEED_QUICK_FP = 3;       // a quick pass
export const SPEED_COMBO_MAX = 4;      // +1 per quick pass in a row, up to +4
export const SPEED_SLOW_FP_PER_S = 2;  // each whole second past the task time
export const SPEED_CLEAN_FP = 1;       // a medium/long card done in half its task time
export const SPEED_CLEAN_MIN_MS = 8000;

export type SpeedOutcome = { quick: boolean; fp: number; combo: number; clean?: boolean };

// What a pass after holding `heldMs` is worth. `combo` = quick passes in a
// row before this one (this round); `freeMs` = this card's task time.
// A slow pass can't take a player below 0.
export const speedOutcome = (heldMs: number, combo: number, fpNow: number, freeMs: number = SPEED_FREE_MS): SpeedOutcome => {
    const held = Number.isFinite(heldMs) ? Math.max(0, heldMs) : 0;
    if (held <= freeMs) {
        const next = combo + 1;
        const clean = freeMs >= SPEED_CLEAN_MIN_MS && held <= freeMs / 2;
        return {
            quick: true,
            fp: SPEED_QUICK_FP + Math.min(next - 1, SPEED_COMBO_MAX) + (clean ? SPEED_CLEAN_FP : 0),
            combo: next,
            ...(clean ? { clean: true } : {}),
        };
    }
    const over = Math.floor((held - freeMs) / 1000);
    const cost = Math.min(over * SPEED_SLOW_FP_PER_S, Math.max(0, fpNow));
    return { quick: false, fp: -cost, combo: 0 };
};

// The live cost/reward shown on the holder's phone while they hold.
export const speedPreview = (
    heldMs: number,
    combo: number,
    freeMs: number = SPEED_FREE_MS
): { quick: boolean; amount: number; msLeft: number; clean: boolean } => {
    const o = speedOutcome(heldMs, combo, Number.POSITIVE_INFINITY, freeMs);
    return { quick: o.quick, amount: o.fp, msLeft: Math.max(0, freeMs - heldMs), clean: !!o.clean };
};

// ── 🔥 Heat Meter ──
export const HEAT_MAX_MS = 15000;   // stalling (past the task time) to overheat from cold
export const HEAT_COOL_RATE = 0.25; // heat lost per ms away (1 s of heat per 4 s)

export type HeatStore = Record<string, { ms: number; at: number }>;

// A player's heat (in ms of holding) at `now`, after cooling since they let go.
export const heatAt = (store: HeatStore | undefined, playerId: string, now: number): number => {
    const h = store?.[playerId];
    if (!h) return 0;
    return Math.max(0, Math.min(HEAT_MAX_MS, h.ms - HEAT_COOL_RATE * Math.max(0, now - h.at)));
};

// Heat after holding for `heldMs` on top of `base`. Nothing builds during
// the card's task time (`graceMs`).
export const heatAfterHold = (base: number, heldMs: number, graceMs: number = 0): number =>
    Math.max(0, Math.min(HEAT_MAX_MS, base + Math.max(0, heldMs - graceMs)));

export const heatPct = (ms: number): number => Math.round((Math.max(0, Math.min(HEAT_MAX_MS, ms)) / HEAT_MAX_MS) * 100);
