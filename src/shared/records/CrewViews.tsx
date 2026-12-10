// 👥 The crew on screen: the "Welcome back" card, the Hall of Fame sheet,
// the 🏆 new-crew-record moment and the personal-best toast.
import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { Group, GameType, RecordNews } from '../types';
import { games } from '../../games/registry';
import PixelAvatar from '../avatars/PixelAvatar';
import { avatarIdFor } from '../avatars/sprites';
import { champion, dayOf, RECORDS, rivalries, TALLIES, topFor, topTally, type Crew, type PersonalBest } from './logic';
import { listenCrew, renameCrew } from './store';

const gameOf = (id: string) => games.find((g) => g.id === id);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (at: number) => `${new Date(at).getDate()} ${MONTHS[new Date(at).getMonth()]}`;
const ago = (at: number) => {
    const d = Math.floor((Date.now() - at) / 86400000);
    return d <= 0 ? 'earlier today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

/** The group's crew, live (null: no crew yet). */
export const useCrew = (crewId?: string | null): Crew | null => {
    const [crew, setCrew] = useState<Crew | null>(null);
    useEffect(() => {
        if (!crewId) return setCrew(null);
        return listenCrew(crewId, setCrew);
    }, [crewId]);
    return crew;
};

// Names: whatever they go by in this group now, else the crew's memory.
const nameIn = (crew: Crew, group: Group, uid: string) => group.players.find((p) => p.id === uid)?.name ?? crew.names[uid] ?? 'Someone';

// ── 👋 Welcome back ──────────────────────────────────────────────────
export function CrewCard({ crew, group, onPress, compact }: { crew: Crew; group: Group; onPress: () => void; compact?: boolean }) {
    if (crew.games === 0) return null;
    const night = crew.nights + (crew.lastNight === dayOf(Date.now()) ? 0 : 1);
    const champ = champion(crew);
    const run = crew.run && crew.run.n >= 2 ? crew.run : null;
    const here = group.players.filter((p) => crew.members.includes(p.id));
    if (compact)
        return (
            <TouchableOpacity style={styles.banner} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${crew.name}, Hall of Fame`}>
                <Text style={styles.bannerEmoji}>🏆</Text>
                <View style={{ flex: 1 }}>
                    <Text style={styles.bannerTitle} numberOfLines={1}>
                        {crew.name} · night {night}
                    </Text>
                    <Text style={styles.bannerSub} numberOfLines={1}>
                        {champ ? `👑 ${nameIn(crew, group, champ.uid)} leads with ${champ.wins} wins` : 'Hall of Fame, records and rivalries'}
                    </Text>
                </View>
                <Text style={styles.bannerGo}>›</Text>
            </TouchableOpacity>
        );
    return (
        <TouchableOpacity style={styles.welcome} onPress={onPress} activeOpacity={0.85} accessibilityRole="button">
            <Text style={styles.welcomeKicker}>👋 WELCOME BACK</Text>
            <Text style={styles.welcomeTitle}>{crew.name}</Text>
            <Text style={styles.welcomeSub}>
                Night {night} together · last played {ago(crew.lastAt)}
            </Text>
            <View style={styles.faces}>
                {here.slice(0, 7).map((p) => (
                    <View key={p.id} style={styles.face}>
                        <PixelAvatar avatar={avatarIdFor(p, group.players)} size={30} />
                    </View>
                ))}
            </View>
            <View style={styles.chips}>
                {champ && <Text style={styles.chip}>👑 Champion: {nameIn(crew, group, champ.uid)} ({champ.wins} wins)</Text>}
                {run && <Text style={styles.chip}>🔥 {nameIn(crew, group, run.uid)} has won {run.n} in a row</Text>}
                <Text style={styles.chip}>🏆 Hall of Fame ›</Text>
            </View>
        </TouchableOpacity>
    );
}

// ── 🏆 Hall of Fame ─────────────────────────────────────────────────
const AWARDS: { id: string; emoji: string; title: string }[] = [
    { id: 'pokerFace', emoji: '🎭', title: 'Hardest to read' },
    { id: 'openBook', emoji: '📖', title: 'Easiest to read' },
];

export function CrewSheet({ crew, group, playerId, visible, onClose }: { crew: Crew; group: Group; playerId: string; visible: boolean; onClose: () => void }) {
    const isHost = group.hostId === playerId;
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(crew.name);
    useEffect(() => {
        if (visible) {
            setEditing(false);
            setName(crew.name);
        }
    }, [visible, crew.name]);
    const records = (Object.entries(crew.records) as [GameType, NonNullable<Crew['records'][GameType]>][]).filter(([g]) => RECORDS[g]);
    const mostWins = (Object.entries(crew.gameWins) as [GameType, Record<string, number>][])
        .map(([g, w]) => {
            const top = Object.entries(w).sort((a, b) => b[1] - a[1])[0];
            return top ? { g, uid: top[0], n: top[1] } : null;
        })
        .filter((x): x is { g: GameType; uid: string; n: number } => !!x && x.n >= 2);
    const here = group.players.map((p) => p.id);
    const rivals = rivalries(crew, here).length ? rivalries(crew, here) : rivalries(crew);
    const champ = champion(crew);
    const COLORS = ['#F4A261', '#5FA8D3', '#7BC47F', '#F28AB2', '#B39DDB', '#FFD166'];

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.overlay}>
                <Pressable style={{ flex: 1, minHeight: 60 }} onPress={onClose} />
                <View style={styles.sheet}>
                    <View style={styles.handle} />
                    <View style={styles.header}>
                        {editing ? (
                            <TextInput
                                style={styles.nameInput}
                                value={name}
                                onChangeText={setName}
                                maxLength={30}
                                autoFocus
                                returnKeyType="done"
                                onSubmitEditing={async () => {
                                    await renameCrew(crew.id, name).catch(() => {});
                                    setEditing(false);
                                }}
                            />
                        ) : (
                            <TouchableOpacity style={{ flex: 1 }} disabled={!isHost} onPress={() => setEditing(true)}>
                                <Text style={styles.title} numberOfLines={1}>
                                    🏆 {crew.name}
                                    {isHost ? <Text style={styles.edit}>  ✎</Text> : null}
                                </Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity onPress={onClose} hitSlop={12}>
                            <Text style={styles.close}>✕</Text>
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.meta}>
                        {crew.nights} night{crew.nights === 1 ? '' : 's'} · {crew.games} game{crew.games === 1 ? '' : 's'} · {crew.members.length} players
                        {champ ? ` · 👑 ${nameIn(crew, group, champ.uid)}` : ''}
                    </Text>
                    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
                        <Text style={styles.label}>HALL OF FAME</Text>
                        <View style={styles.card}>
                            {records.length === 0 && mostWins.length === 0 && <Text style={styles.empty}>No records yet. Finish a game to set the first ones.</Text>}
                            {records.map(([g, r]) => (
                                <Row key={g} emoji={gameOf(g)?.emoji ?? '🎮'} title={`${gameOf(g)?.name ?? g}: ${RECORDS[g]!.label.toLowerCase()}`} sub={`${nameIn(crew, group, r.uid)} · ${short(r.at)}`} value={RECORDS[g]!.fmt(r.score)} gold />
                            ))}
                            {mostWins.map((m) => (
                                <Row key={`w-${m.g}`} emoji={gameOf(m.g)?.emoji ?? '🎮'} title={`Most ${gameOf(m.g)?.name ?? m.g} wins`} sub={nameIn(crew, group, m.uid)} value={String(m.n)} />
                            ))}
                            {Object.entries(TALLIES).map(([k, t]) => {
                                const top = topTally(crew, k);
                                return top ? <Row key={`t-${k}`} emoji={t.emoji} title={t.crew} sub={nameIn(crew, group, top.uid)} value={String(top.n)} /> : null;
                            })}
                            {AWARDS.map((a) => {
                                const t = topFor(crew, a.id);
                                return t ? <Row key={a.id} emoji={a.emoji} title={a.title} sub={`${nameIn(crew, group, t.uid)} · ${t.n}×`} value={String(t.n)} /> : null;
                            })}
                        </View>
                        {rivals.length > 0 && (
                            <>
                                <Text style={styles.label}>RIVALRIES</Text>
                                <View style={styles.card}>
                                    {rivals.map((r, i) => {
                                        const tot = r.aWins + r.bWins || 1;
                                        return (
                                            <View key={`${r.a}${r.b}`} style={[styles.vs, i === rivals.length - 1 && { borderBottomWidth: 0 }]}>
                                                <Text style={styles.vsName} numberOfLines={1}>
                                                    {nameIn(crew, group, r.a)}
                                                </Text>
                                                <View style={styles.bar}>
                                                    <View style={{ flex: r.aWins / tot, backgroundColor: COLORS[(i * 2) % COLORS.length] }} />
                                                    <View style={{ flex: r.bWins / tot, backgroundColor: COLORS[(i * 2 + 1) % COLORS.length] }} />
                                                </View>
                                                <Text style={[styles.vsName, { textAlign: 'right' }]} numberOfLines={1}>
                                                    {nameIn(crew, group, r.b)}
                                                </Text>
                                                <Text style={styles.vsScore}>
                                                    {r.aWins}–{r.bWins}
                                                </Text>
                                            </View>
                                        );
                                    })}
                                </View>
                                <Text style={styles.help}>Head to head: who finished higher, in every game you both played.</Text>
                            </>
                        )}
                        <Text style={styles.help}>
                            A crew is the same core people playing again (3 or more, most of the table), whatever the group code or the names.
                        </Text>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const Row = ({ emoji, title, sub, value, gold }: { emoji: string; title: string; sub: string; value: string; gold?: boolean }) => (
    <View style={styles.row}>
        <Text style={styles.rowEmoji}>{emoji}</Text>
        <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle} numberOfLines={2}>
                {title}
            </Text>
            <Text style={styles.rowSub}>{sub}</Text>
        </View>
        <Text style={[styles.rowValue, gold && { color: '#B8913F' }]}>{value}</Text>
    </View>
);

// ── 🏆 A crew record just fell: everyone sees it once ─────────────────
const SEEN_KEY = 'recordNewsSeen';
export function RecordMoment({ news, group }: { news?: RecordNews | null; group: Group }) {
    const [show, setShow] = useState<RecordNews | null>(null);
    const pop = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (!news || Date.now() - news.at > 15 * 60 * 1000) return;
        let live = true;
        AsyncStorage.getItem(SEEN_KEY).then((seen) => {
            if (!live || seen === news.key) return;
            setShow(news);
            AsyncStorage.setItem(SEEN_KEY, news.key).catch(() => {});
            pop.setValue(0);
            Animated.spring(pop, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }).start();
        });
        return () => {
            live = false;
        };
    }, [news?.key]);
    if (!show) return null;
    const def = gameOf(show.game);
    const spec = RECORDS[show.game];
    const fmt = (n: number) => (spec ? spec.fmt(n) : String(n));
    const who = group.players.find((p) => p.id === show.uid);
    return (
        <Modal visible transparent animationType="fade" onRequestClose={() => setShow(null)}>
            <Pressable style={styles.momentBack} onPress={() => setShow(null)}>
                <Animated.View style={[styles.moment, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}>
                    <Text style={styles.momentTrophy}>🏆</Text>
                    <Text style={styles.momentTitle}>New crew record!</Text>
                    <Text style={styles.momentSub}>
                        {def?.emoji} {def?.name}: {spec?.label.toLowerCase() ?? 'best'}, ever, in this crew
                    </Text>
                    <Text style={styles.momentNum}>{fmt(show.score)}</Text>
                    <View style={styles.momentWho}>
                        {who && <PixelAvatar avatar={avatarIdFor(who, group.players)} size={36} />}
                        <View>
                            <Text style={styles.momentName}>{who?.name ?? show.name}</Text>
                            {show.prev && (
                                <Text style={styles.momentPrev}>
                                    beat {show.prev.uid === show.uid ? 'their own' : `${show.prev.name}'s`} {fmt(show.prev.score)} from {short(show.prev.at)}
                                </Text>
                            )}
                        </View>
                    </View>
                    <TouchableOpacity style={styles.momentBtn} onPress={() => setShow(null)}>
                        <Text style={styles.momentBtnText}>Nice! 🎉</Text>
                    </TouchableOpacity>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

// ── ⭐ My own new best: a quiet toast ─────────────────────────────────
export function BestToast({ best, onDone }: { best: PersonalBest | null; onDone: () => void }) {
    const y = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (!best) return;
        y.setValue(0);
        Animated.sequence([
            Animated.timing(y, { toValue: 1, duration: 250, useNativeDriver: true }),
            Animated.delay(4500),
            Animated.timing(y, { toValue: 0, duration: 250, useNativeDriver: true }),
        ]).start(() => onDone());
    }, [best]);
    if (!best) return null;
    const spec = RECORDS[best.game];
    const def = gameOf(best.game);
    return (
        <Animated.View
            pointerEvents="none"
            style={[styles.toast, { opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }]}
        >
            <Text style={styles.toastTitle}>⭐ New personal best!</Text>
            <Text style={styles.toastSub}>
                {def?.emoji} {def?.name}: {spec ? spec.fmt(best.score) : best.score} (was {spec ? spec.fmt(best.prev) : best.prev})
            </Text>
        </Animated.View>
    );
}

const NAVY = '#1A1A2E';
const styles = StyleSheet.create({
    welcome: { backgroundColor: '#2A2450', borderRadius: 20, padding: 16, marginBottom: 12 },
    welcomeKicker: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
    welcomeTitle: { color: '#fff', fontSize: 21, fontWeight: '900', marginTop: 2 },
    welcomeSub: { color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: 2 },
    faces: { flexDirection: 'row', marginTop: 10 },
    face: { marginRight: -6, borderRadius: 9, borderWidth: 2, borderColor: '#fff', overflow: 'hidden' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
    chip: { color: '#fff', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, fontSize: 12, fontWeight: '800', overflow: 'hidden' },
    banner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#2A2450', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 10 },
    bannerEmoji: { fontSize: 22 },
    bannerTitle: { color: '#fff', fontSize: 14, fontWeight: '900' },
    bannerSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 1 },
    bannerGo: { color: '#fff', fontSize: 22, fontWeight: '700' },
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
    sheet: { maxHeight: '88%', backgroundColor: '#F7F7FA', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 10 },
    handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D5D5DE', marginBottom: 10 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    title: { color: NAVY, fontSize: 20, fontWeight: '900' },
    edit: { color: '#AAA', fontSize: 16 },
    nameInput: { flex: 1, backgroundColor: '#fff', borderWidth: 2, borderColor: NAVY, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, fontSize: 18, fontWeight: '800', color: NAVY },
    close: { fontSize: 18, color: '#888', fontWeight: '700' },
    meta: { color: '#888', fontSize: 12.5, marginTop: 4 },
    label: { color: '#888', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 16, marginBottom: 8 },
    card: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#ECECF2', paddingHorizontal: 12 },
    empty: { color: '#999', fontSize: 13, paddingVertical: 14 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderColor: '#F0F0F4' },
    rowEmoji: { fontSize: 20, width: 26, textAlign: 'center' },
    rowTitle: { color: NAVY, fontSize: 14, fontWeight: '800' },
    rowSub: { color: '#999', fontSize: 11.5, fontWeight: '600', marginTop: 1 },
    rowValue: { color: NAVY, fontSize: 15, fontWeight: '900' },
    vs: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, borderBottomWidth: 1, borderColor: '#F0F0F4' },
    vsName: { width: 64, color: NAVY, fontWeight: '900', fontSize: 13.5 },
    bar: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row', backgroundColor: '#E9E9F0' },
    vsScore: { width: 40, textAlign: 'right', color: '#888', fontWeight: '800', fontSize: 12.5 },
    help: { color: '#999', fontSize: 12, lineHeight: 17, marginTop: 8 },
    momentBack: { flex: 1, backgroundColor: 'rgba(10,10,25,0.6)', justifyContent: 'center', padding: 22 },
    moment: { backgroundColor: '#fff', borderRadius: 24, padding: 22, alignItems: 'center' },
    momentTrophy: { fontSize: 58 },
    momentTitle: { color: NAVY, fontSize: 24, fontWeight: '900', marginTop: 4 },
    momentSub: { color: '#888', fontSize: 13, textAlign: 'center', marginTop: 4 },
    momentNum: { color: '#B8913F', fontSize: 44, fontWeight: '900', marginVertical: 6 },
    momentWho: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    momentName: { color: NAVY, fontSize: 17, fontWeight: '900' },
    momentPrev: { color: '#888', fontSize: 12.5 },
    momentBtn: { alignSelf: 'stretch', backgroundColor: NAVY, borderRadius: 16, paddingVertical: 14, alignItems: 'center', marginTop: 16 },
    momentBtnText: { color: '#fff', fontSize: 16, fontWeight: '900' },
    toast: { position: 'absolute', top: 56, left: 16, right: 16, backgroundColor: '#FFF4D6', borderRadius: 16, borderWidth: 1, borderColor: '#F0DFAE', padding: 12, zIndex: 50, elevation: 8 },
    toastTitle: { color: NAVY, fontSize: 15, fontWeight: '900' },
    toastSub: { color: '#8A7440', fontSize: 13, marginTop: 2 },
});
