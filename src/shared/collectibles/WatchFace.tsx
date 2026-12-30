// ⏱️ A Stop the Timer watch face (the STOP button's skin), any size.
// "classic" is the plain red button.
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { WATCH_ART, WATCH_LABEL } from "./watchArt";

export const WatchFace = memo(function WatchFace({ skin, size, label = "STOP" }: { skin?: string; size: number; label?: string | null }) {
  const art = skin ? WATCH_ART[skin] : undefined;
  const l = WATCH_LABEL[art ? skin! : "classic"];
  return (
    <View style={{ width: size, height: size }}>
      {art ? (
        <SvgXml xml={art} width={size} height={size} />
      ) : (
        <View style={[styles.classic, { width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(2, size * 0.02) }]} />
      )}
      {!!label && (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center" }]} pointerEvents="none">
          <Text
            style={{
              position: "absolute",
              top: size * l.top - size * (l.size ?? 0.16) * 0.62,
              color: l.color,
              fontSize: size * (l.size ?? 0.16),
              fontWeight: "900",
              letterSpacing: size * 0.018,
            }}
          >
            {label}
          </Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  classic: { backgroundColor: "#E63946", borderColor: "#FF6B75" },
});
