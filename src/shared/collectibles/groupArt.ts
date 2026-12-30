// 👥 Art for group items, as SVG text (drawn with SvgXml):
//   • shop thumbnails for each item (200 × 140),
//   • the Quiz Board colour sets (the board is drawn by the game itself),
//   • full-screen backdrops for the Card Stats Callout table and the
//     winner's stage. Backdrops stay dark where text sits on them.

// Seeded randomness: the same picture every time.
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const svg = (w: number, h: number, body: string, slice = true) =>
    `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg"${slice ? ' preserveAspectRatio="xMidYMid slice"' : ''}>${body}</svg>`;
const f = (n: number) => n.toFixed(1);

// ── Quiz Board boards ───────────────────────────────────────────────────
export type BoardSkin = {
    bg: string; // screen
    frame: string; // between tiles
    frameEdge: string;
    tile: string;
    edgeLight: string; // bevel top/left
    edgeDark: string; // bevel bottom/right
    used: string;
    value: string; // tile money
    head: string; // category cells
    headText: string;
    valueShadow: boolean;
    dashed?: boolean;
};
export const BOARD_SKINS: Record<string, BoardSkin> = {
    golden: { bg: '#0B1440', frame: '#050A24', frameEdge: '#F5C542', tile: '#14246B', edgeLight: '#F5C542', edgeDark: '#8A6410', used: '#0A1030', value: '#F5C542', head: '#F5C542', headText: '#0B1440', valueShadow: true },
    neon: { bg: '#07060F', frame: '#000000', frameEdge: '#FF3EC8', tile: '#0E0B1F', edgeLight: '#FF3EC8', edgeDark: '#FF3EC8', used: '#07060F', value: '#5CF2FF', head: '#0E0B1F', headText: '#5CF2FF', valueShadow: false },
    chalk: { bg: '#24392D', frame: '#8A6A3A', frameEdge: '#5A4020', tile: '#2E4A3A', edgeLight: '#E8F0E8', edgeDark: '#E8F0E8', used: '#24392D', value: '#F4F7F1', head: '#3B5C49', headText: '#F4F7F1', valueShadow: false, dashed: true },
    pub: { bg: '#2E1C0C', frame: '#5A3A1E', frameEdge: '#3A2410', tile: '#F3E3C3', edgeLight: '#FFF5DF', edgeDark: '#C9B08A', used: '#6A4A2A', value: '#3A2410', head: '#8A5A2B', headText: '#F3E3C3', valueShadow: false },
};

// The game's own blue board, for the shop's Classic card only.
const CLASSIC_BOARD: BoardSkin = { bg: '#04082B', frame: '#000000', frameEdge: '#B8860B', tile: '#1029A8', edgeLight: '#4A64E8', edgeDark: '#06135C', used: '#0A0F33', value: '#FFC93C', head: '#1029A8', headText: '#FFFFFF', valueShadow: true };

export const boardThumbXml = (skin: string, W = 200, H = 140, cols = 5, rows = 4): string => {
    const c = BOARD_SKINS[skin] ?? (skin === 'classic' ? CLASSIC_BOARD : undefined);
    if (!c) return svg(W, H, `<rect width="${W}" height="${H}" fill="#1029A8"/>`);
    const r = rng(11);
    const pad = W * 0.04, gw = (W - pad * 2) / cols, gh = (H - pad * 2) / (rows + 1), fs = gh * 0.38;
    let s = `<rect width="${W}" height="${H}" fill="${skin === 'pub' ? '#5A3A1E' : c.bg}"/>`;
    if (skin === 'pub') for (let y = 6; y < H; y += 9) s += `<line x1="0" y1="${y}" x2="${W}" y2="${f(y + (r() - 0.5) * 6)}" stroke="#4A2E16" stroke-width="1" opacity=".6"/>`;
    if (skin === 'chalk') s += `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="none" stroke="#8A6A3A" stroke-width="4"/>`;
    const used = new Set(['1,0', '3,1', '0,2']);
    for (let i = 0; i < cols; i++) {
        const x = pad + i * gw + gw * 0.06, w = gw * 0.88;
        s += `<rect x="${f(x)}" y="${f(pad)}" width="${f(w)}" height="${f(gh * 0.82)}" rx="${f(gh * 0.12)}" fill="${c.head}" stroke="${c.edgeLight}" stroke-width="${skin === 'neon' ? 1.3 : 0}"/><rect x="${f(x + w * 0.2)}" y="${f(pad + gh * 0.36)}" width="${f(w * 0.6)}" height="${f(gh * 0.1)}" rx="1" fill="${c.headText}" opacity=".8"/>`;
        for (let j = 0; j < rows; j++) {
            const y = pad + (j + 1) * gh;
            const op = used.has(`${i},${j}`) ? ' opacity=".35"' : '';
            const glow = skin === 'golden' || skin === 'neon' ? `<rect x="${f(x - 1)}" y="${f(y - 1)}" width="${f(w + 2)}" height="${f(gh * 0.82 + 2)}" rx="${f(gh * 0.14)}" fill="none" stroke="${c.edgeLight}" stroke-width="3" opacity=".25"/>` : '';
            s += `<g${op}>${glow}<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(gh * 0.82)}" rx="${f(gh * 0.12)}" fill="${c.tile}" stroke="${c.edgeLight}" stroke-width="1.3"${c.dashed ? ' stroke-dasharray="3 2"' : ''}/><text x="${f(x + w / 2)}" y="${f(y + gh * 0.41 + fs * 0.36)}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${f(fs)}" fill="${c.value}">${(j + 1) * 100}</text></g>`;
        }
    }
    return svg(W, H, s);
};

// ── Card Stats Callout tables ───────────────────────────────────────────
type Table = { felt: [string, string]; rim: [string, string]; floor: string };
const TABLES: Record<string, Table> = {
    felt: { felt: ['#1F6B3A', '#14502B'], rim: ['#6B4423', '#4A2E14'], floor: '#2A1A10' },
    velvet: { felt: ['#7A1022', '#5A0A18'], rim: ['#E0B24A', '#8A6410'], floor: '#1A0A10' },
    beach: { felt: ['#F4C27A', '#E0A85A'], rim: ['#2FA8C9', '#1A6E87'], floor: '#F2E2C4' },
    space: { felt: ['#1A1340', '#0D0A26'], rim: ['#6C5CE7', '#3A2E8F'], floor: '#05040F' },
    classic: { felt: ['#2A1B4D', '#1A1033'], rim: ['#4A3577', '#2A1B4D'], floor: '#0F0920' }, // shop card only
};
const stars = (r: () => number, W: number, H: number, n: number) => {
    let s = '';
    for (let i = 0; i < n; i++) s += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r="${[0.6, 0.9, 1.2][Math.floor(r() * 3)]}" fill="#fff" opacity="${f(0.4 + r() * 0.6)}"/>`;
    return s;
};
const STRIPES = ['#FF6B6B', '#FFFFFF', '#2FA8C9', '#FFFFFF'];

export const tableThumbXml = (skin: string, W = 200, H = 140): string => {
    const t = TABLES[skin];
    if (!t) return svg(W, H, `<rect width="${W}" height="${H}" fill="#1A1033"/>`);
    const r = rng(7), id = `tb${skin}`;
    const cx = W / 2, cy = H / 2, rx = W * 0.44, ry = H * 0.38;
    let s = `<defs><radialGradient id="${id}" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="${t.felt[0]}"/><stop offset="1" stop-color="${t.felt[1]}"/></radialGradient><clipPath id="c${id}"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/></clipPath></defs><rect width="${W}" height="${H}" fill="${t.floor}"/>`;
    if (skin === 'space') s += stars(r, W, H, 40);
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${f(rx + W * 0.03)}" ry="${f(ry + W * 0.03)}" fill="${t.rim[0]}" stroke="${t.rim[1]}" stroke-width="2"/><ellipse cx="${cx}" cy="${cy}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#${id})"/>`;
    if (skin === 'beach') {
        s += `<g clip-path="url(#c${id})">`;
        for (let i = 0, x = 0; x < W; i++, x += W * 0.12) s += `<rect x="${f(x)}" y="0" width="${f(W * 0.06)}" height="${H}" fill="${STRIPES[i % 4]}" opacity=".85"/>`;
        s += '</g>';
    }
    if (skin === 'felt') s += `<ellipse cx="${cx}" cy="${cy}" rx="${f(rx * 0.7)}" ry="${f(ry * 0.62)}" fill="none" stroke="#E8D9A8" stroke-width="1" opacity=".5"/>`;
    if (skin === 'velvet') s += `<ellipse cx="${cx}" cy="${cy}" rx="${f(rx * 0.72)}" ry="${f(ry * 0.64)}" fill="none" stroke="#E0B24A" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/>`;
    if (skin === 'space') s += `<circle cx="${f(cx + rx * 0.55)}" cy="${f(cy - ry * 0.45)}" r="${f(W * 0.05)}" fill="#FF8A3D" opacity=".85"/><ellipse cx="${f(cx + rx * 0.55)}" cy="${f(cy - ry * 0.45)}" rx="${f(W * 0.08)}" ry="${f(W * 0.02)}" fill="none" stroke="#FFD08A" stroke-width="1"/>`;
    const cw = W * 0.11, ch = W * 0.16;
    [[-0.16, -12], [0, 4], [0.15, 14]].forEach(([dx, rot], i) => {
        const x = cx + dx * W;
        s += `<g transform="rotate(${rot} ${f(x)} ${cy})"><rect x="${f(x - cw / 2)}" y="${f(cy - ch / 2)}" width="${f(cw)}" height="${f(ch)}" rx="${f(cw * 0.14)}" fill="#fff" stroke="#1A1A2E" stroke-width=".8"/><rect x="${f(x - cw / 2 + cw * 0.12)}" y="${f(cy - ch / 2 + ch * 0.1)}" width="${f(cw * 0.76)}" height="${f(ch * 0.8)}" rx="${f(cw * 0.1)}" fill="${['#E63946', '#2E86DE', '#F5C542'][i]}"/></g>`;
    });
    return svg(W, H, s);
};

// Behind the whole game: always dark enough for the game's cream text.
export const tableBackdropXml = (skin: string, W: number, H: number): string | null => {
    const r = rng(5);
    const glow = (a: string, b: string) => `<defs><radialGradient id="bd" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#bd)"/>`;
    const rail = (c: string, o: number, dash = '') =>
        `<ellipse cx="${W / 2}" cy="${H * 0.46}" rx="${f(W * 0.62)}" ry="${f(H * 0.5)}" fill="none" stroke="${c}" stroke-width="${f(W * 0.03)}" opacity="${o}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
    switch (skin) {
        case 'felt': {
            let s = glow('#1F6B3A', '#0B3A1E');
            for (let i = 0; i < 260; i++) s += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r=".7" fill="#0A2E17" opacity=".5"/>`;
            return svg(W, H, s + rail('#E8D9A8', 0.12));
        }
        case 'velvet': {
            let s = glow('#6E0E1F', '#2A0510');
            for (let x = -W; x < W * 2; x += 14) s += `<line x1="${x}" y1="0" x2="${x + H * 0.4}" y2="${H}" stroke="#000" stroke-width="5" opacity=".08"/>`;
            return svg(W, H, s + rail('#E0B24A', 0.22, '2 9'));
        }
        case 'beach': {
            let s = `<rect width="${W}" height="${H}" fill="#123E4A"/>`;
            const cols = ['#123E4A', '#1B5664', '#4A2230', '#1B5664'];
            for (let i = 0, x = 0; x < W; i++, x += W / 9) s += `<rect x="${f(x)}" y="0" width="${f(W / 9 + 1)}" height="${H}" fill="${cols[i % 4]}"/>`;
            s += `<defs><radialGradient id="vg" cx=".5" cy=".45" r=".8"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#vg)"/>`;
            return svg(W, H, s);
        }
        case 'space': {
            let s = glow('#1E1650', '#05040F') + stars(r, W, H, 140);
            s += `<circle cx="${f(W * 0.86)}" cy="${f(H * 0.12)}" r="${f(W * 0.09)}" fill="#FF8A3D" opacity=".35"/><ellipse cx="${f(W * 0.86)}" cy="${f(H * 0.12)}" rx="${f(W * 0.15)}" ry="${f(W * 0.035)}" fill="none" stroke="#FFD08A" stroke-width="2" opacity=".35"/>`;
            return svg(W, H, s + rail('#6C5CE7', 0.18));
        }
        default:
            return null;
    }
};

// ── Winner's stages ─────────────────────────────────────────────────────
const stageScene = (skin: string, W: number, H: number, seed: number): string => {
    const r = rng(seed);
    let s = '';
    if (skin === 'award') {
        s += `<rect width="${W}" height="${H}" fill="#14040A"/>`;
        const cw = W * 0.2;
        for (const side of [0, 1]) for (let i = 0; i < 5; i++) {
            const x = side ? W - cw + (i * cw) / 5 + cw / 10 : (i * cw) / 5 + cw / 10;
            s += `<path d="M${f(x)} 0 Q ${f(x + W * 0.03)} ${f(H * 0.4)} ${f(x)} ${f(H * 0.85)}" stroke="#7A0F24" stroke-width="${f(cw / 4.2)}" fill="none"/><path d="M${f(x)} 0 Q ${f(x + W * 0.03)} ${f(H * 0.4)} ${f(x)} ${f(H * 0.85)}" stroke="#A3203A" stroke-width="${f(cw / 16)}" fill="none" opacity=".6"/>`;
        }
        s += `<path d="M0 0 H${W} V${f(H * 0.06)} Q ${f(W * 0.75)} ${f(H * 0.1)} ${f(W / 2)} ${f(H * 0.06)} Q ${f(W * 0.25)} ${f(H * 0.1)} 0 ${f(H * 0.06)} Z" fill="#7A0F24"/><rect x="0" y="${f(H * 0.055)}" width="${W}" height="${f(H * 0.008)}" fill="#E0B24A" opacity=".8"/>`;
        s += `<rect x="0" y="${f(H * 0.85)}" width="${W}" height="${f(H * 0.15)}" fill="#2A0C14"/>`;
    } else if (skin === 'stadium') {
        s += `<rect width="${W}" height="${H}" fill="#0B1630"/>`;
        const top = H * 0.2, bot = H * 0.55;
        for (let i = 0; i < Math.round(W * 1.2); i++) s += `<circle cx="${f(r() * W)}" cy="${f(top + r() * (bot - top))}" r="${f(1.2 + r() * 1.2)}" fill="${['#FF6B6B', '#5CB8FF', '#FFE45C', '#FFFFFF', '#7EE2A8'][Math.floor(r() * 5)]}" opacity="${f(0.35 + r() * 0.5)}"/>`;
        s += `<rect x="0" y="${f(bot)}" width="${W}" height="${f(H - bot)}" fill="#1E6B2E"/>`;
        for (let i = 0; i < 6; i++) s += `<rect x="${f((i * W) / 3)}" y="${f(bot)}" width="${f(W / 6)}" height="${f(H - bot)}" fill="#237A35"/>`;
        for (const x of [W * 0.1, W * 0.9]) s += `<rect x="${f(x - 1.5)}" y="${f(H * 0.03)}" width="3" height="${f(H * 0.16)}" fill="#9AA6BF"/><rect x="${f(x - W * 0.07)}" y="${f(H * 0.02)}" width="${f(W * 0.14)}" height="${f(H * 0.025)}" rx="3" fill="#FFFBE0"/><path d="M${f(x - W * 0.07)} ${f(H * 0.045)} L${f(x - W * 0.3)} ${H} L${f(x + W * 0.3)} ${H} L${f(x + W * 0.07)} ${f(H * 0.045)} Z" fill="#FFFBE0" opacity=".07"/>`;
    } else if (skin === 'rooftop') {
        s += `<defs><linearGradient id="sk${seed}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E0A2A"/><stop offset="1" stop-color="#4A2360"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sk${seed})"/>`;
        s += stars(r, W, H * 0.4, Math.round(W / 6));
        s += `<circle cx="${f(W * 0.8)}" cy="${f(H * 0.17)}" r="${f(W * 0.06)}" fill="#FFF3C4"/>`;
        const sky = H * 0.72;
        for (let x = 0; x < W; ) {
            const w = W * (0.06 + r() * 0.07), h = H * (0.15 + r() * 0.3);
            s += `<rect x="${f(x)}" y="${f(sky - h)}" width="${f(w)}" height="${f(h + 2)}" fill="#120C2A"/>`;
            for (let i = 0; i < Math.floor(w / 7); i++) for (let j = 0; j < Math.floor(h / 10); j++) if (r() < 0.32) s += `<rect x="${f(x + 3 + i * 7)}" y="${f(sky - h + 5 + j * 10)}" width="2.5" height="4" fill="#FFD27A" opacity=".8"/>`;
            x += w + 1;
        }
        const ly = H * 0.25, sag = H * 0.08;
        s += `<path d="M0 ${f(ly - sag)} Q ${W / 2} ${f(ly + sag)} ${W} ${f(ly - sag)}" stroke="#3A2E5A" stroke-width="1" fill="none"/>`;
        for (let x = 8; x < W; x += W / 14) {
            const t = x / W, y = (1 - t) * (1 - t) * (ly - sag) + 2 * (1 - t) * t * (ly + sag) + t * t * (ly - sag);
            s += `<circle cx="${f(x)}" cy="${f(y + 3)}" r="${f(Math.max(2.4, W * 0.008))}" fill="#FFE08A"/>`;
        }
        s += `<rect x="0" y="${f(sky)}" width="${W}" height="${f(H - sky)}" fill="#241C33"/>`;
    }
    return s;
};

export const stageThumbXml = (skin: string, W = 200, H = 140): string => {
    let s = stageScene(skin, W, H, 3) || `<rect width="${W}" height="${H}" fill="#0C0A18"/>`;
    const bw = W * 0.2, base = H * 0.98;
    for (const [dx, h, c, n] of [[-1, 0.22, '#C0C7D6', 2], [0, 0.32, '#F5C542', 1], [1, 0.16, '#D08A4A', 3]] as const) {
        const x = W / 2 + dx * bw - bw / 2, hh = H * h;
        s += `<rect x="${f(x)}" y="${f(base - hh)}" width="${f(bw)}" height="${f(hh)}" fill="${c}" stroke="#1A1A2E" stroke-width="1"/><text x="${f(x + bw / 2)}" y="${f(base - hh + hh * 0.6)}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${f(W * 0.06)}" fill="#1A1A2E">${n}</text>`;
    }
    return svg(W, H, s);
};

// Full screen, behind the podium's spotlights.
export const stageBackdropXml = (skin: string, W: number, H: number): string | null => {
    const s = stageScene(skin, W, H, 9);
    return s ? svg(W, H, s, false) : null;
};

export const groupThumbXml = (slot: string, skin: string, W = 200, H = 140): string =>
    slot === 'board' ? boardThumbXml(skin, W, H) : slot === 'table' ? tableThumbXml(skin, W, H) : stageThumbXml(skin, W, H);
