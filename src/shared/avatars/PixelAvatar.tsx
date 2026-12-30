// src/shared/avatars/PixelAvatar.tsx
// Draws one pixel avatar (see sprites.ts) at any size, sharp-edged, on its
// rounded coloured tile. Pass the player's saved avatar id and their id: a
// player who never picked one still gets a steady avatar of their own.
import { memo, useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { avatarById, fallbackAvatar, type Sprite } from "./sprites";
import type { EditionSprite, TileKind } from "./editions";

type Props = {
    avatar?: string | null;
    playerId?: string;
    size?: number;
    dim?: boolean;      // greyed out (taken by someone else, or offline)
    tile?: boolean;     // draw the coloured tile behind (default true)
};

// Merge each row's same-coloured neighbours into one rectangle: 14 × 14
// cells become ~60 rectangles instead of ~150.
const runs = (s: Sprite) => {
    const out: { x: number; y: number; w: number; c: string }[] = [];
    s.grid.forEach((row, y) => {
        let x = 0;
        while (x < row.length) {
            const c = row[x];
            let w = 1;
            while (c && row[x + w] === c) w++;
            if (c) out.push({ x, y, w, c });
            x += w;
        }
    });
    return out;
};

const cache = new Map<string, ReturnType<typeof runs>>();
const runsOf = (s: Sprite) => {
    let r = cache.get(s.id);
    if (!r) cache.set(s.id, (r = runs(s)));
    return r;
};

// 🦸 A special edition's tile: drawn in the avatar's own 18 × 18 frame
// (the sprite's 14 cells plus a 2-cell border), behind the animal.
const RAYS = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const p = (d: number) => `${(7 + 12 * Math.cos(a + d)).toFixed(2)} ${(6 + 12 * Math.sin(a + d)).toFixed(2)}`;
    return `M7 6 L${p(-0.12)} L${p(0.12)} Z`;
});
const STAR = "M0 -1 L.25 -.25 1 0 .25 .25 0 1 -.25 .25 -1 0 -.25 -.25Z";
const TileArt = memo(function TileArt({ kind }: { kind: TileKind }) {
    if (kind === "burst")
        return <G>{RAYS.map((d, i) => <Path key={i} d={d} fill="#FFD23F" opacity={0.55} />)}</G>;
    if (kind === "ghost")
        return (
            <G>
                {[[-1, 0], [1.5, -1.2], [13, 0.5], [14.5, 3], [12.5, 13.5], [-1.2, 12], [0.5, 14.5]].map(([x, y], i) => (
                    <Circle key={i} cx={x} cy={y} r={0.22} fill="#C9D6FF" opacity={0.8} />
                ))}
                <Circle cx={13} cy={-0.6} r={1.4} fill="#E8EDFF" opacity={0.25} />
            </G>
        );
    if (kind === "grave")
        return (
            <G>
                <Circle cx={12.6} cy={0.2} r={1.6} fill="#E8F59A" opacity={0.55} />
                <Rect x={-2} y={13} width={18} height={3} fill="#162619" />
            </G>
        );
    return (
        <G>
            <Circle cx={7} cy={7} r={9} fill="#FFD54A" opacity={0.22} />
            {[[-0.8, 0, 1], [14.6, 1.5, 0.8], [13.8, 13.2, 1], [-1, 13.5, 0.7], [14.8, 8, 0.6]].map(([x, y, s], i) => (
                <Path key={i} d={STAR} fill="#FFF3B0" transform={`translate(${x} ${y}) scale(${s})`} />
            ))}
        </G>
    );
});

function PixelAvatar({ avatar, playerId = "", size = 40, dim = false, tile = true }: Props) {
    const sprite = avatarById(avatar) ?? fallbackAvatar(playerId);
    const rects = useMemo(() => runsOf(sprite), [sprite.id]);
    const special = (sprite as Partial<EditionSprite>).tile ? (sprite as EditionSprite) : null;
    const n = sprite.grid.length;
    const pad = tile ? 2 : 0; // a little breathing room inside the tile
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: Math.round(size * 0.24),
                backgroundColor: tile ? sprite.bg : "transparent",
                opacity: dim ? 0.35 : 1,
                overflow: "hidden",
            }}
        >
            <Svg width={size} height={size} viewBox={`${-pad} ${-pad} ${n + pad * 2} ${n + pad * 2}`}>
                {tile && special?.tile && <TileArt kind={special.tile} />}
                <G opacity={special?.alpha ?? 1}>
                    {rects.map((r, i) => (
                        // a hair wider so no seams show between neighbours
                        <Rect key={i} x={r.x} y={r.y} width={r.w + 0.02} height={1.02} fill={r.c} />
                    ))}
                </G>
            </Svg>
        </View>
    );
}

export default memo(PixelAvatar);
