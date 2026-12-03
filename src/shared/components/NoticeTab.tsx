// src/shared/components/NoticeTab.tsx
// A notice that never gets in the way: it shows as a banner near the top,
// then tucks itself into a small ⚠️ tab on the left edge after a few seconds
// (or straight away when tapped). Tapping the tab opens it again. A new
// notice (`resetKey` changes) opens it again too.
import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
    text: string;
    tone?: 'red' | 'grey';
    badge?: string;          // shown on the tucked-away tab, e.g. the number of people
    resetKey?: string;
    autoHideMs?: number;
};

export default function NoticeTab({ text, tone = 'red', badge, resetKey = '', autoHideMs = 5000 }: Props) {
    const insets = useSafeAreaInsets();
    const [open, setOpen] = useState(true);
    useEffect(() => setOpen(true), [resetKey]);
    useEffect(() => {
        if (!open) return;
        const t = setTimeout(() => setOpen(false), autoHideMs);
        return () => clearTimeout(t);
    }, [open, resetKey, autoHideMs]);
    const grey = tone === 'grey';

    if (!open) {
        return (
            <TouchableOpacity
                style={[styles.tab, grey && styles.greyBox, { top: insets.top + 140 }]}
                onPress={() => setOpen(true)}
                accessibilityLabel={`Show notice: ${text}`}
                hitSlop={8}
            >
                <Text style={styles.tabText}>⚠️</Text>
                {!!badge && <Text style={styles.tabBadge}>{badge}</Text>}
            </TouchableOpacity>
        );
    }
    return (
        <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 64 }]}>
            <TouchableOpacity activeOpacity={0.85} onPress={() => setOpen(false)} style={[styles.banner, grey && styles.greyBox]} accessibilityLabel="Hide notice">
                <Text style={styles.text}>⚠️ {text}</Text>
                <Text style={styles.hide}>Tap to tuck away</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 50 },
    banner: { backgroundColor: '#3A1712F2', borderColor: '#D2553F', borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, maxWidth: 420 },
    greyBox: { backgroundColor: '#1F2430F2', borderColor: '#8A93A6' },
    text: { color: '#FFE3DA', fontSize: 13, fontWeight: '800', textAlign: 'center' },
    hide: { color: '#FFE3DA99', fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 2 },
    tab: {
        position: 'absolute',
        left: 0,
        zIndex: 50,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: '#3A1712F2',
        borderColor: '#D2553F',
        borderWidth: 1,
        borderLeftWidth: 0,
        borderTopRightRadius: 14,
        borderBottomRightRadius: 14,
        paddingVertical: 7,
        paddingLeft: 6,
        paddingRight: 9,
    },
    tabText: { fontSize: 14 },
    tabBadge: { color: '#FFE3DA', fontSize: 12, fontWeight: '900' },
});
