// src/games/court-of-thieves/CotWelcome.tsx
// ⚖️ Court of Thieves: the welcome lobby. What a night in the house looks
// like, who's who, and the door in. Drawn like the game: a comic page.
import React from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ImageBackground } from "react-native";
import { useFonts } from "expo-font";
import type { Group } from "../../shared/types";
import { ROLE, COMIC } from "../cot-live/HeistPanels";
import { BLACKOUTS, MAX_PLAYERS, START_MONEY } from "../cot-live/sim/game";
import type { Role } from "../cot-live/sim/world";
import { MIN_PEOPLE_FOR_POINTS } from "./logic/results";
import { padBottom, useBottomInset } from "../../shared/hooks/useSafeBottom";

/* eslint-disable @typescript-eslint/no-require-imports */
const DOTS = { yellow: require("../../../assets/cot-live/halftone-yellow.png"), pink: require("../../../assets/cot-live/halftone-pink.png"), blue: require("../../../assets/cot-live/halftone-blue.png") };

const INK = "#111111";
const C = { yellow: "#FFE873", red: "#FF5A5F", paper: "#FFFFFF", bg: "#2B2440", cream: "#FFF8E7" };
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const NIGHT: { icon: string; title: string; text: string }[] = [
  { icon: "🎭", title: "SECRET ROLES", text: `Everyone gets a secret role and ${inr(START_MONEY)} in bags in their own locker. The Thief's money is partly counterfeit.` },
  { icon: "🌑", title: `${BLACKOUTS} BLACKOUTS`, text: "The lights go out. Walk the dark house with the thumb stick. The Thief robs lockers; everyone else guards their money, grabs cash off the floor and watches for shapes." },
  { icon: "💡", title: "LIGHTS ON", text: "See who got richer and who got poorer. Send messages from the phone booths: tips, threats, bribes." },
  { icon: "⚖️", title: "COURT", text: "Accuse a suspect. The Judge gives the verdict (the Detective, if there's no Judge). A rigged verdict can be appealed. Guilty: give back what you stole, and pay your accusers." },
  { icon: "💸", title: "THE FINAL COUNT", text: "Guess who was who for a bonus. Counterfeit cash is worthless: most real money wins." },
];

const ALWAYS: Role[] = ["thief", "watchman", "detective"];
const PICK: Role[] = ["judge", "locksmith", "trader"];

type Props = { group: Group; playerId: string; isHost: boolean; onEnter: () => void; onMenu: () => void };

export default function CotWelcome({ group, playerId, isHost, onEnter, onMenu }: Props) {
  useFonts({ [COMIC]: require("../../../assets/fonts/Bangers-Regular.ttf") });
  const bottom = useBottomInset();
  const playing = group.players.some((p) => p.id === playerId);
  const n = group.players.length;
  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, padBottom(styles.content, bottom + (isHost ? 170 : 110))]}>
        <ImageBackground source={DOTS.yellow} resizeMode="repeat" style={[styles.panel, styles.hero]}>
          <Text style={styles.kicker}>TONIGHT, IN A HOUSE WITH NO LIGHTS…</Text>
          <Text style={styles.title}>COURT OF THIEVES</Text>
          <Text style={styles.body}>A secret Thief robs the room in the dark. Catch them in court, or get away with it.</Text>
        </ImageBackground>

        <Caption text="HOW A NIGHT GOES" />
        {NIGHT.map((s, i) => (
          <View key={s.title} style={[styles.panel, styles.step]}>
            <Text style={styles.stepIcon}>{s.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>{i + 1}. {s.title}</Text>
              <Text style={styles.body}>{s.text}</Text>
            </View>
          </View>
        ))}

        <Caption text="WHO'S WHO" />
        <ImageBackground source={DOTS.pink} resizeMode="repeat" style={[styles.panel, { padding: 12, gap: 10 }]}>
          <Text style={styles.note}>Always in the game:</Text>
          {ALWAYS.map((r) => <RoleRow key={r} r={r} />)}
          <Text style={styles.note}>Plus one the host picks, the others with 5 or more players:</Text>
          {PICK.map((r) => <RoleRow key={r} r={r} />)}
          <Text style={styles.note}>Everyone else is a 🙂 Guest. With 7 or more there are two Thieves.</Text>
        </ImageBackground>

        <Caption text={`IN THE GROUP · ${n}`} />
        <View style={[styles.panel, styles.who]}>
          {group.players.map((p) => (
            <View key={p.id} style={styles.chip}>
              <Text style={styles.chipText}>{p.id === playerId ? "You" : p.name}{p.id === group.hostId ? " 👑" : ""}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.small}>
          3 to {MAX_PLAYERS} in the house. Short on people? The host can add bots. Leaderboard points need {MIN_PEOPLE_FOR_POINTS} or more people: bots never score.
        </Text>
        <Text style={styles.small}>Turn your sound on and keep the phone awake: everything happens live.</Text>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: 12 + bottom }]}>
        {playing ? (
          <TouchableOpacity style={[styles.button, styles.enter]} onPress={onEnter}>
            <Text style={styles.buttonText}>ENTER THE HOUSE ▸</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.small}>You're sitting this one out. You'll be in the next game.</Text>
        )}
        {isHost ? (
          <TouchableOpacity style={[styles.button, styles.menu]} onPress={onMenu}>
            <Text style={[styles.buttonText, { fontSize: 16 }]}>BACK TO THE MENU</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

function RoleRow({ r }: { r: Role }) {
  const x = ROLE[r];
  return (
    <View style={styles.roleRow}>
      <Text style={styles.roleIcon}>{x.icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.roleName}>{x.name.toUpperCase()}</Text>
        <Text style={styles.roleTip}>{x.tip}</Text>
      </View>
    </View>
  );
}

const Caption = ({ text }: { text: string }) => (
  <View style={styles.caption}><Text style={styles.captionText}>{text}</Text></View>
);

const shadow = { shadowColor: INK, shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0, elevation: 4 };
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingTop: 56, gap: 12 },
  panel: { backgroundColor: C.paper, borderWidth: 3, borderColor: INK, overflow: "hidden", ...shadow },
  hero: { padding: 16, gap: 6, alignItems: "center" },
  kicker: { fontFamily: COMIC, fontSize: 15, letterSpacing: 1, color: INK },
  title: { fontFamily: COMIC, fontSize: 44, letterSpacing: 2, color: C.red, textAlign: "center", textShadowColor: INK, textShadowOffset: { width: 2, height: 2 }, textShadowRadius: 0 },
  body: { color: INK, fontSize: 14, fontWeight: "600", lineHeight: 20 },
  caption: { alignSelf: "flex-start", backgroundColor: C.yellow, borderWidth: 3, borderColor: INK, paddingHorizontal: 10, paddingVertical: 3, marginTop: 6, ...shadow },
  captionText: { fontFamily: COMIC, fontSize: 18, letterSpacing: 1, color: INK },
  step: { flexDirection: "row", gap: 12, padding: 12, alignItems: "flex-start" },
  stepIcon: { fontSize: 28, marginTop: 2 },
  stepTitle: { fontFamily: COMIC, fontSize: 20, letterSpacing: 1, color: INK, marginBottom: 2 },
  note: { color: INK, fontSize: 13, fontWeight: "800" },
  roleRow: { flexDirection: "row", gap: 10, backgroundColor: C.paper, borderWidth: 2, borderColor: INK, padding: 8 },
  roleIcon: { fontSize: 24 },
  roleName: { fontFamily: COMIC, fontSize: 17, letterSpacing: 1, color: INK },
  roleTip: { color: INK, fontSize: 12.5, fontWeight: "600", lineHeight: 17 },
  who: { flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 12 },
  chip: { backgroundColor: C.cream, borderWidth: 2, borderColor: INK, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { color: INK, fontSize: 13, fontWeight: "800" },
  small: { color: "#E9E3FF", fontSize: 13, fontWeight: "600", lineHeight: 18, textAlign: "center" },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 12, gap: 8, backgroundColor: "rgba(43,36,64,0.96)", borderTopWidth: 3, borderColor: INK },
  button: { borderWidth: 3, borderColor: INK, alignItems: "center", paddingVertical: 12, ...shadow },
  enter: { backgroundColor: C.red },
  menu: { backgroundColor: C.paper, paddingVertical: 8 },
  buttonText: { fontFamily: COMIC, fontSize: 24, letterSpacing: 1.5, color: INK },
});
