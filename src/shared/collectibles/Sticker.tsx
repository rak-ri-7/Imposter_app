// 💬 One reaction sticker, drawn: a bold word on a colour, with an optional
// little icon, tilted a touch. Used in the tray, the shop and the pop-ups.
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { display } from "../theme/fonts";
import type { Sticker, StickerIcon } from "./stickers";

const I = (body: string) => `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const ICONS: Record<StickerIcon, string> = {
  eyes: I(`<ellipse cx="7" cy="12" rx="5" ry="7" fill="#fff" stroke="#1A1A2E" stroke-width="1.8"/><ellipse cx="17" cy="12" rx="5" ry="7" fill="#fff" stroke="#1A1A2E" stroke-width="1.8"/><circle cx="9" cy="13" r="2.4" fill="#1A1A2E"/><circle cx="19" cy="13" r="2.4" fill="#1A1A2E"/>`),
  tomb: I(`<path d="M4 22 L4 9 A8 8 0 0 1 20 9 L20 22 Z" fill="#E6EBF5" stroke="#1A1A2E" stroke-width="1.8"/><path d="M12 8 L12 16 M8.5 11 L15.5 11" stroke="#1A1A2E" stroke-width="2"/>`),
  flame: I(`<path d="M12 23 C 4 19, 5 11, 11 4 C 11 11, 16 11, 15 6 C 21 12, 20 20, 12 23 Z" fill="#FFE45C" stroke="#1A1A2E" stroke-width="1.8"/>`),
  star: I(`<path d="M12 2 l3 7 7.5 .8 -5.6 5 1.6 7.4 -6.5 -3.8 -6.5 3.8 1.6 -7.4 -5.6 -5 7.5 -.8z" fill="#FFF3A3" stroke="#1A1A2E" stroke-width="1.8"/>`),
  heart: I(`<path d="M12 21 C 3 15, 2 8, 7 6 C 10 5, 12 8, 12 8 C 12 8, 14 5, 17 6 C 22 8, 21 15, 12 21Z" fill="#FF5C7A" stroke="#1A1A2E" stroke-width="1.8"/>`),
};

export const StickerView = memo(function StickerView({ sticker, size = 1, tilt = -5 }: { sticker: Sticker; size?: number; tilt?: number }) {
  return (
    <View style={[styles.outer, { borderRadius: 14 * size, padding: 3 * size, transform: [{ rotate: `${tilt}deg` }] }]}>
      <View style={[styles.inner, { backgroundColor: sticker.color, borderRadius: 11 * size, paddingHorizontal: 12 * size, paddingVertical: 7 * size, gap: 5 * size }]}>
        {sticker.icon && <SvgXml xml={ICONS[sticker.icon]} width={20 * size} height={20 * size} />}
        <Text style={[styles.text, { fontSize: 17 * size }]}>{sticker.text}</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  outer: { backgroundColor: "#fff", shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  inner: { flexDirection: "row", alignItems: "center" },
  text: { ...display, color: "#1A1A2E" },
});
