import { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RootStackParamList } from "../../../App";
import {
  saveLocalSession,
  getLocalSession,
  getRoster,
  rememberPlayers,
  closeName,
  type RosterEntry,
} from "../utils/localSession";
import { display } from "../theme/fonts";
import BackLink from "../components/BackLink";
import { padBottom, useBottomInset } from "../hooks/useSafeBottom";

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "QuickPlaySetup">;
};

export default function QuickPlaySetupScreen({ navigation }: Props) {
  const bottomInset = useBottomInset(); // clear of the phone's bottom bar
  const [playerNames, setPlayerNames] = useState<string[]>(["", "", ""]);
  const [roster, setRoster] = useState<RosterEntry[]>([]); // 📇 played on this phone before

  useEffect(() => {
    loadExisting();
  }, []);

  const loadExisting = async () => {
    const session = await getLocalSession();
    // 📇 First time with the roster: start it from the current players
    let r = await getRoster().catch(() => [] as RosterEntry[]);
    if (r.length === 0 && session?.players.length) {
      await rememberPlayers(session.players).catch(() => {});
      r = await getRoster().catch(() => []);
    }
    setRoster(r);
    if (session && session.players.length > 0) {
      setPlayerNames(session.players.map((p) => p.name));
    }
  };

  // 📇 Tap a regular: into the first empty row, or a new one.
  const addRegular = (name: string) => {
    const empty = playerNames.findIndex((n) => !n.trim());
    if (empty >= 0) return updateName(empty, name);
    if (playerNames.length >= 8) return Alert.alert("That's 8 players", "Take someone off the list first.");
    setPlayerNames([...playerNames, name]);
  };
  const inList = new Set(playerNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const regulars = roster.filter((r) => !inList.has(r.name.toLowerCase()));
  const rosterNames = roster.map((r) => r.name);

  const addPlayer = () => {
    if (playerNames.length >= 8) return;
    setPlayerNames([...playerNames, ""]);
  };

  const removePlayer = (index: number) => {
    if (playerNames.length <= 2) return;
    setPlayerNames(playerNames.filter((_, i) => i !== index));
  };

  const updateName = (index: number, name: string) => {
    const updated = [...playerNames];
    updated[index] = name;
    setPlayerNames(updated);
  };

  const handleSave = async () => {
    const valid = playerNames.map((n) => n.trim()).filter((n) => n.length > 0);
    if (valid.length < 2) {
      return Alert.alert("Need at least 2 players");
    }
    if (new Set(valid).size !== valid.length) {
      return Alert.alert("Player names must be unique");
    }

    const existing = await getLocalSession();
    const existingScores: Record<string, number> = {};
    existing?.players.forEach((p) => {
      existingScores[p.name] = p.score;
    });
    // 📇 Regulars coming back get their points back
    const rosterScore = Object.fromEntries(roster.map((r) => [r.name.toLowerCase(), r.score]));

    const players = valid.map((name) => ({
      name,
      score: existingScores[name] ?? rosterScore[name.toLowerCase()] ?? 0,
    }));
    await saveLocalSession({ players });
    // Remember everyone: today's players, and anyone just taken off (with their points)
    await rememberPlayers([...(existing?.players ?? []).filter((p) => !valid.includes(p.name)), ...players]).catch(() => {});

    navigation.goBack();
  };

  const handleClearScores = () => {
    Alert.alert(
      "Clear Scores?",
      "This will reset all points to 0 but keep player names.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            await saveLocalSession({
              players: playerNames
                .map((n) => n.trim())
                .filter((n) => n.length > 0)
                .map((name) => ({ name, score: 0 })),
            });
            navigation.goBack();
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, padBottom(styles.container, bottomInset)]}>
      <BackLink dark onPress={() => navigation.goBack()} />

      <Text style={styles.title}>Players</Text>
      <Text style={styles.subtitle}>
        These names are used across all Quick Play games
      </Text>

      <ScrollView style={styles.list} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {regulars.length > 0 && (
          <>
            <Text style={styles.regularsLabel}>PLAYED ON THIS PHONE BEFORE · TAP TO ADD</Text>
            <View style={styles.regulars}>
              {regulars.map((r) => (
                <TouchableOpacity key={r.name} style={styles.regular} onPress={() => addRegular(r.name)}>
                  <Text style={styles.regularText}>{r.name}</Text>
                  {r.score > 0 && <Text style={styles.regularPts}>{r.score}</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
        {playerNames.map((name, index) => {
          const guess = name.trim() && !rosterNames.some((n) => n.toLowerCase() === name.trim().toLowerCase()) ? closeName(name, rosterNames) : null;
          return (
          <View key={index}>
          <View style={styles.nameRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{index + 1}</Text>
            </View>
            <TextInput
              style={styles.input}
              placeholder={`Player ${index + 1}`}
              placeholderTextColor="#888"
              value={name}
              onChangeText={(t) => updateName(index, t)}
              maxLength={16}
            />
            {playerNames.length > 2 && (
              <TouchableOpacity onPress={() => removePlayer(index)}>
                <Text style={styles.removeBtn}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
          {guess && !inListOther(playerNames, index, guess) && (
            <TouchableOpacity style={styles.guess} onPress={() => updateName(index, guess)}>
              <Text style={styles.guessText}>
                💡 Did you mean <Text style={styles.guessName}>{guess}</Text>? Tap to use the regular.
              </Text>
            </TouchableOpacity>
          )}
          </View>
          );
        })}

        {playerNames.length < 8 && (
          <TouchableOpacity style={styles.addBtn} onPress={addPlayer}>
            <Text style={styles.addBtnText}>+ Add Player</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
        <Text style={styles.saveBtnText}>Save Players →</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.clearBtn} onPress={handleClearScores}>
        <Text style={styles.clearBtnText}>Reset Scores</Text>
      </TouchableOpacity>
    </View>
  );
}

// Is this name already on another row?
const inListOther = (names: string[], index: number, name: string) =>
  names.some((n, i) => i !== index && n.trim().toLowerCase() === name.toLowerCase());

const styles = StyleSheet.create({
  regularsLabel: { color: "#888", fontSize: 11, fontWeight: "800", letterSpacing: 1.2, marginBottom: 8 },
  regulars: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 },
  regular: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#2A2A44", borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: "#3A3A5A" },
  regularText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  regularPts: { color: "#C9A45C", fontSize: 12, fontWeight: "800" },
  guess: { marginTop: -6, marginBottom: 10, marginLeft: 48 },
  guessText: { color: "#B8B8CC", fontSize: 12.5 },
  guessName: { color: "#FFC83D", fontWeight: "800" },
  container: {
    flex: 1,
    backgroundColor: "#1A1A2E",
    padding: 24,
    paddingTop: 60,
  },
  backBtn: { marginBottom: 16 },
  backText: { color: "#888", fontSize: 14 },
  title: {
    fontSize: 24,
    ...display,
    color: "#fff",
    marginBottom: 4,
  },
  subtitle: {
    color: "#888",
    fontSize: 13,
    marginBottom: 24,
    lineHeight: 20,
  },
  list: { flex: 1 },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#0F3460",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#fff", fontSize: 14, fontWeight: "bold" },
  input: {
    flex: 1,
    backgroundColor: "#16213E",
    color: "#fff",
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    borderWidth: 1,
    borderColor: "#0F3460",
  },
  removeBtn: { color: "#E63946", fontSize: 16, padding: 4 },
  addBtn: {
    borderWidth: 1,
    borderColor: "#0F3460",
    borderRadius: 10,
    borderStyle: "dashed",
    padding: 14,
    alignItems: "center",
    marginBottom: 16,
  },
  addBtnText: { color: "#888", fontSize: 14 },
  saveBtn: {
    backgroundColor: "#FFC83D", // the main button colour (sunshine), with a darker lip underneath
    borderBottomWidth: 4,
    borderBottomColor: "#D18F00",
    borderRadius: 14,
    padding: 18,
    alignItems: "center",
    marginTop: 16,
  },
  saveBtnText: { color: "#121110", fontSize: 18, ...display },
  clearBtn: {
    alignItems: "center",
    padding: 14,
    marginTop: 8,
  },
  clearBtnText: { color: "#888", fontSize: 14 },
});
