// src/games/cot-live/art.ts
// The painted art for the live Court of Thieves: the house (floor, walls and
// props composed from the Gemini pieces, 960 layout units across) and the
// pawn sprites baked from the white parts, one per look. Pawn sprites face
// down (+y); the mitten is drawn twice so hands can reach out when busy.

/* eslint-disable @typescript-eslint/no-require-imports */
import type { HatStyle } from './sim/protocol';

export const MAP = require('../../../assets/cot-live/map.jpg');
export const PAWNS = [
    require('../../../assets/cot-live/pawn-0.png'),
    require('../../../assets/cot-live/pawn-1.png'),
    require('../../../assets/cot-live/pawn-2.png'),
    require('../../../assets/cot-live/pawn-3.png'),
    require('../../../assets/cot-live/pawn-4.png'),
    require('../../../assets/cot-live/pawn-5.png'),
    require('../../../assets/cot-live/pawn-6.png'),
    require('../../../assets/cot-live/pawn-7.png'),
];
export const GREY: Record<HatStyle, unknown> = {
    beanie: require('../../../assets/cot-live/pawn-grey-beanie.png'),
    cap: require('../../../assets/cot-live/pawn-grey-cap.png'),
    bowler: require('../../../assets/cot-live/pawn-grey-bowler.png'),
    hood: require('../../../assets/cot-live/pawn-grey-hood.png'),
    beret: require('../../../assets/cot-live/pawn-grey-beret.png'),
    tophat: require('../../../assets/cot-live/pawn-grey-tophat.png'),
};
export const MITTEN = require('../../../assets/cot-live/mitten.png');

// Sprite geometry, in layout units: the sprite is SPRITE across, and the hat
// (the pawn's centre) sits HEAD_Y down from its top edge.
export const SPRITE = 42;
export const HEAD_Y = (128 / 300) * SPRITE;
