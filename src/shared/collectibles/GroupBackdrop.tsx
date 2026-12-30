// 👥 Full-screen backdrops from group items: the card table behind Card
// Stats Callout. Classic (or not owned) is the plain colour.
import { memo, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { SvgXml } from "react-native-svg";
import { tableBackdropXml } from "./groupArt";

const Art = memo(function Art({ skin, w, h }: { skin: string; w: number; h: number }) {
  const xml = tableBackdropXml(skin, Math.round(w), Math.round(h));
  return xml ? <SvgXml xml={xml} width={w} height={h} style={StyleSheet.absoluteFill} /> : null;
});

export function TableBackdrop({ skin, base, children }: { skin: string; base: string; children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  return (
    <View style={{ flex: 1, backgroundColor: base }}>
      {skin !== "classic" && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Art skin={skin} w={width} h={height} />
        </View>
      )}
      {children}
    </View>
  );
}
