// src/shared/components/DroppedBanner.tsx
// A note at the top of a game saying who has dropped out (their phone
// stopped checking in, or they left the app), or that this phone is
// offline. It never blocks the game: it tucks itself away into a small ⚠️
// tab at the side after a few seconds, or when tapped, and the tab opens
// it again. `note` says what happens meanwhile.
import NoticeTab from './NoticeTab';

type Props = {
    names: string[];        // players who dropped out
    meOffline: boolean;     // this phone can't reach the server
    note?: string;          // e.g. "The timer carries on."
};

export default function DroppedBanner({ names, meOffline, note }: Props) {
    if (!meOffline && names.length === 0) return null;
    const list = names.length <= 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    const text = meOffline ? 'You’re offline. Reconnecting…' : `${list} dropped out.${note ? ` ${note}` : ''}`;
    return <NoticeTab text={text} tone={meOffline ? 'grey' : 'red'} badge={meOffline ? '📶' : String(names.length)} resetKey={meOffline ? 'off' : names.join(',')} />;
}
