// src/games/money-laundromat/MlFlowScreen.tsx
// 🧺 Money Laundromat: picks the screen for the game's phase.
import { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Alert } from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RouteProp } from "@react-navigation/native";
import { RootStackParamList } from "../../../App";
import { useGroup } from "../../shared/hooks/useGroup";
import { registerGameCloser, useMinimizableGame } from "../../shared/hooks/useMinimizableGame";
import { useHostFailover } from "../../shared/hooks/useHostFailover";
import { syncServerTimeOffset } from "../../shared/firebase/time";
import { returnToMenu } from "../../shared/firebase/groups";
import { isMlState } from "./logic/game";
import { useMlTicker } from "./logic/useMl";
import { ML, display } from "./theme";
import MlLobbyScreen from "./screens/MlLobbyScreen";
import MlBoardScreen from "./screens/MlBoardScreen";
import MlTileScreen from "./screens/MlTileScreen";
import MlFinalScreen from "./screens/MlFinalScreen";

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "MlFlow">;
  route: RouteProp<RootStackParamList, "MlFlow">;
};

export default function MlFlowScreen({ navigation, route }: Props) {
  const { groupId, playerId } = route.params;
  const { group, loading } = useGroup(groupId);
  const gs = group && isMlState(group.gameState) ? group.gameState : null;
  const isHost = group?.hostId === playerId;
  useHostFailover(group, playerId);
  useMlTicker(group, gs, playerId);

  useEffect(() => {
    syncServerTimeOffset(groupId);
  }, [groupId]);

  // Back / swipe minimises this game; game over takes it away.
  useMinimizableGame(navigation, route, group, "money-laundromat", groupId, playerId);

  // Android back: the host can end the game; others are told to ask.
  const alertOpen = useRef(false);
  useEffect(() => {
    const sub = registerGameCloser(groupId, () => {
      if (!group || alertOpen.current) return true;
      alertOpen.current = true;
      const done = () => {
        alertOpen.current = false;
      };
      if (isHost) {
        Alert.alert(
          "End Money Laundromat?",
          "Everyone goes back to the Game Menu. No leaderboard points are added.",
          [
            { text: "Stay", style: "cancel", onPress: done },
            { text: "End Game", style: "destructive", onPress: async () => { done(); await returnToMenu(group.id); } },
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
        <Text style={display(18)}>Loading…</Text>
      </View>
    );
  }
  if (group.currentGame === "menu") return null;
  if (!gs) return <MlLobbyScreen group={group} playerId={playerId} />;
  if (gs.phase === "board") return <MlBoardScreen group={group} gs={gs} playerId={playerId} />;
  if (gs.phase === "final") return <MlFinalScreen group={group} gs={gs} playerId={playerId} />;
  return <MlTileScreen group={group} gs={gs} playerId={playerId} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: ML.bg, alignItems: "center", justifyContent: "center" },
});
