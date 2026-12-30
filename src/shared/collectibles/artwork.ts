// 🎨 The collectibles' artwork, as SVG text (drawn by react-native-svg's
// SvgXml). The same drawings as the shop mockups. Generated once at load.
/* eslint-disable */
// @ts-nocheck
// ── Bombs ──
const fuse = (sx, sy) => `
  <path d="M${sx} ${sy} C ${sx+10} ${sy-22}, ${sx+34} ${sy-24}, ${sx+40} ${sy-40}" fill="none" stroke="#8B5A2B" stroke-width="6" stroke-linecap="round"/>
  <g transform="translate(${sx+40} ${sy-42})">
    <circle r="11" fill="#FFD23F" opacity=".55"/><circle r="6" fill="#FFF3A3"/>
    <path d="M0 -16 L3 -5 L14 -8 L5 0 L14 9 L3 5 L0 16 L-3 5 L-14 9 L-5 0 L-14 -8 L-3 -5Z" fill="#FF8A00" opacity=".9"/>
    <circle r="4" fill="#fff"/>
  </g>`;
const BOMB = {
 classic: `<defs><radialGradient id="cl" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#5A5F6B"/><stop offset=".55" stop-color="#22252C"/><stop offset="1" stop-color="#0B0C10"/></radialGradient></defs>
  <rect x="86" y="52" width="30" height="20" rx="4" fill="#3A3E48" transform="rotate(20 101 62)"/>
  <circle cx="94" cy="118" r="62" fill="url(#cl)"/>
  <ellipse cx="72" cy="92" rx="16" ry="10" fill="#fff" opacity=".28" transform="rotate(-30 72 92)"/>${fuse(108,58)}`,
 watermelon: `<defs><radialGradient id="wm" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#8EE07A"/><stop offset=".6" stop-color="#3FA34D"/><stop offset="1" stop-color="#1F6B2F"/></radialGradient><clipPath id="wmc"><circle cx="94" cy="118" r="62"/></clipPath></defs>
  <rect x="86" y="52" width="30" height="20" rx="4" fill="#6B4423" transform="rotate(20 101 62)"/>
  <circle cx="94" cy="118" r="62" fill="url(#wm)"/>
  <g clip-path="url(#wmc)" fill="none" stroke="#17552A" stroke-width="9" stroke-linecap="round"><path d="M40 70 C 60 110, 50 150, 70 190"/><path d="M74 52 C 90 100, 80 150, 98 190"/><path d="M110 52 C 124 100, 116 150, 130 190"/><path d="M146 66 C 156 110, 150 150, 160 180"/></g>
  <ellipse cx="72" cy="92" rx="16" ry="10" fill="#fff" opacity=".3" transform="rotate(-30 72 92)"/>
  <g transform="translate(118 140)"><circle r="24" fill="#FF5C7A"/><circle r="24" fill="none" stroke="#fff" stroke-width="5"/><circle r="27" fill="none" stroke="#2F8A3E" stroke-width="4"/><ellipse cx="-8" cy="-6" rx="2.5" ry="4" fill="#2A1E1C"/><ellipse cx="8" cy="-4" rx="2.5" ry="4" fill="#2A1E1C"/><ellipse cx="0" cy="9" rx="2.5" ry="4" fill="#2A1E1C"/></g>${fuse(108,58)}`,
 disco: (() => { const cols = ['#FF5CC8','#5CE1FF','#FFE45C','#ffffff','#9B7BFF','#ffffff','#ffffff']; let t='';
   for (let r=0;r<9;r++) for (let c=0;c<9;c++) t += `<rect x="${32+c*14}" y="${56+r*14}" width="12.5" height="12.5" fill="${cols[(r*3+c*5)%cols.length]}" opacity="${(0.25+((r*7+c*3)%5)/8).toFixed(2)}"/>`;
   let l=''; for (let i=0;i<10;i++) l += `<line x1="${31+i*14}" y1="50" x2="${31+i*14}" y2="190"/><line x1="25" y1="${55+i*14}" x2="170" y2="${55+i*14}"/>`;
   return `<defs><radialGradient id="ds" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".4" stop-color="#B9C3D6"/><stop offset="1" stop-color="#4B5368"/></radialGradient><clipPath id="dsc"><circle cx="94" cy="118" r="62"/></clipPath></defs>
   <rect x="86" y="52" width="30" height="20" rx="4" fill="#C9A227" transform="rotate(20 101 62)"/>
   <circle cx="94" cy="118" r="62" fill="url(#ds)"/><g clip-path="url(#dsc)">${t}<g stroke="#3B4256" stroke-width="1.5" opacity=".5">${l}</g></g>
   <circle cx="94" cy="118" r="62" fill="none" stroke="#2A2F3D" stroke-width="3"/>
   <g fill="#fff"><path d="M64 84 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3z"/><path d="M150 150 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z"/></g>${fuse(108,58)}`; })(),
 gift: `<defs><linearGradient id="gf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF7AA8"/><stop offset="1" stop-color="#C2185B"/></linearGradient></defs>
  <rect x="40" y="92" width="112" height="84" rx="8" fill="url(#gf)"/><rect x="32" y="74" width="128" height="26" rx="6" fill="#FF8FB7"/>
  <rect x="86" y="74" width="20" height="102" fill="#FFD23F"/><rect x="32" y="82" width="128" height="10" fill="#FFD23F"/>
  <g fill="#FFD23F"><path d="M96 74 C 70 40, 44 62, 66 74Z"/><path d="M96 74 C 122 40, 148 62, 126 74Z"/></g><circle cx="96" cy="74" r="8" fill="#F4B400"/>
  <g fill="#fff" opacity=".85"><circle cx="58" cy="118" r="4"/><circle cx="132" cy="150" r="4"/><circle cx="60" cy="160" r="3"/><circle cx="134" cy="112" r="3"/></g>${fuse(100,68)}`,
 firecracker: (() => { let s=''; for (let i=0;i<14;i++){const a=-Math.PI/2+(i-6.5)*0.17,l=50+(i%3)*14; s+=`<line x1="100" y1="70" x2="${(100+Math.cos(a)*l).toFixed(1)}" y2="${(70+Math.sin(a)*l).toFixed(1)}" stroke="${['#FFD23F','#FF8A00','#FFF3A3'][i%3]}" stroke-width="3" stroke-linecap="round"/>`;}
   for (let i=0;i<10;i++){const a=-Math.PI/2+(i-4.5)*0.3,l=66+(i%2)*10; s+=`<circle cx="${(100+Math.cos(a)*l).toFixed(1)}" cy="${(70+Math.sin(a)*l).toFixed(1)}" r="3" fill="#FFF3A3"/>`;}
   return `<defs><linearGradient id="fc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B71C1C"/><stop offset=".5" stop-color="#F44336"/><stop offset="1" stop-color="#8E1414"/></linearGradient></defs>
   <g>${s}</g><path d="M62 180 L76 78 L124 78 L138 180 Z" fill="url(#fc)"/><rect x="70" y="72" width="60" height="12" rx="5" fill="#FFD23F"/><rect x="64" y="172" width="72" height="12" rx="5" fill="#FFD23F"/>
   <path d="M100 104 l8 16 18 3 -13 12 3 18 -16 -9 -16 9 3 -18 -13 -12 18 -3z" fill="#FFD23F"/>
   <g fill="none" stroke="#FFD23F" stroke-width="3" opacity=".8"><path d="M73 98 L127 98"/><path d="M70 160 L130 160"/></g>
   <circle cx="100" cy="70" r="14" fill="#FFD23F" opacity=".5"/><circle cx="100" cy="70" r="8" fill="#fff"/>`; })(),
};

// ── Card backs ──
const EMB = {
  card: (c) => `<g fill="none" stroke="${c}" stroke-width="2.5"><rect x="-10" y="-14" width="20" height="26" rx="3" transform="rotate(-12)"/><rect x="-6" y="-14" width="20" height="26" rx="3" transform="rotate(10)"/></g>`,
  crown: (c) => `<path d="M-16 8 L-16 -8 L-8 0 L0 -12 L8 0 L16 -8 L16 8 Z" fill="${c}"/><rect x="-16" y="9" width="32" height="4" rx="1" fill="${c}"/>`,
  paw: (c) => `<g fill="${c}"><ellipse cx="0" cy="5" rx="9" ry="7"/><circle cx="-10" cy="-5" r="4"/><circle cx="-3" cy="-11" r="4"/><circle cx="4" cy="-11" r="4"/><circle cx="11" cy="-5" r="4"/></g>`,
  planet: (c) => `<circle r="9" fill="${c}"/><ellipse rx="18" ry="5" fill="none" stroke="${c}" stroke-width="2" transform="rotate(-20)"/>`,
  lotus: (c) => `<g fill="${c}"><path d="M0 8 C -6 -2, -4 -10, 0 -14 C 4 -10, 6 -2, 0 8Z"/><path d="M0 8 C -12 4, -16 -4, -15 -8 C -9 -7, -4 -2, 0 8Z"/><path d="M0 8 C 12 4, 16 -4, 15 -8 C 9 -7, 4 -2, 0 8Z"/></g><rect x="-14" y="9" width="28" height="3" rx="1.5" fill="${c}"/>`,
};
const frame = (inner, trim, emb, title=true) => `
  <rect x="3" y="3" width="134" height="190" rx="10" fill="none" stroke="${trim}" stroke-width="5"/>
  <rect x="11" y="11" width="118" height="174" rx="7" fill="none" stroke="${trim}" stroke-width="1.5" opacity=".85"/>
  <ellipse cx="70" cy="98" rx="44" ry="32" fill="${inner}" stroke="${trim}" stroke-width="3"/>
  <g transform="translate(70 ${title ? 92 : 98})">${EMB[emb](trim)}</g>
  ${title ? `<g fill="${trim}">${''}</g>` : ''}`;
const BACK = {
 classic: `<defs><linearGradient id="cb1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7A0F24"/><stop offset=".5" stop-color="#A3162F"/><stop offset="1" stop-color="#7A0F24"/></linearGradient>
  <pattern id="lt1" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M8 0 L16 8 L8 16 L0 8Z" fill="none" stroke="rgba(245,197,66,.35)"/></pattern></defs>
  <rect width="140" height="196" rx="10" fill="url(#cb1)"/><rect width="140" height="196" rx="10" fill="url(#lt1)"/>${frame('#2A0710','#E0B04A','card',false)}`,
 midnight: `<defs><linearGradient id="cb2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E1A40"/><stop offset="1" stop-color="#1F3A7A"/></linearGradient>
  <pattern id="lt2" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="6" fill="none" stroke="rgba(214,222,240,.25)"/><circle cx="0" cy="0" r="6" fill="none" stroke="rgba(214,222,240,.25)"/><circle cx="20" cy="20" r="6" fill="none" stroke="rgba(214,222,240,.25)"/></pattern></defs>
  <rect width="140" height="196" rx="10" fill="url(#cb2)"/><rect width="140" height="196" rx="10" fill="url(#lt2)"/>${frame('#0A1230','#D6DEF0','crown',false)}`,
 jungle: (() => { let p='',v=''; for (let i=0;i<16;i++){const x=(i%4)*38+(Math.floor(i/4)%2)*19,y=Math.floor(i/4)*52+6,r=(i*47)%360; p+=`<path transform="translate(${x} ${y}) rotate(${r})" d="M0 0 C 12 -16, 32 -16, 40 0 C 32 16, 12 16, 0 0Z"/>`; v+=`<path transform="translate(${x} ${y}) rotate(${r})" d="M2 0 L38 0"/>`;}
  return `<defs><linearGradient id="cb3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0F3D2A"/><stop offset="1" stop-color="#1E6B45"/></linearGradient><clipPath id="jc"><rect width="140" height="196" rx="10"/></clipPath></defs>
  <rect width="140" height="196" rx="10" fill="url(#cb3)"/><g clip-path="url(#jc)"><g fill="#2E8B57" opacity=".75">${p}</g><g fill="none" stroke="#7ED957" stroke-width="1" opacity=".5">${v}</g></g>${frame('#0B2A1C','#F5C542','paw',false)}`; })(),
 cosmic: (() => { let s=''; for (let i=0;i<46;i++) s+=`<circle cx="${(i*37)%136+2}" cy="${(i*61)%192+2}" r="${i%5===0?1.6:0.8}" opacity="${(0.4+(i%4)/6).toFixed(2)}"/>`;
  return `<defs><radialGradient id="cb4" cx=".3" cy=".25" r="1"><stop offset="0" stop-color="#7B2FF7"/><stop offset=".45" stop-color="#2B0F5E"/><stop offset="1" stop-color="#07051A"/></radialGradient>
  <radialGradient id="nb" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FF5CC8" stop-opacity=".7"/><stop offset="1" stop-color="#FF5CC8" stop-opacity="0"/></radialGradient></defs>
  <rect width="140" height="196" rx="10" fill="url(#cb4)"/><ellipse cx="104" cy="150" rx="34" ry="30" fill="url(#nb)"/><g fill="#fff">${s}</g>
  <circle cx="30" cy="40" r="10" fill="#FFB347"/><ellipse cx="30" cy="40" rx="17" ry="4" fill="none" stroke="#FFE0A3" stroke-width="1.5" transform="rotate(-20 30 40)"/>${frame('#120A33','#B8A4FF','planet',false)}`; })(),
 lotus: (() => { let a='',b=''; for (let i=0;i<16;i++) a+=`<path transform="rotate(${i*22.5})" d="M0 -36 C 10 -52, 10 -70, 0 -84 C -10 -70, -10 -52, 0 -36Z"/>`; for (let i=0;i<8;i++) b+=`<circle transform="rotate(${i*45})" cx="0" cy="-88" r="3" fill="#F5C542"/>`;
  return `<defs><linearGradient id="cb5" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3D0B3A"/><stop offset=".5" stop-color="#6A1B5F"/><stop offset="1" stop-color="#3D0B3A"/></linearGradient>
  <linearGradient id="gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE9A0"/><stop offset=".5" stop-color="#F5C542"/><stop offset="1" stop-color="#B8860B"/></linearGradient><clipPath id="lc"><rect width="140" height="196" rx="10"/></clipPath></defs>
  <rect width="140" height="196" rx="10" fill="url(#cb5)"/><g clip-path="url(#lc)"><g transform="translate(70 98)" fill="none" stroke="url(#gd)" stroke-width="1.4" opacity=".9">${a}${b}<circle r="60" stroke-dasharray="2 4"/></g></g>
  <g fill="#F5C542" opacity=".7">${[[18,18],[122,18],[18,178],[122,178]].map(([x,y])=>`<path transform="translate(${x} ${y})" d="M0 -6 L2 -2 6 0 2 2 0 6 -2 2 -6 0 -2 -2Z"/>`).join('')}</g>${frame('#2A0727','#F5C542','lotus',false)}`; })(),
};

const wrapBomb = (k: string) => `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">${BOMB[k] ?? BOMB.classic}</svg>`;
const wrapBack = (k: string) => `<svg viewBox="0 0 140 196" xmlns="http://www.w3.org/2000/svg">${BACK[k] ?? BACK.classic}</svg>`;
const cache = new Map<string, string>();
export const bombXml = (skin: string | undefined): string => {
    const k = 'b:' + (skin && BOMB[skin] ? skin : 'classic');
    if (!cache.has(k)) cache.set(k, wrapBomb(k.slice(2)));
    return cache.get(k)!;
};
export const cardBackXml = (skin: string | undefined): string => {
    const k = 'c:' + (skin && BACK[skin] ? skin : 'classic');
    if (!cache.has(k)) cache.set(k, wrapBack(k.slice(2)));
    return cache.get(k)!;
};
export const BOMB_SKINS = Object.keys(BOMB);
export const CARD_BACKS = Object.keys(BACK);
