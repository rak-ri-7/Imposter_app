// Ref types for native views. Since React Native 0.88, View and ScrollView are
// function components, so `useRef<View>` no longer names the native instance.
import type { ComponentRef } from "react";
import type { ScrollView, View } from "react-native";

export type ViewRef = ComponentRef<typeof View>;
export type ScrollRef = ComponentRef<typeof ScrollView>;
