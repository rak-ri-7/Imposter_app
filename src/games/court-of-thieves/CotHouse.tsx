// src/games/court-of-thieves/CotHouse.tsx
// ⚖️ Court of Thieves, in the house: the live map (thumb stick, torch, the
// dark), the comic panels on top, and the lobby controls before a session.
// The game runs on the game server; this phone draws what it's allowed to see
// and predicts its own pawn. When a session ends, the final count is reported
// to the group so the leaderboard is paid (once, whoever reports it).

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import HeistPanels, { COMIC } from "../cot-live/HeistPanels";
import { useFonts } from "expo-font";
import { View, Text, StyleSheet, PanResponder, TouchableOpacity, useWindowDimensions, Platform } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Image as SvgImage, Line, Mask, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";
import { auth } from "../../shared/firebase/config";
import { LIVE_URL } from "../../shared/config/live";
import { LiveConnection, type OtherView } from "../cot-live/net";
import { CX, CY, CANDLE_R, TORCH_HALF_DEG, TORCH_RANGE, type Role } from "../cot-live/sim/world";
import { BOOTHS, LOCKER_ARCS, type Pick } from "../cot-live/sim/game";
import { LOOKS, type Look } from "../cot-live/sim/protocol";
import * as Paint from "../cot-live/art";
import * as Art from "../cot-live/mapArt";
import { cotResults } from "./logic/results";
import { awardCot } from "./logic/game";

type Props = {
  groupId: string;
  name: string;
  isHost: boolean;
  groupIds: string[];   // who's in the group now (bots and leavers get no points)
  onLeave: () => void;
};

const TILES_ACROSS = 8;
const STICK = 140;
const INK = "#1A1733";

export default function CotHouse({ groupId, name, isHost, groupIds, onLeave }: Props) {
  const { width, height } = useWindowDimensions();
  const [, setFrame] = useState(0);
  const [torch, setTorch] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  // the comic lettering for the panels (only this game uses it)
  useFonts({ [COMIC]: require("../../../assets/fonts/Bangers-Regular.ttf") });

  const conn = useMemo(
    () => new LiveConnection(`${LIVE_URL}/room/${groupId}`, async () => {
      const u = auth.currentUser;
      if (!u) throw new Error("not signed in");
      return u.getIdToken();
    }, name, "plain"),
    [groupId, name],
  );

  // connect, and redraw every frame
  useEffect(() => {
    conn.start();
    let raf = 0;
    const loop = () => {
      setFrame((f) => (f + 1) % 1000000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); conn.stop(); };
  }, [conn]);

  // thumb stick
  const stick = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {},
      onPanResponderMove: (_e, g) => {
        const max = STICK / 2;
        let x = g.dx, y = g.dy;
        const len = Math.hypot(x, y);
        if (len > max) { x = (x / len) * max; y = (y / len) * max; }
        setKnob({ x, y });
        const mag = Math.min(1, len / max);
        conn.stick = len < 6 ? { dx: 0, dy: 0 } : { dx: (x / (Math.hypot(x, y) || 1)) * mag, dy: (y / (Math.hypot(x, y) || 1)) * mag };
      },
      onPanResponderRelease: () => { setKnob({ x: 0, y: 0 }); conn.stick = { dx: 0, dy: 0 }; },
      onPanResponderTerminate: () => { setKnob({ x: 0, y: 0 }); conn.stick = { dx: 0, dy: 0 }; },
    }),
  ).current;

  const toggleTorch = () => { const v = !torch; setTorch(v); conn.torchOn = v; };

  // camera: follows you, or glides to whatever the tour is pointing at
  const me = conn.myDrawPos();
  const cam = useRef({ x: me.x, y: me.y });
  const want = focus ?? me;
  cam.current = focus ? { x: cam.current.x + (want.x - cam.current.x) * 0.12, y: cam.current.y + (want.y - cam.current.y) * 0.12 }
    : Math.hypot(cam.current.x - me.x, cam.current.y - me.y) > 2 ? { x: cam.current.x + (me.x - cam.current.x) * 0.2, y: cam.current.y + (me.y - cam.current.y) * 0.2 } : { x: me.x, y: me.y };
  const s = width / (TILES_ACROSS * 32);
  const tx = width / 2 - cam.current.x * s;
  const ty = height * 0.45 - cam.current.y * s;
  const { others, glows } = conn.othersAt();
  const myLook = conn.you ? conn.roster.get(conn.you)?.look : undefined;
  const lit = conn.isTorchLit();
  const cone = conePath(me.x, me.y, me.face);
  const nightVision = conn.role === "thief";
  const g = conn.game;
  const session = g?.phase === "blackout" || g?.phase === "lit";
  const judgeView = conn.role === "judge" && session;
  // the Judge only ever sees his chamber; everyone else is in the dark during a blackout
  const dark = g?.phase === "blackout" || judgeView;
  const inLobby = !g || g.phase === "lobby";
  const blind = conn.role === "trader" && g?.phase === "blackout";
  const chamberLit = !g?.chamberDark;
  const myR = blind ? 18 : 52;
  const booths = (g?.booths ?? []).filter((b) => b.busy).map((b) => boothXY(BOOTHS[b.i]));

  // The final count: pay the leaderboard (the group doc makes sure it's once).
  const finalTotals = g?.phase === "over" ? g.totals : null;
  const reported = useRef<object | null>(null);
  useEffect(() => {
    if (!finalTotals || !g || reported.current === finalTotals) return;
    reported.current = finalTotals;
    awardCot(groupId, g.ids, finalTotals).catch(() => { reported.current = null; });
  }, [finalTotals]);
  const points = useMemo(() => {
    if (!finalTotals || !g) return undefined;
    const played = Object.fromEntries(g.ids.filter((id) => id in finalTotals).map((id) => [id, finalTotals[id]]));
    return Object.fromEntries(cotResults(played, groupIds).map((r) => [r.playerId, r.points]));
  }, [finalTotals, groupIds.join(",")]);
  const people = conn.status === "live" ? [...conn.roster.values()].filter((r) => !r.bot).length : 0;
  const bots = conn.status === "live" ? conn.roster.size - people : 0;

  return (
    <View style={styles.root}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="soft" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#000" stopOpacity="1" />
            <Stop offset="0.6" stopColor="#000" stopOpacity="1" />
            <Stop offset="1" stopColor="#000" stopOpacity="0" />
          </RadialGradient>
          <Mask id="dark" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="5000" height="5000">
            <Rect x={-2000} y={-2000} width={5000} height={5000} fill="#fff" />
            <Circle cx={me.x} cy={me.y} r={myR} fill="url(#soft)" />
            {nightVision ? <Circle cx={me.x} cy={me.y} r={104} fill="url(#soft)" opacity={0.45} /> : null}
            {chamberLit ? <Circle cx={CX} cy={CY} r={119} fill="#000" /> : null}
            {judgeView ? null : <Circle cx={Art.shopLamp[0]} cy={Art.shopLamp[1]} r={46} fill="url(#soft)" />}
            {judgeView || blind ? null : (g?.candles ?? []).map((c, i) => <Circle key={`c${i}`} cx={c.x} cy={c.y} r={CANDLE_R + 10} fill="url(#soft)" />)}
            {lit ? <Path d={cone} fill="#000" /> : null}
          </Mask>
        </Defs>
        <G transform={`translate(${tx} ${ty}) scale(${s})`}>
          <House />
          {(blind ? [] : glows).map((g, i) => (
            <Path key={i} d={conePath(g.x, g.y, g.face)} fill="#FFE9A8" opacity={0.25} />
          ))}
          {others.map((o) => <OtherPawn key={o.id} o={o} look={conn.roster.get(o.id)?.look} />)}
          <Pawn x={me.x} y={me.y} face={me.face} look={myLook} sack={(g?.carry.real ?? 0) + (g?.carry.fake ?? 0) > 0} busy={conn.frozen} />
          {(g?.marks ?? []).map((k) => <ChalkX key={`x${k}`} k={k} />)}
          {dark ? <Rect x={-2000} y={-2000} width={5000} height={5000} fill="#05060F" opacity={judgeView && g?.phase === "lit" ? 0.75 : 0.9} mask="url(#dark)" /> : null}
          {/* things that glow through the dark */}
          {conn.drops.map((d, i) => <Envelope key={`e${i}`} x={d.x} y={d.y} />)}
          {!judgeView && !blind ? (g?.candles ?? []).map((c, i) => <Flame key={`f${i}`} x={c.x} y={c.y} />) : null}
          {!judgeView && !blind ? booths.map((b, i) => <Circle key={`b${i}`} cx={b.x} cy={b.y} r={30} fill="#FFB648" opacity={0.45} />) : null}
          {/* the Detective's powder: green for whoever he powdered, pink where it rubbed off */}
          {conn.prints.map((p, i) => <Ellipse key={`p${i}`} cx={p.x} cy={p.y} rx={4} ry={6} fill={p.gen === 2 ? "#FF8BD1" : "#7CFFCB"} opacity={Math.max(0.1, 0.8 - p.age / 15)} />)}
          {others.filter((o) => o.dusted).map((o) => <Circle key={`d${o.id}`} cx={o.x} cy={o.y} r={18} fill="none" stroke={o.rubbed ? "#FF8BD1" : "#7CFFCB"} strokeWidth={3} opacity={0.8} />)}
          {(g?.pings ?? []).map((p, i) => <Circle key={`r${i}`} cx={p.x} cy={p.y} r={26} fill="none" stroke="#FFE9A8" strokeWidth={3} />)}
          {judgeView ? others.filter((o) => o.role).map((o) => (
            <SvgText key={`j${o.id}`} x={o.x} y={o.y - 20} fontSize={14} textAnchor="middle">{ROLE_ICON[o.role!]}</SvgText>
          )) : null}
          {lit ? <Path d={cone} fill="#FFE9A8" opacity={0.18} /> : null}
          {nightVision ? <Circle cx={me.x} cy={me.y} r={104} fill="#3FBFA0" opacity={0.12} /> : null}
          {/* names: never in the lobby or the tour, so nobody learns who wears what before the dark */}
          {g && g.phase !== "lobby" && g.phase !== "intro" && others.filter((o) => o.seen === 1).map((o) => (
            <SvgText key={`n${o.id}`} x={o.x} y={o.y - 22} fontSize={11} fontWeight="700" fill="#FFF" textAnchor="middle">{conn.roster.get(o.id)?.name ?? ""}</SvgText>
          ))}
        </G>
      </Svg>

      {/* top bar */}
      <View style={styles.top}>
        <TouchableOpacity onPress={onLeave} style={styles.chip}><Text style={styles.chipText}>✕ Leave</Text></TouchableOpacity>
        <Text style={styles.stats}>
          {conn.status === "live"
            ? `${people} in the house${bots ? ` · ${bots} bot${bots === 1 ? "" : "s"}` : ""}${conn.pingMs > 400 ? " · slow connection" : ""}`
            : statusText(conn)}
        </Text>
      </View>
      {inLobby && conn.status === "live" ? (isHost ? (<>
      <View style={styles.roles}>
        <Text style={styles.small}>4th role:</Text>
        {(["judge", "locksmith", "trader"] as Pick[]).map((r) => (
          <TouchableOpacity key={r} onPress={() => conn.setPick(r)} style={[styles.chip, g?.pick === r && styles.chipOn]}>
            <Text style={[styles.chipText, g?.pick === r && styles.chipTextOn]}>{ROLE_ICON[r]} {r[0].toUpperCase() + r.slice(1)}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.bots}>
        <Text style={styles.small}>Bots:</Text>
        {[0, 2, 4, 6].map((n) => (
          <TouchableOpacity key={n} onPress={() => conn.setBots(n)} style={[styles.chip, bots === n && styles.chipOn]}><Text style={[styles.chipText, bots === n && styles.chipTextOn]}>{n}</Text></TouchableOpacity>
        ))}
        <TouchableOpacity onPress={() => conn.startGame()} disabled={conn.roster.size < 3} style={[styles.chip, styles.startChip, conn.roster.size < 3 && styles.dim]}><Text style={{ fontFamily: COMIC, fontSize: 18, letterSpacing: 1, color: "#111" }}>▶ START THE HEIST</Text></TouchableOpacity>
        {conn.roster.size < 3 ? <Text style={styles.small}>Needs 3 in the house: wait for friends or add bots</Text> : null}
        {people < 3 && conn.roster.size >= 3 ? <Text style={styles.small}>Fewer than 3 people: no leaderboard points</Text> : null}
      </View>
      </>) : (
      <View style={styles.roles}>
        <Text style={styles.small}>Walk around while you wait: the host starts the heist</Text>
      </View>
      )) : null}
      <HeistPanels conn={conn} onFocus={setFocus} points={points} />

      {/* thumb stick */}
      <View style={[styles.stick, { bottom: 40 }]} {...stick.panHandlers}>
        <View style={[styles.knob, { transform: [{ translateX: knob.x }, { translateY: knob.y }] }]} />
      </View>

      {/* torch */}
      {conn.role === "watchman" ? (
        <TouchableOpacity onPress={toggleTorch} style={[styles.torch, torch && styles.torchOn]}>
          <Text style={styles.torchIcon}>🔦</Text>
          <View style={styles.battery}><View style={[styles.batteryFill, { width: `${Math.round(conn.battery * 100)}%` }]} /></View>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export const ROLE_ICON: Record<Role, string> = { thief: "🦝", watchman: "🔦", detective: "🕵️", locksmith: "🔒", trader: "🧳", judge: "⚖️", plain: "🙂" };

const boothXY = (a: number) => ({ x: CX + 386 * Math.cos((a * Math.PI) / 180), y: CY + 386 * Math.sin((a * Math.PI) / 180) });

// A chalk X on a locker section, drawn on the wall in front of it.
function ChalkX({ k }: { k: number }) {
  const [a1, a2] = LOCKER_ARCS[k];
  const a = (((a1 + a2) / 2) * Math.PI) / 180;
  const x = CX + 410 * Math.cos(a), y = CY + 410 * Math.sin(a);
  return (
    <G>
      <Line x1={x - 12} y1={y - 12} x2={x + 12} y2={y + 12} stroke="#FFF" strokeWidth={5} strokeLinecap="round" />
      <Line x1={x - 12} y1={y + 12} x2={x + 12} y2={y - 12} stroke="#FFF" strokeWidth={5} strokeLinecap="round" />
    </G>
  );
}

// An envelope of cash on the floor.
function Envelope({ x, y }: { x: number; y: number }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(-12)`}>
      <Rect x={-9} y={-6} width={18} height={12} rx={2} fill="#FFF3DE" stroke="#C9925A" strokeWidth={1.5} />
      <Path d="M-9 -6 L0 1 L9 -6" fill="none" stroke="#C9925A" strokeWidth={1.5} />
      <Circle cx={0} cy={1} r={2.5} fill="#E5484D" />
    </G>
  );
}

function Flame({ x, y }: { x: number; y: number }) {
  return (
    <G>
      <Circle cx={x} cy={y} r={CANDLE_R} fill="#FFB648" opacity={0.12} />
      <Rect x={x - 4} y={y - 2} width={8} height={12} rx={2} fill="#FFF3DE" />
      <Ellipse cx={x} cy={y - 7} rx={4} ry={7} fill="#FFB648" />
      <Ellipse cx={x} cy={y - 6} rx={2} ry={4} fill="#FFF3A8" />
    </G>
  );
}

function statusText(c: LiveConnection) {
  if (c.status === "error") {
    if (c.error === "update-app") return "Update the app to play";
    if (c.error === "room-full") return "The room is full";
    return "Couldn't reach the game server. Leave and try again";
  }
  return c.status === "reconnecting" ? "Reconnecting…" : "Opening the house…";
}

function conePath(x: number, y: number, face: number) {
  const h = (TORCH_HALF_DEG * Math.PI) / 180;
  const ax = x + TORCH_RANGE * Math.cos(face - h), ay = y + TORCH_RANGE * Math.sin(face - h);
  const bx = x + TORCH_RANGE * Math.cos(face + h), by = y + TORCH_RANGE * Math.sin(face + h);
  return `M${x.toFixed(1)} ${y.toFixed(1)} L${ax.toFixed(1)} ${ay.toFixed(1)} A${TORCH_RANGE} ${TORCH_RANGE} 0 0 1 ${bx.toFixed(1)} ${by.toFixed(1)} Z`;
}

// The house never changes, so it's drawn once.
const House = memo(function House() {
  return (
    <G>
      <Rect x={-1000} y={-1000} width={3000} height={3000} fill="#24331F" />
      <SvgImage href={Paint.MAP} x={0} y={0} width={960} height={960} preserveAspectRatio="none" />
    </G>
  );
});

const lookIndex = (look?: Look) => (look ? LOOKS.findIndex((l) => l.coat === look.coat && l.hatStyle === look.hatStyle) : -1);

// A pawn: the painted sprite (faces down in the art), two mittens that reach
// forward when busy, a sack on the back when carrying money. In the dark,
// people you can't name are plain dark shapes.
function Pawn({ x, y, face, look, tint, sack, busy }: { x: number; y: number; face: number; look?: Look; tint?: "shape" | "grey"; sack?: boolean; busy?: boolean }) {
  const deg = (face * 180) / Math.PI - 90;   // the art faces down
  if (tint === "shape") {
    return (
      <G transform={`translate(${x} ${y}) rotate(${deg})`}>
        {sack ? <Circle cx={0} cy={-13} r={7} fill="#0E1022" stroke="#3A4170" strokeWidth={1.2} /> : null}
        <Ellipse cx={0} cy={6} rx={15} ry={9} fill="#0E1022" stroke="#3A4170" strokeWidth={1.5} />
        <Circle cx={0} cy={0} r={10} fill="#0E1022" stroke="#3A4170" strokeWidth={1.5} />
      </G>
    );
  }
  const i = lookIndex(look);
  const src = tint === "grey" ? Paint.GREY[look?.hatStyle ?? "beanie"] : Paint.PAWNS[i < 0 ? 0 : i];
  const S = Paint.SPRITE, M = 10;
  const hands = busy ? [[-7, 20], [7, 20]] : [[-15, 12], [15, 12]];
  return (
    <G transform={`translate(${x} ${y}) rotate(${deg})`}>
      {sack ? <Circle cx={0} cy={-14} r={7} fill="#C9925A" stroke={INK} strokeWidth={1.2} /> : null}
      <SvgImage href={src as never} x={-S / 2} y={-Paint.HEAD_Y} width={S} height={S} />
      {tint === "grey" ? null : hands.map(([hx, hy], k) => (
        <SvgImage key={k} href={Paint.MITTEN} x={hx - M / 2} y={hy - M / 2} width={M} height={M * 1.14} transform={k === 1 ? `translate(${2 * hx} 0) scale(-1 1)` : undefined} />
      ))}
    </G>
  );
}

function OtherPawn({ o, look }: { o: OtherView; look?: Look }) {
  return <Pawn x={o.x} y={o.y} face={o.face} look={look} tint={o.seen === 0 ? "shape" : o.seen === 2 ? "grey" : undefined} sack={o.sack} busy={o.busy} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#05060F" },
  top: { position: "absolute", top: Platform.OS === "ios" ? 54 : 30, left: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  stats: { color: "#111", fontSize: 11, fontWeight: "700", flexShrink: 1, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#111", paddingHorizontal: 6, paddingVertical: 3, overflow: "hidden" },
  roles: { position: "absolute", top: Platform.OS === "ios" ? 94 : 70, left: 12, flexDirection: "row", gap: 8 },
  bots: { position: "absolute", top: Platform.OS === "ios" ? 134 : 110, left: 12, right: 12, flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  small: { color: "#111", fontSize: 13, fontWeight: "800", backgroundColor: "#FFE873", borderWidth: 2, borderColor: "#111", paddingHorizontal: 5 },
  chip: { backgroundColor: "#FFFFFF", borderColor: "#111", borderWidth: 2.5, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 6 },
  chipOn: { backgroundColor: "#111" },
  startChip: { backgroundColor: "#FF5A5F", borderRadius: 2, borderWidth: 3 },
  dim: { opacity: 0.45 },
  chipText: { color: "#111", fontSize: 13, fontWeight: "800" },
  chipTextOn: { color: "#FFE873" },
  stick: { position: "absolute", left: 28, width: STICK, height: STICK, borderRadius: STICK / 2, backgroundColor: "rgba(255,255,255,0.08)", borderColor: "rgba(255,255,255,0.25)", borderWidth: 2, alignItems: "center", justifyContent: "center" },
  knob: { width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(255,255,255,0.55)" },
  torch: { position: "absolute", right: 28, bottom: 40, width: 92, height: 92, borderRadius: 46, backgroundColor: "#FFFFFF", borderColor: "#111", borderWidth: 3, alignItems: "center", justifyContent: "center" },
  torchOn: { backgroundColor: "#FFE873" },
  torchIcon: { fontSize: 32 },
  battery: { width: 52, height: 8, borderRadius: 2, backgroundColor: "#DDD", borderWidth: 1.5, borderColor: "#111", marginTop: 6, overflow: "hidden" },
  batteryFill: { height: 7, backgroundColor: "#7BD66B" },
});
