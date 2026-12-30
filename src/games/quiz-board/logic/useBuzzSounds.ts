// 🔔 Buzzer sounds: in buzzer mode, every phone plays a buzz the moment
// someone buzzes in, in that player's own buzzer sound (from the shop; the
// classic game-show buzzer if they haven't got one). Buzzes already there
// when this phone arrives (a rejoin) stay quiet.
import { useEffect, useRef } from 'react';
import type { Group, QuizBoardGameState } from '../../../shared/types';
import { playSound, type SoundKey } from '../../../shared/sounds/soundManager';
import { BUZZERS } from '../../../shared/collectibles/catalog';

export const buzzSoundOf = (skin: string | undefined): SoundKey =>
    `buzz-${BUZZERS.includes(skin as never) ? skin : 'classic'}` as SoundKey;

export const useBuzzSounds = (group: Group | null, gs: QuizBoardGameState | null) => {
    const heard = useRef<{ q: string; ids: Set<string> } | null>(null);
    const looks = useRef(group?.looks);
    looks.current = group?.looks;
    const q = gs?.current ? `${gs.current.tileIndex}:${gs.current.questionId}` : '';
    const ids = Object.keys(gs?.buzzes ?? {});
    const key = `${q}|${ids.join(',')}`;
    useEffect(() => {
        if (!gs || gs.mode !== 'buzzer' || !q) return;
        if (!heard.current) {
            // Just arrived (or rejoined): what's already in is old news.
            heard.current = { q, ids: new Set(ids) };
            return;
        }
        if (heard.current.q !== q) {
            // A new question while we were here: its buzzes are all fresh.
            heard.current = { q, ids: new Set(gs.phase === 'question' ? [] : ids) };
            if (gs.phase !== 'question') return;
        }
        for (const id of ids) {
            if (heard.current.ids.has(id)) continue;
            heard.current.ids.add(id);
            playSound(buzzSoundOf(looks.current?.[id]?.buzzer));
        }
    }, [key]);
};
