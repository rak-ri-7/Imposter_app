// 🏷️ New phone: type your player tag, check it's you, bring your records over.
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { cleanTag, num, totalWins, trophiesOf } from './logic';
import { claimTag, lookupTag, type TagLookup } from './store';

type Props = { visible: boolean; playerId: string; onClose: () => void; onDone: () => void };

export default function RestoreSheet({ visible, playerId, onClose, onDone }: Props) {
    const [raw, setRaw] = useState('');
    const [busy, setBusy] = useState(false);
    const [found, setFound] = useState<TagLookup | undefined>(undefined);
    const [err, setErr] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    useEffect(() => {
        if (!visible) return;
        setRaw('');
        setFound(undefined);
        setErr(null);
        setDone(false);
    }, [visible]);

    const tag = cleanTag(raw);
    const look = async () => {
        if (!tag || busy) return;
        setBusy(true);
        setErr(null);
        try {
            const r = await lookupTag(tag);
            if (!r) setErr("No player has that tag. Check it and try again.");
            else if (r.uid === playerId) setErr("That's this phone's own tag: your records are already here.");
            setFound(r && r.uid !== playerId ? r : undefined);
        } catch {
            setErr("Couldn't check right now. Check your connection.");
        } finally {
            setBusy(false);
        }
    };
    const claim = async () => {
        if (busy) return;
        setBusy(true);
        setErr(null);
        try {
            const r = await claimTag(tag, playerId);
            if (r === 'ok') setDone(true);
            else setErr(r === 'mine' ? 'Those records are already on this phone.' : 'That tag has just been used on another phone.');
        } catch {
            setErr("Couldn't bring them over. Check your connection and try again.");
        } finally {
            setBusy(false);
        }
    };

    const p = found?.profile;
    const trophies = p ? trophiesOf(p.records ?? {}, p.total ?? 0).filter((t) => t.n > 0).length : 0;

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <Pressable style={{ flex: 1 }} onPress={onClose} />
                <View style={styles.sheet}>
                    <View style={styles.handle} />
                    {done ? (
                        <>
                            <Text style={styles.big}>🎉</Text>
                            <Text style={styles.title}>Welcome back{p?.realName || p?.lastName ? `, ${p.realName || p.lastName}` : ''}!</Text>
                            <Text style={styles.sub}>Your points, trophies and crews are on this phone now. Your old phone's record is retired.</Text>
                            <TouchableOpacity style={styles.btn} onPress={onDone}>
                                <Text style={styles.btnText}>Done</Text>
                            </TouchableOpacity>
                        </>
                    ) : (
                        <>
                            <Text style={styles.title}>New phone?</Text>
                            <Text style={styles.sub}>Type the player tag from your old phone (👤 You → Player tag) to bring your points, trophies and crews here.</Text>
                            <TextInput
                                style={styles.input}
                                value={raw}
                                onChangeText={(t) => {
                                    setRaw(t.toUpperCase().slice(0, 8));
                                    setFound(undefined);
                                    setErr(null);
                                }}
                                placeholder="ABCD-EFGH-JKMN"
                                placeholderTextColor="#BBB"
                                autoCapitalize="characters"
                                autoCorrect={false}
                                returnKeyType="search"
                                onSubmitEditing={look}
                            />
                            {err && <Text style={styles.err}>{err}</Text>}
                            {found && (
                                <View style={styles.found}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.foundName}>{[p?.lastName, p?.realName].filter(Boolean).join(' · ') || 'A player'}</Text>
                                        <Text style={styles.foundSub}>
                                            {num(p?.total ?? 0)} pts · {totalWins(p?.records ?? {})} wins · {trophies} troph{trophies === 1 ? 'y' : 'ies'}
                                        </Text>
                                    </View>
                                    <Text style={styles.ok}>✓ Found</Text>
                                </View>
                            )}
                            {found ? (
                                <TouchableOpacity style={[styles.btn, styles.gold]} onPress={claim} disabled={busy}>
                                    {busy ? <ActivityIndicator color="#1A1A2E" /> : <Text style={[styles.btnText, { color: '#1A1A2E' }]}>That's me, bring it over</Text>}
                                </TouchableOpacity>
                            ) : (
                                <TouchableOpacity style={[styles.btn, (!tag || busy) && styles.off]} onPress={look} disabled={!tag || busy}>
                                    {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Find my records</Text>}
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity onPress={onClose}>
                                <Text style={styles.cancel}>Not now</Text>
                            </TouchableOpacity>
                        </>
                    )}
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
    sheet: { backgroundColor: '#F7F7FA', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36, gap: 12 },
    handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D5D5DE' },
    big: { fontSize: 48, textAlign: 'center' },
    title: { color: '#1A1A2E', fontSize: 22, fontWeight: '900', textAlign: 'center' },
    sub: { color: '#777', fontSize: 14, lineHeight: 20, textAlign: 'center' },
    input: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#1A1A2E', borderRadius: 14, paddingVertical: 12, fontSize: 26, fontWeight: '900', letterSpacing: 4, textAlign: 'center', color: '#1A1A2E', fontFamily: 'monospace' },
    err: { color: '#C0392B', fontSize: 13, textAlign: 'center' },
    found: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ECECF2', padding: 12 },
    foundName: { color: '#1A1A2E', fontSize: 15, fontWeight: '900' },
    foundSub: { color: '#888', fontSize: 12, marginTop: 2 },
    ok: { color: '#1E8A4C', fontWeight: '900' },
    btn: { backgroundColor: '#1A1A2E', borderRadius: 16, paddingVertical: 15, alignItems: 'center' },
    gold: { backgroundColor: '#C9A45C' },
    off: { opacity: 0.4 },
    btnText: { color: '#fff', fontSize: 16, fontWeight: '900' },
    cancel: { color: '#888', fontWeight: '700', textAlign: 'center', paddingVertical: 4 },
});
