// src/games/money-laundromat/theme.ts
// A laundromat at night: dark teal tiled wall, cream machines with glass
// doors, soap-yellow buttons. Lowest Bid adds typed "tender notice" paper.
import { Platform, TextStyle } from 'react-native';
import { FONT } from '../../shared/theme/fonts';

export const ML = {
    bg: '#123432',
    grid: '#173F3C',
    panel: '#0E2826',
    card: '#163C39',
    cardMine: '#1B4642',
    raised: '#24504B',
    edge: '#3E7A73',
    text: '#F3EEE3',
    muted: '#A9C9C4',
    machine: '#F3EEE3',
    machineShadow: '#A9B4AE',
    machineFrame: '#C9D3CF',
    door: '#9FD8D2',
    doorRim: '#8E9B96',
    doorInk: '#0F3B38',
    usedDoor: '#DDE3E0',
    usedInk: '#3A4542',
    unsoldDoor: '#F1D9D2',
    unsoldInk: '#8A2F1C',
    header: '#1E4D49',
    soap: '#FFC94A',
    soapDark: '#C99A20',
    soapInk: '#3B2A00',
    black: '#0B0F0F',
    blackEdge: '#3A4A48',
    ink: '#10201F',
    mine: '#7FD3C6',
    raid: '#3A1712',
    raidEdge: '#C9573A',
    raidText: '#F2C4B5',
    botch: '#3A2A12',
    botchEdge: '#D99A3A',
    botchText: '#EBD3A6',
    win: '#1F4D2E',
    winEdge: '#3FBF6A',
    paper: '#F4EBD0',
    paperShadow: '#C9BD98',
    paperInk: '#2B2A26',
    stamp: '#C4501F',
    green: '#3FBF6A',
};

// Each player's colour, by seat.
export const SEAT_COLORS = ['#7FD3C6', '#FFC94A', '#B9A6F5', '#F49C7A', '#8FC7F5', '#F5A3C7', '#C7E07F', '#F5C77F', '#A3E0D0', '#E0A3F5', '#F5E07F', '#9FB4F5'];

export const display = (size: number, color: string = ML.text): TextStyle => ({ fontFamily: FONT.display, fontWeight: 'normal', fontSize: size, color });
export const semi = (size: number, color: string = ML.text): TextStyle => ({ fontFamily: FONT.displaySemi, fontWeight: 'normal', fontSize: size, color });
export const typed = (size: number, color: string = ML.paperInk, bold = false): TextStyle => ({
    fontFamily: Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' }),
    fontWeight: bold ? '700' : '400',
    fontSize: size,
    color,
});

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const shortRupees = (n: number) => (n >= 1000 && n % 1000 === 0 ? `${n / 1000}K` : rupees(n));
