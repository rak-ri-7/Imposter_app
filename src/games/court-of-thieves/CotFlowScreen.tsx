// src/games/court-of-thieves/CotFlowScreen.tsx
// ⚖️ Court of Thieves: the welcome lobby, then the live house. The game runs
// on the game server (live-worker/); the group doc only keeps the
// leaderboard straight. Back / swipe minimises like every game; the host can
// send everyone back to the menu.
import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Alert } from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RouteProp } from "@react-navigation/native";
import { RootStackParamList } from "../../../App";
import { useGroup } from "../../shared/hooks/useGroup";
import { registerGameCloser, useMinimizableGame } from "../../shared/hooks/useMinimizableGame";
import { useHostFailover } from "../../shared/hooks/useHostFailover";
import { returnToMenu } from "../../shared/firebase/groups";
import CotWelcome from "./CotWelcome";
import CotHouse from "./CotHouse";

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "CotFlow">;
  route: RouteProp<RootStackParamList, "CotFlow">;
};

export default function CotFlowScreen({ navigation, route }: Props) {
  const { groupId, playerId } = route.params;
  const { group, loading } = useGroup(groupId);
  useHostFailover(group, playerId);
  useMinimizableGame(navigation, route, group, "court-of-thieves", groupId, playerId);
  const [inHouse, setInHouse] = useState(false);
  const isHost = group?.hostId === playerId;
  const me = group?.players.find((p) => p.id === playerId);

  // Android back: the host can close the game for everyone.
  const alertOpen = useRef(false);
  useEffect(() => {
    const sub = registerGameCloser(groupId, () => {
      if (!group || alertOpen.current) return true;
      alertOpen.current = true;
      const done = () => { alertOpen.current = false; };
      if (isHost) {
        Alert.alert(
          "End Court of Thieves?",
          "Everyone goes back to the menu. A session in progress is called off with no points.",
          [
            { text: "Keep playing", style: "cancel", onPress: done },
            { text: "End game", style: "destructive", onPress: async () => { done(); await returnToMenu(group.id); } },
          ],
          { cancelable: true, onDismiss: done },
        );
      } else {
        Alert.alert("Game in progress", "Only the host can end the game.", [{ text: "OK", onPress: done }]);
      }
      return true;
    });
    return () => sub.remove();
  }, [group?.id, isHost]);

  if (loading || !group) {
    return (
      <View style={styles.center}>
        <Text style={styles.loading}>Loading…</Text>
      </View>
    );
  }
  if (group.currentGame === "menu") return null;

  if (inHouse && me) {
    return (
      <CotHouse
        groupId={group.id}
        name={me.name}
        isHost={isHost}
        groupIds={group.players.map((p) => p.id)}
        onLeave={() => setInHouse(false)}
      />
    );
  }
  return <CotWelcome group={group} playerId={playerId} isHost={isHost} onEnter={() => setInHouse(true)} onMenu={() => returnToMenu(group.id)} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: "#2B2440", alignItems: "center", justifyContent: "center", padding: 24 },
  loading: { color: "#FFF", fontSize: 16, textAlign: "center" },
});
