// 🎉 Artwork for win celebrations and podium poses, as SVG text (SvgXml):
// the shop's still pictures, and the props the animations move around.
// The same drawings as the shop mockups.

// A tiny steady random, so every phone draws the same confetti.
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const svg = (w: number, h: number, body: string) => `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const deg = (a: number) => a;

const confettiBits = (n: number, w: number, h: number, seed = 7) => {
    const r = rand(seed);
    const cols = ['#FF5CC8', '#5CE1FF', '#FFE45C', '#7EE2A8', '#FF8A3D', '#B98AFF'];
    let s = '';
    for (let i = 0; i < n; i++) {
        const x = r() * w, y = r() * h, c = cols[Math.floor(r() * cols.length)], rot = r() * 90;
        s += i % 3 === 0
            ? `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="2.6" fill="${c}"/>`
            : `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${[4, 6, 8][i % 3]}" height="3.5" rx="1" fill="${c}" transform="rotate(${deg(rot).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
    }
    return s;
};

export const BURST = (color: string) => {
    let s = '';
    for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const p = (d: number) => `${(50 + Math.cos(a) * d).toFixed(1)} ${(50 + Math.sin(a) * d).toFixed(1)}`;
        s += `<path d="M${p(10)} L${p(40)}" stroke="${color}" stroke-width="4" stroke-linecap="round"/><circle cx="${(50 + Math.cos(a) * 46).toFixed(1)}" cy="${(50 + Math.sin(a) * 46).toFixed(1)}" r="3" fill="${color}"/>`;
    }
    return svg(100, 100, s);
};

export const TRUMPET = svg(80, 50, `<g transform="translate(30 25)"><path d="M0 -6 L46 -22 L46 22 L0 6 Z" fill="#F5C542" stroke="#B8860B" stroke-width="2"/><rect x="-26" y="-4" width="28" height="8" rx="3" fill="#F5C542" stroke="#B8860B" stroke-width="2"/><circle cx="-14" cy="-8" r="3" fill="#B8860B"/><circle cx="-6" cy="-8" r="3" fill="#B8860B"/></g>`);
export const COIN_ART = svg(20, 20, `<circle cx="10" cy="10" r="9" fill="#F5C542" stroke="#B8860B" stroke-width="2"/><circle cx="10" cy="10" r="5" fill="none" stroke="#B8860B" stroke-width="1.5"/>`);
export const LANTERN = svg(40, 64, `<ellipse cx="20" cy="30" rx="18" ry="30" fill="#FFB347" opacity=".25"/><rect x="9" y="14" width="22" height="32" rx="9" fill="#FF8A3D"/><rect x="9" y="14" width="22" height="16" rx="8" fill="#FFE08A" opacity=".55"/><rect x="14" y="46" width="12" height="4" fill="#7A3A10"/>`);
export const DISCO_BALL = (() => {
    const r = rand(11);
    const cols = ['#FFFFFF', '#C9D2E3', '#9AA6BF', '#5CE1FF', '#FF5CC8'];
    let t = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x - 3.5) ** 2 + (y - 3.5) ** 2 < 16) t += `<rect x="${4 + x * 7}" y="${10 + y * 7}" width="6.4" height="6.4" fill="${cols[Math.floor(r() * cols.length)]}"/>`;
    return svg(64, 72, `<line x1="32" y1="0" x2="32" y2="10" stroke="#9AA6BF" stroke-width="2"/>${t}`);
})();
export const BEAMS = svg(200, 300, ['#FF5CC8', '#5CE1FF', '#FFE45C', '#9B7BFF'].map((c, i) => `<path d="M100 0 L${10 + i * 60 - 18} 300 L${10 + i * 60 + 18} 300 Z" fill="${c}" opacity=".28"/>`).join(''));
export const CROWN = svg(60, 30, `<path d="M4 26 L4 8 L16 16 L30 3 L44 16 L56 8 L56 26 Z" fill="#F5C542" stroke="#8A5A12" stroke-width="3"/><circle cx="30" cy="17" r="4" fill="#E74C3C"/>`);
export const TROPHY = svg(48, 52, `<path d="M10 4 L38 4 L35 24 Q24 32 13 24 Z" fill="#F5C542" stroke="#8A5A12" stroke-width="3"/><path d="M10 8 Q0 10 8 20 M38 8 Q48 10 40 20" fill="none" stroke="#8A5A12" stroke-width="3"/><rect x="21" y="28" width="6" height="10" fill="#C9961E"/><rect x="13" y="38" width="22" height="7" rx="1" fill="#8A5A12"/>`);
export const ARM = svg(24, 40, `<rect x="6" y="12" width="11" height="26" fill="#F08A3E" stroke="#2A1E1C" stroke-width="2.5"/><rect x="3" y="2" width="17" height="14" rx="4" fill="#FFF1DC" stroke="#2A1E1C" stroke-width="2.5"/>`);
export const FLEX_ARM = svg(44, 36, `<rect x="8" y="16" width="30" height="14" rx="5" fill="#F08A3E" stroke="#2A1E1C" stroke-width="2.5"/><ellipse cx="14" cy="12" rx="10" ry="9" fill="#F08A3E" stroke="#2A1E1C" stroke-width="2.5"/>`);
export const SPOTLIGHT = svg(200, 260, `<path d="M100 0 L20 260 L180 260 Z" fill="#FFF7C2" opacity=".22"/>`);

// ── The shop's still pictures (200 × 140) ──
export const CELEBRATION_STILL: Record<string, string> = {
    confetti: svg(200, 140, `<rect width="200" height="140" fill="#241B45"/>${confettiBits(60, 200, 140)}`),
    fanfare: (() => {
        const r = rand(3);
        let rain = '';
        for (let i = 0; i < 40; i++) rain += `<circle cx="${(r() * 200).toFixed(0)}" cy="${(r() * 140).toFixed(0)}" r="${[2, 3, 4][i % 3]}" fill="#FFE08A" opacity="${(0.5 + r() / 2).toFixed(2)}"/>`;
        const tr = (x: number, flip: boolean) => `<g transform="translate(${x} 78) scale(${flip ? -1 : 1} 1) rotate(-22)"><path d="M0 -6 L46 -22 L46 22 L0 6 Z" fill="#F5C542" stroke="#B8860B" stroke-width="2"/><rect x="-26" y="-4" width="28" height="8" rx="3" fill="#F5C542" stroke="#B8860B" stroke-width="2"/></g>`;
        return svg(200, 140, `<rect width="200" height="140" fill="#3A2606"/><circle cx="100" cy="70" r="60" fill="#FFD54A" opacity=".18"/>${rain}${tr(64, true)}${tr(136, false)}`);
    })(),
    fireworks: (() => {
        const r = rand(5);
        let stars = '';
        for (let i = 0; i < 30; i++) stars += `<circle cx="${(r() * 200).toFixed(0)}" cy="${(r() * 140).toFixed(0)}" r=".8" fill="#fff" opacity=".7"/>`;
        const b = (cx: number, cy: number, rr: number, c: string) => {
            let s = '';
            for (let i = 0; i < 16; i++) {
                const a = (i * Math.PI) / 8;
                s += `<line x1="${(cx + Math.cos(a) * rr * 0.25).toFixed(1)}" y1="${(cy + Math.sin(a) * rr * 0.25).toFixed(1)}" x2="${(cx + Math.cos(a) * rr).toFixed(1)}" y2="${(cy + Math.sin(a) * rr).toFixed(1)}" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
            }
            return s;
        };
        return svg(200, 140, `<rect width="200" height="140" fill="#0B0E2A"/>${stars}${b(60, 50, 30, '#FF5CC8')}${b(140, 40, 26, '#5CE1FF')}${b(105, 90, 22, '#FFE45C')}`);
    })(),
    disco: (() => {
        const r = rand(9);
        const cols = ['#FF5CC8', '#5CE1FF', '#FFE45C', '#9B7BFF', '#2A2545', '#2A2545'];
        let tiles = '';
        for (let x = 0; x < 200; x += 25) for (const y of [116, 129]) tiles += `<rect x="${x}" y="${y}" width="24" height="12" fill="${cols[Math.floor(r() * cols.length)]}" opacity=".8"/>`;
        const beams = [[20, '#FF5CC8'], [70, '#5CE1FF'], [130, '#FFE45C'], [185, '#9B7BFF']].map(([x, c]) => `<path d="M100 26 L${(x as number) - 14} 140 L${(x as number) + 14} 140 Z" fill="${c}" opacity=".28"/>`).join('');
        return svg(200, 140, `<rect width="200" height="140" fill="#160B2E"/>${beams}${tiles}<g transform="translate(84 4) scale(.5)">${DISCO_BALL.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`);
    })(),
    lanterns: (() => {
        const lan = [[40, 60, 1], [95, 40, 1.2], [150, 70, 0.9], [70, 105, 0.7], [175, 30, 0.6], [125, 110, 0.75]]
            .map(([x, y, s]) => `<g transform="translate(${x - 20 * s} ${y - 30 * s}) scale(${s})">${LANTERN.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`).join('');
        let lights = '';
        for (let i = 0, x = 6; x < 200; x += 14, i++) lights += `<circle cx="${x}" cy="${(12 + 6 * Math.sin(x / 16)).toFixed(1)}" r="2.4" fill="${['#FFE45C', '#FF5CA8', '#7EE2A8'][i % 3]}"/>`;
        return svg(200, 140, `<rect width="200" height="140" fill="#1A1030"/><path d="M0 10 Q 100 26 200 10" stroke="#5A4A7A" stroke-width="1" fill="none"/>${lights}${lan}`);
    })(),
};
