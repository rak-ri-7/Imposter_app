// 🏆 The records part of "👤 You": all-time numbers, the trophy shelf,
// personal bests and the player tag. Everything here follows the player
// across groups (it's on their profile, not on the group).
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getProfile, type Profile } from '../firebase/profiles';
import { games } from '../../games/registry';
import { num, RECORDS, TALLIES, totalWins, trophiesOf } from './logic';
import { myTag, TAG_CHANGED_KEY } from './store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import RestoreSheet from './RestoreSheet';
import type { GameType } from '../types';

const gameOf = (id: string) => games.find((g) => g.id === id);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (at: number) => {
    const d = new Date(at);
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

export default function RecordsPanel({ playerId, open }: { playerId: string; open: boolean }) {
    const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
    const [tag, setTag] = useState<string | null>(null);
    // The tag was just replaced by a longer, safer one: the old one no longer works.
    const [tagChanged, setTagChanged] = useState(false);
    const [restoring, setRestoring] = useState(false);

    const load = () => {
        getProfile(playerId).then(setProfile).catch(() => setProfile(null));
        myTag(playerId)
            .then(async (t) => {
                setTag(t);
                setTagChanged((await AsyncStorage.getItem(TAG_CHANGED_KEY)) === '1');
            })
            .catch(() => setTag(null));
    };
    useEffect(() => {
        if (open) load();
    }, [open, playerId]);

    if (profile === undefined) return <ActivityIndicator style={{ marginVertical: 16 }} color="#C9A45C" />;
    const rec = profile?.records ?? {};
    const total = profile?.total ?? 0;
    const trophies = trophiesOf(rec, total);
    const earned = trophies.filter((t) => t.n > 0);
    const shelf = [...earned, ...trophies.filter((t) => t.n === 0)];
    const bests = (Object.entries(rec.bests ?? {}) as [GameType, { score: number; at: number }][])
        .filter(([g]) => RECORDS[g])
        .sort((a, b) => b[1].at - a[1].at);
    // Games with no score to compare: just their wins
    const winOnly = (Object.entries(rec.wins ?? {}) as [GameType, number][]).filter(([g, n]) => !RECORDS[g] && n > 0);
    const tallies = Object.entries(rec.tallies ?? {}).filter(([k, n]) => TALLIES[k] && n > 0);
    const statRows = [
        ...winOnly.map(([g, n]) => ({ key: `w-${g}`, emoji: gameOf(g)?.emoji ?? '🎮', title: gameOf(g)?.name ?? g, sub: g === 'stop-the-timer' || g === 'imposter' ? 'rounds won' : 'games won', value: num(n) })),
        ...tallies.map(([k, n]) => ({ key: `t-${k}`, emoji: TALLIES[k].emoji, title: TALLIES[k].mine, sub: gameOf(TALLIES[k].game)?.name ?? '', value: num(n) })),
    ];
    const since = rec.firstAt ? `since ${MONTHS[new Date(rec.firstAt).getMonth()]} ${new Date(rec.firstAt).getFullYear()}` : '';

    return (
        <View>
            <Text style={styles.label}>ALL TIME{since ? ` · ${since.toUpperCase()}` : ''}</Text>
            <View style={styles.stats}>
                <Stat n={num(total)} label="points" />
                <Stat n={num(totalWins(rec))} label="wins 🥇" />
                <Stat n={num(rec.streak?.best ?? 0)} label="best run 🔥" />
                <Stat n={num(rec.nights ?? 0)} label="game nights" />
            </View>

            <Text style={styles.label}>
                TROPHY SHELF · {earned.length} OF {trophies.length}
            </Text>
            <View style={styles.shelf}>
                {shelf.map((t) => (
                    <TouchableOpacity
                        key={t.id}
                        style={[styles.troph, t.n === 0 && styles.locked]}
                        onPress={() => Alert.alert(`${t.emoji} ${t.name}`, t.n > 0 ? `${t.how}.${t.n > 1 ? ` You've done it ${t.n} times.` : ''}` : `Not yet: ${t.how.toLowerCase()}.`)}
                        accessibilityLabel={`${t.name}${t.n > 0 ? ', earned' : ', not yet'}`}
                    >
                        {t.n > 1 && (
                            <View style={styles.count}>
                                <Text style={styles.countText}>×{t.n}</Text>
                            </View>
                        )}
                        <Text style={styles.trophEmoji}>{t.emoji}</Text>
                        <Text style={styles.trophName} numberOfLines={2}>
                            {t.name}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {(bests.length > 0 || statRows.length === 0) && <Text style={styles.label}>PERSONAL BESTS</Text>}
            {bests.length === 0 && statRows.length > 0 ? null : bests.length === 0 ? (
                <Text style={styles.help}>Finish a game and your best scores show up here, whichever group you play in.</Text>
            ) : (
                <View style={styles.card}>
                    {bests.map(([g, b], i) => {
                        const def = gameOf(g);
                        return (
                            <View key={g} style={[styles.row, i === bests.length - 1 && { borderBottomWidth: 0 }]}>
                                <Text style={styles.rowEmoji}>{def?.emoji ?? '🎮'}</Text>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.rowTitle}>{def?.name ?? g}</Text>
                                    <Text style={styles.rowSub}>
                                        {RECORDS[g]!.label.toLowerCase()} · {short(b.at)}
                                        {rec.wins?.[g] ? ` · ${rec.wins[g]} win${rec.wins[g] === 1 ? '' : 's'}` : ''}
                                    </Text>
                                </View>
                                <Text style={styles.rowValue}>{RECORDS[g]!.fmt(b.score)}</Text>
                            </View>
                        );
                    })}
                </View>
            )}

            {statRows.length > 0 && (
                <>
                    <Text style={styles.label}>YOUR STATS</Text>
                    <View style={styles.card}>
                        {statRows.map((r, i) => (
                            <View key={r.key} style={[styles.row, i === statRows.length - 1 && { borderBottomWidth: 0 }]}>
                                <Text style={styles.rowEmoji}>{r.emoji}</Text>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.rowTitle}>{r.title}</Text>
                                    {!!r.sub && <Text style={styles.rowSub}>{r.sub}</Text>}
                                </View>
                                <Text style={[styles.rowValue, { color: NAVY }]}>{r.value}</Text>
                            </View>
                        ))}
                    </View>
                </>
            )}

            <Text style={styles.label}>🏷️ PLAYER TAG</Text>
            <View style={styles.tagCard}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.tag} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                        {tag ?? '····-····-····'}
                    </Text>
                    <Text style={styles.tagSub}>
                        {tagChanged
                            ? 'Your tag got longer and safer. The old one no longer works, so save this one.'
                            : 'Your key to these records on a new phone. Keep it somewhere safe.'}
                    </Text>
                </View>
                {tag && (
                    <TouchableOpacity
                        style={styles.shareBtn}
                        onPress={async () => {
                            await Share.share({ message: `My player tag for What Game Are We Playing Today?: ${tag}` });
                            await AsyncStorage.removeItem(TAG_CHANGED_KEY);
                            setTagChanged(false);
                        }}
                    >
                        <Text style={styles.shareText}>Save</Text>
                    </TouchableOpacity>
                )}
            </View>
            <TouchableOpacity onPress={() => setRestoring(true)}>
                <Text style={styles.link}>New phone? Bring your records over</Text>
            </TouchableOpacity>
            <RestoreSheet
                visible={restoring}
                playerId={playerId}
                onClose={() => setRestoring(false)}
                onDone={() => {
                    setRestoring(false);
                    load();
                }}
            />
        </View>
    );
}

const Stat = ({ n, label }: { n: string; label: string }) => (
    <View style={styles.stat}>
        <Text style={styles.statN} numberOfLines={1} adjustsFontSizeToFit>
            {n}
        </Text>
        <Text style={styles.statL}>{label}</Text>
    </View>
);

const NAVY = '#1A1A2E';
const GOLD = '#C9A45C';
const styles = StyleSheet.create({
    label: { color: '#888', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 16, marginBottom: 8 },
    help: { color: '#999', fontSize: 12, lineHeight: 17 },
    stats: { flexDirection: 'row', gap: 6 },
    stat: { flex: 1, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ECECF2', paddingVertical: 10, alignItems: 'center' },
    statN: { color: NAVY, fontSize: 20, fontWeight: '900' },
    statL: { color: '#888', fontSize: 10.5, fontWeight: '700', marginTop: 1 },
    shelf: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    troph: { width: '23.5%', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ECECF2', paddingVertical: 8, paddingHorizontal: 3, alignItems: 'center' },
    locked: { opacity: 0.32 },
    trophEmoji: { fontSize: 24 },
    trophName: { color: '#555', fontSize: 10, fontWeight: '800', textAlign: 'center', marginTop: 2, lineHeight: 12 },
    count: { position: 'absolute', top: 4, right: 4, backgroundColor: GOLD, borderRadius: 8, paddingHorizontal: 5 },
    countText: { color: '#fff', fontSize: 10, fontWeight: '900' },
    card: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#ECECF2', paddingHorizontal: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderColor: '#F0F0F4' },
    rowEmoji: { fontSize: 20, width: 26, textAlign: 'center' },
    rowTitle: { color: NAVY, fontSize: 14, fontWeight: '800' },
    rowSub: { color: '#999', fontSize: 11, fontWeight: '600', marginTop: 1 },
    rowValue: { color: '#B8913F', fontSize: 15, fontWeight: '900' },
    tagCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF4D6', borderRadius: 16, borderWidth: 1, borderColor: '#F0DFAE', padding: 12 },
    tag: { color: NAVY, fontSize: 20, fontWeight: '900', letterSpacing: 1.5, fontFamily: 'monospace' },
    tagSub: { color: '#8A7440', fontSize: 11.5, marginTop: 2, lineHeight: 15 },
    shareBtn: { backgroundColor: NAVY, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
    shareText: { color: '#fff', fontWeight: '800', fontSize: 13 },
    link: { color: NAVY, fontSize: 13, fontWeight: '800', textDecorationLine: 'underline', textAlign: 'center', paddingVertical: 10 },
});
