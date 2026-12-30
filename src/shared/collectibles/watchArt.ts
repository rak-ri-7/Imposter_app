// ⏱️ Stop the Timer watch faces, as SVG text (200 × 200): the STOP button's
// skin. None of them shows a time (that's the game): hands sit at 12 and
// the digital one only shows dashes. The word STOP is laid on top in the app.
const svg = (body: string) => `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const ticks = (cx: number, cy: number, r1: number, r2: number, n: number, color: string, w: number, every = 0, r3 = r1) => {
    let s = '';
    for (let i = 0; i < n; i++) {
        const a = (i * 2 * Math.PI) / n;
        const big = every && i % every === 0;
        const ra = big ? r3 : r1;
        s += `<line x1="${(cx + Math.sin(a) * ra).toFixed(1)}" y1="${(cy - Math.cos(a) * ra).toFixed(1)}" x2="${(cx + Math.sin(a) * r2).toFixed(1)}" y2="${(cy - Math.cos(a) * r2).toFixed(1)}" stroke="${color}" stroke-width="${big ? w * 1.8 : w}" stroke-linecap="round"/>`;
    }
    return s;
};

export const WATCH_ART: Record<string, string> = {
    stopwatch: svg(`
<defs><radialGradient id="sv" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#C9D2E3"/><stop offset="1" stop-color="#6F7A90"/></radialGradient></defs>
<rect x="88" y="2" width="24" height="16" rx="4" fill="url(#sv)" stroke="#4A5268" stroke-width="2"/>
<rect x="94" y="16" width="12" height="10" fill="#8A93A8"/>
<g transform="rotate(-40 100 112)"><rect x="92" y="14" width="16" height="12" rx="3" fill="url(#sv)" stroke="#4A5268" stroke-width="2"/></g>
<g transform="rotate(40 100 112)"><rect x="92" y="14" width="16" height="12" rx="3" fill="url(#sv)" stroke="#4A5268" stroke-width="2"/></g>
<circle cx="100" cy="112" r="84" fill="url(#sv)" stroke="#4A5268" stroke-width="3"/>
<circle cx="100" cy="112" r="70" fill="#FBFCFF" stroke="#8A93A8" stroke-width="2"/>
${ticks(100, 112, 61, 67, 60, '#9AA3B5', 1.2, 5, 56)}
<line x1="100" y1="112" x2="100" y2="54" stroke="#E63946" stroke-width="3" stroke-linecap="round"/>
<circle cx="100" cy="112" r="5" fill="#E63946"/>`),
    pocket: svg(`
<defs><radialGradient id="gd" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#FFF0A8"/><stop offset=".45" stop-color="#E0A526"/><stop offset="1" stop-color="#7A4E08"/></radialGradient></defs>
<path d="M100 30 C 70 -6, 130 -6, 100 30" fill="none" stroke="#C9961E" stroke-width="5"/>
<circle cx="100" cy="30" r="9" fill="url(#gd)" stroke="#7A4E08" stroke-width="2"/>
<circle cx="100" cy="114" r="82" fill="url(#gd)" stroke="#7A4E08" stroke-width="3"/>
<circle cx="100" cy="114" r="74" fill="none" stroke="#FFF0A8" stroke-width="1.5" stroke-dasharray="2 4" opacity=".8"/>
<circle cx="100" cy="114" r="66" fill="#FFF8E6" stroke="#B8860B" stroke-width="2"/>
${ticks(100, 114, 56, 62, 12, '#7A4E08', 2.4)}
<path d="M100 114 L100 62" stroke="#3D2A06" stroke-width="3" stroke-linecap="round"/>
<path d="M100 114 L100 76" stroke="#3D2A06" stroke-width="5" stroke-linecap="round"/>
<circle cx="100" cy="114" r="5" fill="#3D2A06"/>`),
    sand: svg(`
<defs><linearGradient id="wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B07A45"/><stop offset="1" stop-color="#6B4423"/></linearGradient>
<linearGradient id="gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#E8F4FF" stop-opacity=".55"/><stop offset=".5" stop-color="#FFFFFF" stop-opacity=".25"/><stop offset="1" stop-color="#CFE3F5" stop-opacity=".55"/></linearGradient></defs>
<rect x="28" y="6" width="144" height="20" rx="6" fill="url(#wd)" stroke="#4A2E14" stroke-width="2"/>
<rect x="28" y="174" width="144" height="20" rx="6" fill="url(#wd)" stroke="#4A2E14" stroke-width="2"/>
<rect x="38" y="26" width="10" height="148" fill="url(#wd)"/><rect x="152" y="26" width="10" height="148" fill="url(#wd)"/>
<path d="M62 26 L138 26 C 138 70, 106 90, 104 100 C 106 110, 138 130, 138 174 L62 174 C 62 130, 94 110, 96 100 C 94 90, 62 70, 62 26 Z" fill="url(#gl)" stroke="#8FB3D9" stroke-width="2.5"/>
<path d="M76 44 L124 44 C 120 66, 104 82, 100 90 C 96 82, 80 66, 76 44 Z" fill="#F2C46D"/>
<path d="M70 174 C 74 150, 92 142, 100 140 C 108 142, 126 150, 130 174 Z" fill="#F2C46D"/>
<line x1="100" y1="92" x2="100" y2="140" stroke="#F2C46D" stroke-width="2" stroke-dasharray="3 4"/>`),
    digital: svg(`
<rect x="14" y="34" width="172" height="132" rx="26" fill="#2A2F3D" stroke="#11141C" stroke-width="3"/>
<rect x="30" y="50" width="140" height="64" rx="10" fill="#9BBF7A" stroke="#11141C" stroke-width="2"/>
<g fill="#24331A" opacity=".85"><rect x="44" y="78" width="22" height="7" rx="2"/><rect x="72" y="78" width="22" height="7" rx="2"/><rect x="106" y="78" width="22" height="7" rx="2"/><rect x="134" y="78" width="22" height="7" rx="2"/><circle cx="100" cy="72" r="3"/><circle cx="100" cy="92" r="3"/></g>
<rect x="160" y="18" width="18" height="20" rx="4" fill="#3A4152" stroke="#11141C" stroke-width="2"/>
<rect x="22" y="18" width="18" height="20" rx="4" fill="#3A4152" stroke="#11141C" stroke-width="2"/>`),
    alarm: svg(`
<path d="M40 52 A 30 30 0 0 1 82 22" fill="#F5C542" stroke="#7A4E08" stroke-width="3"/>
<path d="M160 52 A 30 30 0 0 0 118 22" fill="#F5C542" stroke="#7A4E08" stroke-width="3"/>
<rect x="96" y="14" width="8" height="18" fill="#7A4E08"/>
<line x1="58" y1="178" x2="44" y2="196" stroke="#2A1E1C" stroke-width="8" stroke-linecap="round"/>
<line x1="142" y1="178" x2="156" y2="196" stroke="#2A1E1C" stroke-width="8" stroke-linecap="round"/>
<circle cx="100" cy="112" r="80" fill="#E63946" stroke="#8E1414" stroke-width="3"/>
<circle cx="100" cy="112" r="64" fill="#FFF8EE" stroke="#8E1414" stroke-width="2"/>
${ticks(100, 112, 54, 60, 12, '#8E1414', 2.4)}
<path d="M100 112 L100 64" stroke="#2A1E1C" stroke-width="3" stroke-linecap="round"/>
<path d="M100 112 L100 76" stroke="#2A1E1C" stroke-width="5" stroke-linecap="round"/>
<circle cx="100" cy="112" r="5" fill="#2A1E1C"/>`),
};

// Where STOP sits on each face, and in what colour.
export const WATCH_LABEL: Record<string, { top: number; color: string; size?: number }> = {
    classic: { top: 0.5, color: '#FFFFFF' },
    stopwatch: { top: 0.66, color: '#1A1A2E' },
    pocket: { top: 0.68, color: '#3D2A06' },
    sand: { top: 0.92, color: '#FFF3E0', size: 0.11 },
    digital: { top: 0.7, color: '#9BBF7A' },
    alarm: { top: 0.68, color: '#8E1414' },
};
