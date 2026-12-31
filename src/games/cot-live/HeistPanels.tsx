// src/games/cot-live/HeistPanels.tsx
// Everything on top of the map, drawn as a comic strip: the phase caption and
// timer, your role, the locker, shop, Trader and phone panels, your items and
// role props, messages and notices, court (accusations, verdicts, appeals,
// votes, who-was-who), the tour before the first blackout, and the final count.
//
// Look: white and halftone panels, thick ink borders, hard drop shadows,
// Bangers lettering for captions and buttons, plain bold text for reading.

import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Platform, ScrollView, TextInput, ImageBackground, type ViewStyle, type StyleProp } from "react-native";
import type { LiveConnection } from "./net";
import {
  APPEAL_STAKE, BAG_PRICE, BLACKOUTS, BOOTHS, CHAMBER, GUESS_PAY, HIDDEN_PAY, ITEMS, JUDGE_FINE, LOCKER_ARCS, MSG_MAX, SHOP_ARC, STEP,
  spotFor, type CallTo, type CaseView, type GameView, type InboxMsg, type ItemKind, type Money,
} from "./sim/game";
import { CX, CY, type Role } from "./sim/world";

/* eslint-disable @typescript-eslint/no-require-imports */
const DOTS = { yellow: require("../../../assets/cot-live/halftone-yellow.png"), pink: require("../../../assets/cot-live/halftone-pink.png"), blue: require("../../../assets/cot-live/halftone-blue.png") };

const INK = "#111111";
const C = { yellow: "#FFE873", pink: "#FFD3E2", red: "#FF5A5F", green: "#7BD66B", blue: "#5AB0FF", paper: "#FFFFFF", cream: "#FFF8E7", grey: "#6B6B6B" };
export const COMIC = "Bangers";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const sum = (m: Money) => m.real + m.fake;
export const ROLE: Record<Role, { name: string; the: string; icon: string; tip: string }> = {
  thief: { name: "Thief", the: "the Thief", icon: "🦝", tip: "Rob lockers in the dark, carry it home, be somewhere innocent when the lights return. Only you see the timer. Rattle a locker to draw the guards away, rob quietly, or tamper with the inverter in the chamber to spoil the torch." },
  watchman: { name: "Watchman", the: "the Watchman", icon: "🔦", tip: "Light the torch to catch names. The battery drains and everyone sees the glow. You have one spare battery, and you can buy a whistle to alert the house." },
  detective: { name: "Detective", the: "the Detective", icon: "🕵️", tip: "Powder the person beside you, or a locker. Powdered people leave glowing prints only you can see, and it rubs off on whoever they bump into. A fingerprint kit tells you who last opened a locker." },
  locksmith: { name: "Locksmith", the: "the Locksmith", icon: "🔒", tip: "Lock and alarm a locker. If the Thief touches it, the lights come back and only you learn who. A spare lock lets you keep two." },
  trader: { name: "Trader", the: "the Trader", icon: "🧳", tip: "Every sale pays you, and you learn who bought what: a whistle means the Watchman. Sell insurance in person. Cash nobody picks up comes to you when the lights return." },
  judge: { name: "Judge", the: "the Judge", icon: "⚖️", tip: "You never leave your chamber, and you see the role of everyone who walks in. Take calls and bribes, summon people, and give the verdicts in court." },
  plain: { name: "Guest", the: "a guest", icon: "🙂", tip: "Guard your money: buy bags at the shop, shuffle it between them, and grab the cash on the floor." },
};
const PLACES = ["the shop", "the aquarium", "the hat hooks", "the red booth", "the birdcage booth", "the chamber door"];
const LINES = ["I know what you did.", "Leave my locker alone.", "I'll pay for your silence.", "Who is the Thief?", "I saw someone at a locker.", "Deal.", "No deal."];

type Open = null | "here" | "shop" | "trader" | "phone" | "inbox" | "rattle" | "summons";
type Focus = (p: { x: number; y: number } | null) => void;

export default function HeistPanels({ conn, onFocus, points }: { conn: LiveConnection; onFocus?: Focus; points?: Record<string, number> }) {
  const g = conn.game;
  const [open, setOpen] = useState<Open>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | "all">(1000);
  const [plantMode, setPlantMode] = useState<null | "real" | "fake">(null);
  const [quiet, setQuiet] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [to, setTo] = useState<CallTo | null>(null);
  const [text, setText] = useState("");
  const [send, setSend] = useState(0);
  const [readUpTo, setReadUpTo] = useState(0);
  const [courtOpen, setCourtOpen] = useState(true);
  const seenEvent = useRef(0);

  useEffect(() => {
    const ev = g?.events.filter((e) => e.at > seenEvent.current).pop();
    // in the lobby the screen itself says what to do (the host starts the heist)
    if (ev) { seenEvent.current = ev.at; if (g?.phase !== "lobby") setToast(ev.text); }
  }, [g?.events]);
  useEffect(() => { if (conn.toast) { setToast(conn.toast); conn.toast = null; } });
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    if ((open === "here" && !g?.here) || (open === "shop" && !g?.shop) || (open === "trader" && !g?.trader)) setOpen(null);
  }, [g?.here, g?.shop, g?.trader, open]);
  useEffect(() => { setFrom(null); setPlantMode(null); }, [g?.here?.locker, open]);
  useEffect(() => { if (open === "inbox" && g?.inbox.length) setReadUpTo(g.inbox[g.inbox.length - 1].id); }, [open, g?.inbox]);
  useEffect(() => { if (g?.phase === "lobby") { setOpen(null); setReadUpTo(0); } }, [g?.phase]);
  useEffect(() => { setCourtOpen(true); }, [g?.court?.step]);

  if (!g) return null;
  const left = conn.secondsLeft();
  const clock = left === null ? "" : ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const name = (id: string) => (id === conn.you ? "You" : conn.roster.get(id)?.name ?? "?");
  const carrying = sum(g.carry);
  const inSession = g.phase !== "lobby" && g.role !== null;
  const live = inSession && (g.phase === "blackout" || g.phase === "lit");
  const unread = g.inbox.filter((m) => m.id > readUpTo).length;
  const items = (Object.entries(g.items) as [ItemKind, number][]).filter(([, n]) => n > 0);
  const strongbox = g.here?.locker === CHAMBER;
  const myMoney = g.bags ? g.bags.reduce((a, b) => a + sum(b), 0) : 0;

  const caption =
    g.phase === "lobby" ? "THE LOBBY"
    : g.phase === "intro" ? `GET READY${clock}`
    : g.phase === "blackout" ? `BLACKOUT ${g.blackout}/${g.of}${clock}`
    : g.phase === "lit" ? `LIGHTS ON!${clock}`
    : g.phase === "court" ? `COURT · ${COURT_STEP[g.court?.step ?? "accuse"]}${clock}`
    : `THE FINAL COUNT${clock}`;

  const places: { key: Open; label: string }[] = [];
  if (live) {
    if (g.phone) places.push({ key: "phone", label: g.phone === "chamber" ? "☎️ CHAMBER PHONE" : "☎️ PHONE BOOTH" });
    if (g.trader) places.push({ key: "trader", label: "🧳 THE TRADER" });
    if (g.shop) places.push({ key: "shop", label: "🛒 SHOP" });
    if (g.here) places.push({ key: "here", label: strongbox ? (g.here.mine ? "🗄️ MY STRONGBOX" : "🗄️ THE STRONGBOX") : g.here.mine ? "🗄️ MY LOCKER" : `🗄️ LOCKER #${g.here.locker + 1}` });
  }
  if (g.phase === "court" && g.phone) places.unshift({ key: "phone", label: "☎️ PHONE" });

  // items you tap to use (lockpick and insurance work by themselves)
  const usable = items.filter(([k]) => k !== "lockpick" && k !== "insurance");

  return (
    <>
      <View style={[styles.banner, g.phase === "lobby" && styles.bannerLobby]} pointerEvents="none">
        <Caption text={caption} big center />
        {inSession && g.role ? <View style={styles.roleTag}><Text style={styles.roleText}>{ROLE[g.role].icon} {ROLE[g.role].name.toUpperCase()}{g.locker !== null ? (g.locker === CHAMBER ? " · STRONGBOX IN THE CHAMBER" : ` · LOCKER #${g.locker + 1}`) : ""}</Text></View> : null}
        {inSession && g.insured ? <View style={[styles.roleTag, { backgroundColor: C.green }]}><Text style={styles.roleText}>🛡️ INSURED</Text></View> : null}
        {carrying > 0 ? <View style={[styles.roleTag, { backgroundColor: C.yellow }]}><Text style={styles.roleText}>💰 CARRYING {inr(carrying)}{g.carry.fake > 0 ? ` (${inr(g.carry.fake)} FAKE)` : ""}</Text></View> : null}
        {!inSession && g.phase !== "lobby" ? <Bubble text="You joined mid-session: watching until the next one." /> : null}
        {g.chamberDark ? <Bubble text="🌚 The Judge's chamber is dark!" /> : null}
      </View>

      {inSession ? (
        <Press style={styles.inbox} color={C.paper} onPress={() => setOpen(open === "inbox" ? null : "inbox")}>
          <Text style={styles.inboxText}>✉ {g.inbox.length}</Text>
          {unread ? <View style={styles.badge}><Text style={styles.badgeText}>{unread}</Text></View> : null}
        </Press>
      ) : null}

      {toast ? <View style={styles.toastWrap} pointerEvents="none"><Bubble text={toast} loud /></View> : null}


      {!open && places.length && !(g.phase === "court" && courtOpen) ? (
        <View style={styles.places}>
          {places.map((p) => <ComicButton key={p.key + p.label} label={p.label} color={C.yellow} onPress={() => setOpen(p.key)} />)}
        </View>
      ) : null}

      {live && !open && (usable.length || g.dustLeft !== null || g.rattles !== null || g.inverter) ? (
        <View style={styles.items}>
          {g.rattles !== null ? <Tile icon="🪇" label={`RATTLE ${g.rattles}`} off={!g.rattles} onPress={() => setOpen("rattle")} /> : null}
          {g.inverter ? <Tile icon="🔧" label="SABOTAGE" onPress={() => conn.act({ k: "sabotage" })} /> : null}
          {g.dustLeft !== null ? <Tile icon="🧪" label={`POWDER ${g.dustLeft}`} off={!g.dustLeft} onPress={() => conn.act({ k: "dust", at: "person" })} /> : null}
          {g.dustLeft !== null && g.here && !g.here.mine ? <Tile icon="🗄️" label={g.here.dusted ? "POWDERED" : "TRAP IT"} onPress={() => conn.act({ k: "dust", at: "locker" })} /> : null}
          {usable.map(([k, n]) => (
            <Tile key={k} icon={ITEMS[k].icon} label={k === "whistle" && g.whistleIn > 0 ? `${Math.ceil(g.whistleIn / 1000)}s` : `${useLabel(k)}${n > 1 ? ` ×${n}` : ""}`}
              off={k === "whistle" && g.whistleIn > 0}
              onPress={() => (k === "summons" ? setOpen("summons") : conn.act({ k: "use", item: k }))} />
          ))}
          {(g.items.lockpick ?? 0) > 0 ? <Tile icon="🪛" label={`PICK ×${g.items.lockpick}`} off /> : null}
        </View>
      ) : null}

      {g.busy && !open ? (
        <View style={styles.busy}>
          <Panel color={C.paper} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingHorizontal: 12 }}>
            <Text style={styles.busyText}>{busyLabel(g.busy.kind)} {Math.ceil(g.busy.leftMs / 1000)}s</Text>
            <TouchableOpacity onPress={() => conn.act({ k: "cancel" })}><Text style={styles.stop}>STOP</Text></TouchableOpacity>
          </Panel>
        </View>
      ) : null}

      {open === "shop" && g.shop ? (
        <Sheet title="🛒 THE SHOP" dots="yellow" onClose={() => setOpen(null)}>
          <Body>Paid from your locker. Bags go straight into it; everything else goes in your pocket.</Body>
          {g.busy?.kind === "buy" ? <Progress label="BUYING" ms={g.busy.leftMs} onStop={() => conn.act({ k: "cancel" })} />
            : g.shopBusy ? <Body>Someone else is buying. Wait your turn!</Body>
            : <Goods onBuy={(item) => conn.act({ k: "buy", item })} sells={g.sells} bag={g.canBuy} money={myMoney} role={g.role} />}
          {!g.canBuy && !g.shopBusy ? <Small>No more bags for you: your locker has the most allowed, or not enough money.</Small> : null}
        </Sheet>
      ) : null}

      {open === "trader" && g.trader ? (
        <Sheet title="🧳 THE TRADER" dots="blue" onClose={() => setOpen(null)}>
          <Body>Paid from your locker. Stay close until the deal is done. Insurance is only sold here.</Body>
          {g.busy?.kind === "trade" ? <Progress label="BUYING" ms={g.busy.leftMs} onStop={() => conn.act({ k: "cancel" })} />
            : <Goods onBuy={(item) => item && conn.act({ k: "trade", item })} sells={g.sells} bag={false} money={myMoney} role={g.role} insured={g.insured} />}
        </Sheet>
      ) : null}

      {open === "rattle" ? (
        <Sheet title="🪇 RATTLE A LOCKER" dots="pink" onClose={() => setOpen(null)}>
          <Body>Fake a doorbell ring at any locker, from anywhere. Everyone nearby hears it, and if it has a doorbell its owner thinks it was opened. Pull the Watchman away!</Body>
          <View style={styles.row}>
            {LOCKER_ARCS.map((_, i) => i).filter((i) => i !== g.locker).map((i) => (
              <Chip key={i} label={`#${i + 1}`} onPress={() => { conn.act({ k: "rattle", locker: i }); setOpen(null); }} />
            ))}
          </View>
          <Small>{g.rattles} left this blackout.</Small>
        </Sheet>
      ) : null}

      {open === "summons" ? (
        <Sheet title="📜 SUMMON SOMEONE" dots="yellow" onClose={() => setOpen(null)}>
          <Body>They get 30 seconds to come to your chamber. If they come, you'll see their role. If they don't, the court hears they ignored you.</Body>
          <View style={styles.row}>
            {g.ids.filter((id) => id !== conn.you && !g.summonsOut.includes(id)).map((id) => (
              <Chip key={id} label={name(id)} onPress={() => { conn.act({ k: "use", item: "summons", target: id }); setOpen(null); }} />
            ))}
          </View>
          {g.summonsOut.length ? <Small>Waiting on: {g.summonsOut.map(name).join(", ")}</Small> : null}
        </Sheet>
      ) : null}

      {open === "inbox" ? (
        <Sheet title="✉ MESSAGES" dots="blue" onClose={() => setOpen(null)}>
          <Small>Read them anywhere. To send or reply, go to a phone booth{g.role === "judge" ? " (you have the chamber phone)" : ""}.</Small>
          {g.inbox.length === 0 ? <Body>No messages yet.</Body> : null}
          {[...g.inbox].reverse().map((m) => <Msg key={m.id} m={m} onReply={() => { setTo({ reply: m.id }); setOpen("phone"); }} />)}
          <ComicButton label="✏️ NEW MESSAGE" color={C.yellow} onPress={() => { setTo(null); setOpen("phone"); }} />
        </Sheet>
      ) : null}

      {open === "phone" ? (
        <Sheet title={g.phone === "chamber" ? "☎️ RING RING! (CHAMBER)" : "☎️ RING RING!"} dots="yellow" onClose={() => setOpen(null)}>
          {g.busy?.kind === "call" ? <Progress label="SENDING" ms={g.busy.leftMs} onStop={() => conn.act({ k: "cancel" })} /> : null}
          <Caption text="WHO ARE YOU CALLING?" />
          {to && "reply" in to ? (
            <View style={styles.row}><Chip label="↩️ Reply to that message" on onPress={() => setTo(null)} /></View>
          ) : (<>
            <View style={styles.row}>
              <Chip label="📢 Everyone" on={!!to && "all" in to} onPress={() => { setTo({ all: true }); setSend(0); }} />
              {g.ids.filter((id) => id !== conn.you).map((id) => <Chip key={id} label={name(id)} on={!!to && "id" in to && to.id === id} onPress={() => setTo({ id })} />)}
            </View>
            <View style={styles.row}>
              {g.roleList.filter((r) => r !== "plain").map((r) => <Chip key={r} label={`${ROLE[r].icon} ${ROLE[r].name}`} on={!!to && "role" in to && to.role === r} onPress={() => setTo({ role: r })} />)}
            </View>
            {to && "all" in to ? <Small>{g.role === "watchman" || g.role === "detective" || g.role === "judge" ? `Everyone sees it signed "${ROLE[g.role].the}".` : "Everyone sees it, unsigned."}</Small> : null}
          </>)}
          <Caption text="SAY…" />
          <View style={styles.row}>
            {PLACES.map((p) => { const t = `Meet me at ${p}.`; return <Chip key={p} label={t} on={text === t} onPress={() => setText(t)} />; })}
          </View>
          <View style={styles.row}>
            {LINES.map((t) => <Chip key={t} label={t} on={text === t} onPress={() => setText(t)} />)}
          </View>
          <TextInput value={text} onChangeText={(t) => setText(t.slice(0, MSG_MAX))} placeholder="…or type your own" placeholderTextColor="#888" style={styles.input} maxLength={MSG_MAX} multiline />
          {to && "all" in to ? null : (<>
            <Caption text="SLIP THEM CASH?" />
            <View style={styles.row}>
              <Chip label="Nope" on={send === 0} onPress={() => setSend(0)} />
              {[STEP, 1000, 2000].map((a) => <Chip key={a} label={inr(a)} on={send === a} onPress={() => setSend(Math.min(a, myMoney))} />)}
            </View>
            <View style={styles.stepper}>
              <Press color={C.paper} style={styles.stepBtn} onPress={() => setSend(Math.max(0, send - 100))}><Text style={styles.stepTxt}>−</Text></Press>
              <Text style={styles.stepVal}>{inr(send)}</Text>
              <Press color={C.paper} style={styles.stepBtn} onPress={() => setSend(Math.min(myMoney, send + 100))}><Text style={styles.stepTxt}>+</Text></Press>
            </View>
          </>)}
          <Small>Messages never say who sent them. Nothing makes the other side keep their word!</Small>
          {!g.phone ? <Warn text="Walk to a phone booth to send." /> : g.phoneBusy ? <Warn text="Someone is on this phone." /> : null}
          <ComicButton label="SEND IT!" color={C.red} disabled={!g.phone || g.phoneBusy || !!g.busy || !to || (!text.trim() && !send)}
            onPress={() => { conn.act({ k: "call", to: to!, text, money: send }); setText(""); setSend(0); setTo(null); }} />
        </Sheet>
      ) : null}

      {open === "here" && g.here ? (
        <Sheet title={strongbox ? (g.here.mine ? "🗄️ YOUR STRONGBOX" : "🗄️ THE JUDGE'S STRONGBOX") : g.here.mine ? `🗄️ LOCKER #${g.here.locker + 1} · YOURS!` : `🗄️ LOCKER #${g.here.locker + 1}`} dots="pink" onClose={() => setOpen(null)}>
          {g.busy ? <Progress label={busyLabel(g.busy.kind)} ms={g.busy.leftMs} onStop={() => conn.act({ k: "cancel" })} /> : null}
          <View style={styles.bags}>
            {Array.from({ length: g.here.bags }, (_, i) => {
              const amt = g.here!.mine && g.bags ? g.bags[i] : null;
              const sel = from === i;
              return (
                <TouchableOpacity key={i} style={{ flex: 1 }} disabled={!!g.busy} onPress={() => tapBag(i)}>
                  <Panel color={sel ? C.yellow : C.paper} style={[styles.bag, sel && { transform: [{ rotate: "-3deg" }] }]}>
                    {sel ? <View style={styles.pow}><Text style={styles.powText}>POW!</Text></View> : null}
                    <Text style={styles.bagIcon}>💰</Text>
                    <Text style={styles.bagLabel}>{amt ? inr(sum(amt)) : `BAG ${i + 1}`}</Text>
                    {amt && amt.fake > 0 ? <Text style={styles.fake}>{inr(amt.fake)} fake</Text> : null}
                  </Panel>
                </TouchableOpacity>
              );
            })}
          </View>
          <Body>{hint()}</Body>
          {g.here.bell ? <Small>🔔 Your doorbell is fitted.</Small> : null}
          {g.here.dusted ? <Small>🧪 You powdered this one.</Small> : null}
          {g.here.mine && from !== null ? (
            <View style={styles.row}>
              {[STEP, 1000, 2000].map((a) => <Chip key={a} label={inr(a)} on={amount === a} onPress={() => setAmount(a)} />)}
              <Chip label="ALL" on={amount === "all"} onPress={() => setAmount("all")} />
            </View>
          ) : null}
          {g.role === "judge" && g.here.mine ? <ComicButton label="ADD A BAG (FREE)" color={C.yellow} disabled={!!g.busy} onPress={() => conn.act({ k: "bag" })} /> : null}
          {g.role === "thief" && !g.here.mine && !g.here.spent && !plantMode && g.phase === "blackout" ? (
            <View style={styles.row}>
              <Chip label="Normal · 3s" on={!quiet} onPress={() => setQuiet(false)} />
              <Chip label="🤫 Quiet · 5s" on={quiet} onPress={() => setQuiet(true)} />
              <Small>{quiet ? "Your hands don't show." : "Your hands show you at work."}</Small>
            </View>
          ) : null}
          {g.role === "thief" && !g.here.mine && carrying > 0 && !g.here.spent ? (
            <View style={styles.row}>
              <Small>Plant money here:</Small>
              {g.carry.real > 0 ? <Chip label={`Real ${inr(g.carry.real)}`} on={plantMode === "real"} onPress={() => setPlantMode(plantMode === "real" ? null : "real")} /> : null}
              {g.carry.fake > 0 ? <Chip label={`Fake ${inr(g.carry.fake)}`} on={plantMode === "fake"} onPress={() => setPlantMode(plantMode === "fake" ? null : "fake")} /> : null}
            </View>
          ) : null}
          {g.role === "locksmith" ? (
            g.here.locked ? <Body>🔒 You locked this one. The alarm is set.</Body>
            : <ComicButton label="🔒 LOCK AND ALARM IT" color={C.yellow} disabled={!!g.busy} onPress={() => conn.act({ k: "lock" })} />
          ) : null}
        </Sheet>
      ) : null}

      {g.phase === "intro" && inSession ? <Tour g={g} conn={conn} onFocus={onFocus} /> : null}

      {g.phase === "court" && g.court && inSession && open !== "phone" && open !== "inbox" ? (
        courtOpen ? (
          <Sheet title={`⚖️ ${COURT_STEP[g.court.step]}`} dots={g.court.step === "guess" ? "pink" : "yellow"} onClose={() => setCourtOpen(false)}>
            <CourtPanel g={g} conn={conn} name={name} />
          </Sheet>
        ) : <View style={styles.courtBtn}><ComicButton label="⚖️ COURT" color={C.yellow} onPress={() => setCourtOpen(true)} /></View>
      ) : null}

      {(g.phase === "lit" || (g.phase === "court" && !courtOpen)) && g.totals && !open ? (
        <View style={styles.totals} pointerEvents="none">
          <Panel color={C.paper} style={{ padding: 10 }}>
            <Caption text="EVERYONE'S MONEY" />
            {Object.entries(g.totals).sort((a, b) => b[1] - a[1]).map(([id, t]) => {
              const d = g.deltas?.[id] ?? 0;
              return (
                <Text key={id} style={styles.totalsRow}>{name(id)}  <Text style={styles.money}>{inr(t)}</Text>
                  {d ? <Text style={[styles.delta, { color: d < 0 ? C.red : "#2E9E44" }]}>  {d < 0 ? "−" : "+"}{inr(Math.abs(d))}</Text> : null}
                </Text>
              );
            })}
            <Text style={styles.small}>Change since the last time the lights came on.</Text>
          </Panel>
        </View>
      ) : null}

      {g.phase === "over" && g.totals ? <Final g={g} name={name} clock={clock} points={points} /> : null}
    </>
  );

  function hint(): string {
    const h = g!.here!;
    if (g!.busy) return "Busy… walking away stops it.";
    if (h.mine) {
      if (carrying > 0) return "Tap a bag to put what you're carrying in it.";
      if (h.bags < 2) return g!.role === "judge" ? "One bag. Add more to spread your money." : "Only one bag. Buy more at the shop to spread your money.";
      return from === null ? "Tap a bag to move money out of it." : "Now tap where it goes. Shh… everyone at a locker looks the same!";
    }
    if (g!.role === "thief") {
      if (h.spent) return "You already tried this one tonight.";
      if (plantMode) return `Tap a bag to plant your ${plantMode} money in it.`;
      return "Pick one bag to open. If it's empty, this locker is done for tonight.";
    }
    return strongbox ? "The Judge's money." : "Someone else's locker.";
  }

  function tapBag(i: number) {
    const h = g!.here!;
    if (h.mine) {
      if (carrying > 0) return conn.act({ k: "deposit", bag: i });
      if (from === null) return setFrom(i);
      if (from === i) return setFrom(null);
      const src = g!.bags?.[from];
      const amt = amount === "all" ? (src ? sum(src) : 0) : amount;
      conn.act({ k: "move", from, to: i, amount: amt });
      setFrom(null);
      return;
    }
    if (g!.role !== "thief" || h.spent) return;
    if (plantMode) {
      conn.act({ k: "plant", bag: i, real: plantMode === "real", amount: plantMode === "real" ? g!.carry.real : g!.carry.fake });
      setPlantMode(null);
    } else conn.act({ k: "rob", bag: i, quiet });
  }
}

const COURT_STEP = { accuse: "ACCUSATIONS", verdict: "THE VERDICT", appeal: "APPEALS", vote: "THE VOTE", guess: "WHO WAS WHO?" } as const;
const rulerName = (g: GameView) => (g.court?.rulerRole === "judge" ? "the Judge" : "the Detective");

// ── comic building blocks ────────────────────────────────────────────
// A panel: thick ink border with a hard black shadow behind it.
function Panel({ children, color = C.paper, style, dots }: { children: React.ReactNode; color?: string; style?: StyleProp<ViewStyle>; dots?: keyof typeof DOTS }) {
  const inner = <View style={[styles.panel, { backgroundColor: color }, style]}>{children}</View>;
  return (
    <View>
      <View style={styles.shadow} />
      {dots ? (
        <ImageBackground source={DOTS[dots]} resizeMode="repeat" style={[styles.panel, style]} imageStyle={{ borderRadius: 2 }}>{children}</ImageBackground>
      ) : inner}
    </View>
  );
}
function Press({ children, style, color, onPress, disabled }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; color: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.8} style={style}>
      <Panel color={disabled ? "#D9D9D9" : color} style={{ paddingHorizontal: 10, paddingVertical: 6 }}>{children}</Panel>
    </TouchableOpacity>
  );
}
function ComicButton({ label, color, onPress, disabled }: { label: string; color: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Press color={color} onPress={onPress} disabled={disabled}>
      <Text style={[styles.btnText, disabled && { color: "#8A8A8A" }]}>{label}</Text>
    </Press>
  );
}
function Caption({ text, big, color = C.yellow, center }: { text: string; big?: boolean; color?: string; center?: boolean }) {
  return <View style={[styles.caption, { backgroundColor: color }, center && { alignSelf: "center" }]}><Text style={[styles.captionText, big && { fontSize: 22 }]}>{text}</Text></View>;
}
function Bubble({ text, loud }: { text: string; loud?: boolean }) {
  return (
    <View style={[styles.bubble, loud && { borderWidth: 3 }]}>
      <Text style={styles.bubbleText}>{text}</Text>
      <View style={styles.bubbleTail} />
    </View>
  );
}
function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}
function Tile({ icon, label, onPress, off }: { icon: string; label: string; onPress?: () => void; off?: boolean }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={off || !onPress} activeOpacity={0.8}>
      <Panel color={off ? "#E4E4E4" : C.paper} style={styles.tile}>
        <Text style={styles.tileIcon}>{icon}</Text>
        <Text style={styles.tileLabel}>{label}</Text>
      </Panel>
    </TouchableOpacity>
  );
}
const Body = ({ children }: { children: React.ReactNode }) => <Text style={styles.body}>{children}</Text>;
const Small = ({ children }: { children: React.ReactNode }) => <Text style={styles.small}>{children}</Text>;
const Warn = ({ text }: { text: string }) => <Text style={styles.warn}>{text}</Text>;

function Sheet({ title, onClose, children, dots }: { title: string; onClose: () => void; children: React.ReactNode; dots?: keyof typeof DOTS }) {
  return (
    <View style={styles.sheetWrap}>
      <Panel dots={dots} style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Caption text={title} />
          <TouchableOpacity onPress={onClose} hitSlop={12}><Text style={styles.close}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 6 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </Panel>
    </View>
  );
}
function Progress({ label, ms, onStop }: { label: string; ms: number; onStop: () => void }) {
  return (
    <View style={styles.progress}>
      <Text style={styles.busyText}>{label}… {Math.ceil(ms / 1000)}s</Text>
      <TouchableOpacity onPress={onStop}><Text style={styles.stop}>STOP</Text></TouchableOpacity>
    </View>
  );
}

function Goods({ sells, bag, money, onBuy, role, insured }: { sells: ItemKind[]; bag: boolean; money: number; onBuy: (item?: ItemKind) => void; role: Role | null; insured?: boolean }) {
  const mine = sells.filter((k) => ITEMS[k].who === role);
  const general = sells.filter((k) => !ITEMS[k].who);
  const row = (k: ItemKind) => <GoodsRow key={k} icon={ITEMS[k].icon} name={ITEMS[k].name} what={ITEMS[k].what} price={ITEMS[k].price}
    can={money >= ITEMS[k].price && !(k === "insurance" && insured)} note={k === "insurance" && insured ? "Covered" : undefined} onBuy={() => onBuy(k)} />;
  return (
    <View style={{ gap: 8 }}>
      {mine.length ? <Caption text={`ONLY FOR THE ${ROLE[role!].name.toUpperCase()}`} color={C.pink} /> : null}
      {mine.map(row)}
      {bag || general.length ? <Caption text="FOR ANYONE" color={C.paper} /> : null}
      {bag ? <GoodsRow icon="💰" name="A bag" what="Spread your money so the Thief only finds part of it." price={BAG_PRICE} can={money >= BAG_PRICE} onBuy={() => onBuy(undefined)} /> : null}
      {general.map(row)}
    </View>
  );
}
function GoodsRow({ icon, name, what, price, can, onBuy, note }: { icon: string; name: string; what: string; price: number; can: boolean; onBuy: () => void; note?: string }) {
  return (
    <Panel color={C.paper} style={styles.goods}>
      <Text style={styles.goodsIcon}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.goodsName}>{name}</Text>
        <Text style={styles.small}>{what}</Text>
      </View>
      <ComicButton label={note ?? inr(price)} color={C.yellow} disabled={!can} onPress={onBuy} />
    </Panel>
  );
}
function Msg({ m, onReply }: { m: InboxMsg; onReply: () => void }) {
  const head = m.all ? `📢 ${m.sign ? ROLE[m.sign].the.toUpperCase() : "SOMEONE AT A BOOTH"} (TO EVERYONE)` : m.via === "chamber" ? "⚖️ FROM THE CHAMBER PHONE" : "☎️ FROM A PHONE BOOTH";
  return (
    <Panel color={m.all ? C.yellow : C.paper} style={styles.msg}>
      <Text style={styles.msgFrom}>{head}{m.money ? `  ·  💸 ${inr(m.money)}` : ""}</Text>
      {m.text ? <Text style={styles.msgText}>{m.text}</Text> : null}
      {m.reply ? <TouchableOpacity onPress={onReply}><Text style={styles.reply}>↩️ REPLY</Text></TouchableOpacity> : null}
    </Panel>
  );
}

// ── the tour ─────────────────────────────────────────────────────────
function Tour({ g, conn, onFocus }: { g: GameView; conn: LiveConnection; onFocus?: Focus }) {
  const [step, setStep] = useState(0);
  const role = g.role!;
  const lockerSpot = g.locker === CHAMBER || g.locker === null ? { x: CX, y: CY } : spotFor(LOCKER_ARCS[g.locker]);
  const steps: { title: string; text: string; at: { x: number; y: number } | null }[] = [
    { title: `YOU ARE ${ROLE[role].the.toUpperCase()}!`, text: ROLE[role].tip + " Keep it secret: at the end, anyone whose role nobody guesses earns ₹1,000.", at: null },
    g.locker === CHAMBER
      ? { title: "YOUR STRONGBOX", text: "Your ₹7,000 is in the chamber with you (₹2,000 of it fake). Add bags for free to spread it out.", at: { x: CX, y: CY } }
      : { title: `YOUR LOCKER: #${(g.locker ?? 0) + 1}`, text: "Your money is in a bag in here. Lockers have no names: only you know which is yours.", at: lockerSpot },
    { title: "THE SHOP", text: "Bags, batteries, a doorbell, a lantern, and a prop for your role. Paid from your locker, one buyer at a time.", at: spotFor(SHOP_ARC) },
    { title: "PHONE BOOTHS", text: "Send messages and money, or post to everyone. Read messages anywhere. A booth glows while it's in use!", at: spotFor([BOOTHS[0] - 2, BOOTHS[0] + 2]) },
    { title: "THE JUDGE'S CHAMBER", text: "Always lit, and everyone inside looks the same. At most 3 visitors.", at: { x: CX, y: CY } },
    { title: "CASH ON THE FLOOR", text: "Each blackout, envelopes of cash appear across the hall. Walk onto one to grab it, then bank it in your locker. A lantern helps you spot them.", at: null },
    { title: "THEN THE LIGHTS GO OUT", text: `${BLACKOUTS} blackouts, with the lights back on between them. Then court, then guess who was who. Most real money wins!`, at: null },
  ];
  const last = step >= steps.length - 1;
  useEffect(() => { onFocus?.(g.ready?.me ? null : steps[step]?.at ?? null); }, [step, g.ready?.me]);
  useEffect(() => () => onFocus?.(null), []);
  const ready = () => { onFocus?.(null); conn.act({ k: "ready" }); };
  if (g.ready?.me) {
    return <View style={styles.tour} pointerEvents="none"><Bubble text={`Ready! Waiting for the others (${g.ready.count} of ${g.ready.total})… the lights go out when everyone is ready.`} /></View>;
  }
  const s = steps[step];
  return (
    <View style={styles.tour}>
      <Panel dots="yellow" style={{ padding: 14, gap: 8 }}>
        <Text style={styles.tourStep}>{step + 1} / {steps.length}</Text>
        <Text style={styles.tourTitle}>{s.title}</Text>
        <Text style={styles.body}>{s.text}</Text>
        <View style={[styles.row, { alignItems: "center" }]}>
          {!last ? <TouchableOpacity onPress={ready}><Text style={styles.skip}>SKIP THE TOUR</Text></TouchableOpacity> : null}
          <View style={{ flex: 1 }} />
          {step > 0 ? <Chip label="Back" onPress={() => setStep(step - 1)} /> : null}
          <ComicButton label={last ? "I'M READY!" : "NEXT ▸"} color={C.red} onPress={() => (last ? ready() : setStep(step + 1))} />
        </View>
        {g.ready ? <Small>{g.ready.count} of {g.ready.total} ready</Small> : null}
      </Panel>
    </View>
  );
}

// ── court ────────────────────────────────────────────────────────────
function CourtPanel({ g, conn, name }: { g: GameView; conn: LiveConnection; name: (id: string) => string }) {
  const c = g.court!;
  const ruler = c.me === "ruler";
  const phonesHint = <Small>Phones still work: plead your case, or strike a deal, with {rulerName(g)}.</Small>;
  if (c.step === "guess") {
    const roles = g.roleList;
    return (<>
      <Body>Guess the roles! {inr(GUESS_PAY)} for each one you get right. Anyone whose role nobody guesses gets {inr(HIDDEN_PAY)}.</Body>
      {g.ids.filter((id) => id !== conn.you).map((id) => (
        <Panel key={id} color={C.paper} style={{ padding: 8, gap: 6 }}>
          <Text style={styles.goodsName}>{name(id)}</Text>
          <View style={styles.row}>
            {roles.map((r) => <Chip key={r} label={`${ROLE[r].icon} ${ROLE[r].name}`} on={c.myGuesses[id] === r} onPress={() => conn.act({ k: "guess", who: id, role: r })} />)}
          </View>
        </Panel>
      ))}
      {c.guessDone ? <Body>Done! Waiting for the others…</Body> : <ComicButton label="I'M DONE GUESSING" color={C.red} onPress={() => conn.act({ k: "guess", who: null })} />}
    </>);
  }
  if (c.step === "accuse") {
    const ignored = c.ignored.length ? <Small>📜 Ignored the Judge's summons: {c.ignored.map(name).join(", ")}</Small> : null;
    if (ruler) return <><Body>Everyone is choosing who to accuse of being a Thief. You'll rule on each person accused.</Body>{ignored}{phonesHint}</>;
    const pick = c.myAccuse;
    return (<>
      <Body>Who's the Thief? Accuse one person, or nobody. If {rulerName(g)} finds them guilty, everything they stole goes back to its owners, then they lose half of what's left, shared by whoever accused them. Anyone they paid by phone pays back double.</Body>
      {ignored}
      <View style={styles.row}>
        {g.ids.filter((id) => id !== conn.you && id !== c.ruler).map((id) => <Chip key={id} label={name(id)} on={pick === id} onPress={() => conn.act({ k: "accuse", who: id })} />)}
        <Chip label="Nobody" on={pick === null} onPress={() => conn.act({ k: "accuse", who: null })} />
      </View>
      <Small>{pick === undefined ? "You can change your mind until everyone has decided." : pick === null ? "You're accusing nobody." : `You're accusing ${name(pick)}.`}</Small>
    </>);
  }
  return (<>
    {c.step === "verdict" ? <Body>{ruler ? "Rule on each person accused. Anyone you don't rule on in time is not guilty." : `${rulerName(g)[0].toUpperCase() + rulerName(g).slice(1)} is deciding…`}</Body> : null}
    {c.step === "appeal" ? <Body>Think a verdict was bought? Whoever it went against can appeal for {inr(APPEAL_STAKE)}. If most people vote it rigged, it flips and {rulerName(g)} pays a {inr(JUDGE_FINE)} fine.</Body> : null}
    {c.step === "vote" ? <Body>{ruler ? "Everyone is voting on whether your verdicts were fair." : "Was the verdict fair, or RIGGED?"}</Body> : null}
    {c.cases.map((x) => <CaseRow key={x.who} x={x} g={g} conn={conn} name={name} ruler={ruler} />)}
    {c.step === "verdict" || c.step === "appeal" ? phonesHint : null}
  </>);
}

function CaseRow({ x, g, conn, name, ruler }: { x: CaseView; g: GameView; conn: LiveConnection; name: (id: string) => string; ruler: boolean }) {
  const step = g.court!.step;
  return (
    <Panel color={C.paper} style={{ padding: 10, gap: 6 }}>
      <View style={[styles.row, { alignItems: "center", justifyContent: "space-between" }]}>
        <Text style={styles.goodsName}>{name(x.who).toUpperCase()} <Text style={styles.small}>· accused by {x.accusers}{x.byMe ? " (you too)" : ""}</Text></Text>
        {x.guilty === null ? null : <Text style={[styles.verdict, { color: x.guilty ? C.red : "#2F80ED" }]}>{x.guilty ? "GUILTY!" : "FREE!"}</Text>}
      </View>
      {x.guilty === null ? (
        ruler && step === "verdict" ? (
          <View style={styles.row}>
            <ComicButton label="GUILTY!" color={C.red} onPress={() => conn.act({ k: "rule", who: x.who, guilty: true })} />
            <ComicButton label="NOT GUILTY" color={C.green} onPress={() => conn.act({ k: "rule", who: x.who, guilty: false })} />
          </View>
        ) : <Small>Waiting for the verdict…</Small>
      ) : null}
      {x.appeal ? <Small>📣 Appealed{x.appeal === "me" ? " by you" : ""} · {x.votes} voted</Small> : null}
      {x.canAppeal ? <ComicButton label={`📣 APPEAL · ${inr(APPEAL_STAKE)}`} color={C.yellow} onPress={() => conn.act({ k: "appeal", who: x.who })} /> : null}
      {x.canVote ? (
        <View style={styles.row}>
          <ComicButton label={x.myVote === "fair" ? "👍 FAIR ✓" : "👍 FAIR"} color={C.green} onPress={() => conn.act({ k: "vote", who: x.who, rigged: false })} />
          <ComicButton label={x.myVote === "rigged" ? "🤑 RIGGED! ✓" : "🤑 RIGGED!"} color={C.red} onPress={() => conn.act({ k: "vote", who: x.who, rigged: true })} />
        </View>
      ) : null}
    </Panel>
  );
}

// ── the final count ──────────────────────────────────────────────────
function Final({ g, name, clock, points }: { g: GameView; name: (id: string) => string; clock: string; points?: Record<string, number> }) {
  const rows = Object.entries(g.totals!).sort((a, b) => b[1] - a[1]);
  const c = g.court;
  return (
    <View style={styles.final}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingTop: TOP + 8 }}>
        <Panel dots="yellow" style={{ padding: 14, alignItems: "center" }}>
          <Text style={styles.win}>{name(rows[0][0]).toUpperCase()} {rows[0][0] ? "WINS!" : ""}</Text>
          <Text style={styles.body}>real money only · fakes are worthless</Text>
        </Panel>
        <Panel color={C.paper} style={{ padding: 12 }}>
          {rows.map(([id, t], i) => (
            <View key={id} style={styles.rank}>
              <Text style={styles.rankN}>{i + 1}</Text>
              <Text style={styles.goodsName}>{name(id)}</Text>
              {g.roles?.[id] ? <View style={styles.roleChip}><Text style={styles.roleChipText}>{ROLE[g.roles[id]].icon} {ROLE[g.roles[id]].name}</Text></View> : null}
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.rankM}>{inr(t)}</Text>
                {points?.[id] ? <Text style={styles.small}>+{points[id]} pts</Text> : null}
              </View>
            </View>
          ))}
          {points && !Object.values(points).some((p) => p > 0) ? <Small>No leaderboard points: fewer than 3 people played.</Small> : null}
        </Panel>
        {c ? (
          <Panel dots="pink" style={{ padding: 12, gap: 6 }}>
            <Caption text="MEANWHILE, IN COURT…" />
            {c.cases.length === 0 ? <Body>Nobody was accused.</Body> : null}
            {c.cases.map((x) => (
              <Body key={x.who}>
                {name(x.who)}: <Text style={{ color: x.final ? C.red : "#2F80ED", fontWeight: "900" }}>{x.final ? "GUILTY!" : "FREE!"}</Text>
                {x.rigged === true ? " The appeal found the verdict RIGGED." : x.rigged === false ? " The appeal failed." : ""}
                {x.final && x.returned ? ` Gave back ${inr(x.returned)} they stole.` : ""}
                {x.final && x.moved ? ` Paid ${inr(x.moved)} to their accusers.` : ""}
              </Body>
            ))}
            {(c.fines ?? []).filter((f) => f.why === "corrupt verdict").map((f, i) => <Body key={i}>{name(f.from)} coughs up {inr(f.amount)} for a rigged verdict!</Body>)}
            {Object.values((c.fines ?? []).filter((f) => f.why === "accomplice").reduce((acc, f) => {
              const k = f.from + ">" + f.of; (acc[k] ??= { from: f.from, of: f.of!, got: f.got ?? 0, paid: 0 }).paid += f.amount; return acc;
            }, {} as Record<string, { from: string; of: string; got: number; paid: number }>)).map((a, i) => (
              <Body key={`a${i}`}>{name(a.from)} took {inr(a.got)} from {name(a.of)}: <Text style={{ color: C.red, fontWeight: "900" }}>ACCOMPLICE!</Text> Paid back {inr(a.paid)}.</Body>
            ))}
          </Panel>
        ) : null}
        {c?.bonuses?.length ? (
          <Panel color={C.paper} style={{ padding: 12, gap: 4 }}>
            <Caption text="BONUSES" color={C.green} />
            {c.bonuses.map((b, i) => <Text key={i} style={styles.small}>{name(b.to)} +{inr(b.amount)}: {b.why}</Text>)}
          </Panel>
        ) : null}
        <Panel color={C.paper} style={{ padding: 10, gap: 4 }}>
          {g.slowAt ? <Small>The Thief slowed down when carrying more than {inr(g.slowAt)}.</Small> : null}
          <Small>Back to the lobby{clock.replace(" · ", " in ")}.</Small>
        </Panel>
      </ScrollView>
    </View>
  );
}

function useLabel(k: ItemKind) {
  return k === "battery" ? "BATTERY" : k === "doorbell" ? "FIT BELL" : k === "shoes" ? "WEAR" : k === "lantern" ? "LANTERN" : k === "whistle" ? "WHISTLE"
    : k === "kit" ? "PRINTS" : k === "spare" ? "SPARE LOCK" : k === "dim" ? "DARKEN" : k === "summons" ? "SUMMON" : "USE";
}
function busyLabel(k: string) {
  return k === "move" ? "MOVING MONEY" : k === "rob" ? "OPENING THE BAG" : k === "deposit" ? "BANKING IT" : k === "plant" ? "PLANTING"
    : k === "lock" ? "FITTING THE LOCK" : k === "call" ? "SENDING" : k === "swap" ? "NEW BATTERY" : k === "bag" ? "ADDING A BAG" : k === "sabotage" ? "TAMPERING" : "BUYING";
}

const TOP = Platform.OS === "ios" ? 96 : 72;
const styles = StyleSheet.create({
  panel: { borderWidth: 3, borderColor: INK, borderRadius: 2, overflow: "hidden" },
  shadow: { position: "absolute", top: 5, left: 5, right: -5, bottom: -5, backgroundColor: INK, borderRadius: 2 },
  caption: { alignSelf: "flex-start", borderWidth: 3, borderColor: INK, paddingHorizontal: 8, paddingVertical: 1 },
  captionText: { fontFamily: COMIC, fontSize: 17, letterSpacing: 1, color: INK },
  bubble: { backgroundColor: C.paper, borderWidth: 2.5, borderColor: INK, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, maxWidth: 340 },
  bubbleText: { color: INK, fontSize: 14, fontWeight: "800", textAlign: "center" },
  bubbleTail: { position: "absolute", bottom: -9, left: 28, width: 16, height: 16, backgroundColor: C.paper, borderRightWidth: 2.5, borderBottomWidth: 2.5, borderColor: INK, transform: [{ rotate: "45deg" }] },
  banner: { position: "absolute", top: TOP, left: 12, right: 12, alignItems: "center", gap: 6 },
  bannerLobby: { top: TOP + 150 },
  roleTag: { backgroundColor: C.paper, borderWidth: 2.5, borderColor: INK, paddingHorizontal: 8, paddingVertical: 2 },
  roleText: { fontFamily: COMIC, fontSize: 14, letterSpacing: 1, color: INK },
  inbox: { position: "absolute", top: TOP + 2, left: 12 },
  inboxText: { fontFamily: COMIC, fontSize: 18, letterSpacing: 1, color: INK },
  badge: { position: "absolute", top: -10, right: -10, backgroundColor: C.red, borderWidth: 2, borderColor: INK, borderRadius: 11, minWidth: 22, height: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  badgeText: { color: C.paper, fontSize: 12, fontWeight: "900" },
  toastWrap: { position: "absolute", top: TOP + 130, left: 16, right: 16, alignItems: "center" },
  places: { position: "absolute", right: 22, bottom: 150, gap: 12, alignItems: "flex-end" },
  btnText: { fontFamily: COMIC, fontSize: 19, letterSpacing: 1, color: INK, textAlign: "center" },
  items: { position: "absolute", left: 14, bottom: 196, flexDirection: "row", gap: 10, flexWrap: "wrap", maxWidth: 190 },
  tile: { paddingHorizontal: 8, paddingVertical: 4, alignItems: "center", minWidth: 64 },
  tileIcon: { fontSize: 22 },
  tileLabel: { fontFamily: COMIC, fontSize: 12, letterSpacing: 0.5, color: INK },
  busy: { position: "absolute", bottom: 150, alignSelf: "center", left: 0, right: 0, alignItems: "center" },
  busyText: { fontFamily: COMIC, fontSize: 18, letterSpacing: 1, color: INK },
  stop: { fontFamily: COMIC, fontSize: 18, letterSpacing: 1, color: C.red },
  progress: { flexDirection: "row", gap: 14, alignItems: "center", backgroundColor: C.paper, borderWidth: 3, borderColor: INK, padding: 8 },
  sheetWrap: { position: "absolute", left: 8, right: 14, bottom: 16, maxHeight: "80%" },
  sheet: { padding: 12, gap: 10, backgroundColor: C.cream },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 2 },
  close: { fontSize: 22, fontWeight: "900", color: INK, paddingHorizontal: 4 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: { backgroundColor: C.paper, borderWidth: 2.5, borderColor: INK, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 5 },
  chipOn: { backgroundColor: INK },
  chipText: { color: INK, fontSize: 13, fontWeight: "800" },
  chipTextOn: { color: C.yellow },
  body: { color: INK, fontSize: 14, fontWeight: "700", lineHeight: 20 },
  small: { color: "#333", fontSize: 12, fontWeight: "600", lineHeight: 17 },
  warn: { color: C.red, fontSize: 13, fontWeight: "900" },
  input: { backgroundColor: C.paper, borderWidth: 2.5, borderColor: INK, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15, fontWeight: "700", color: INK, minHeight: 44 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 14 },
  stepBtn: { minWidth: 46 },
  stepTxt: { fontFamily: COMIC, fontSize: 24, color: INK, textAlign: "center" },
  stepVal: { fontFamily: COMIC, fontSize: 26, letterSpacing: 1, color: INK, minWidth: 100, textAlign: "center" },
  bags: { flexDirection: "row", gap: 12, marginVertical: 4 },
  bag: { alignItems: "center", paddingVertical: 8 },
  bagIcon: { fontSize: 32 },
  bagLabel: { fontFamily: COMIC, fontSize: 19, letterSpacing: 1, color: INK },
  fake: { color: C.red, fontSize: 11, fontWeight: "800" },
  pow: { position: "absolute", top: -2, right: -2, backgroundColor: C.paper, borderWidth: 2.5, borderColor: INK, paddingHorizontal: 4, transform: [{ rotate: "10deg" }], zIndex: 2 },
  powText: { fontFamily: COMIC, fontSize: 13, color: INK },
  goods: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8 },
  goodsIcon: { fontSize: 26 },
  goodsName: { color: INK, fontSize: 15, fontWeight: "900" },
  msg: { padding: 10, gap: 4 },
  msgFrom: { fontFamily: COMIC, fontSize: 14, letterSpacing: 1, color: "#444" },
  msgText: { color: INK, fontSize: 16, fontWeight: "800" },
  reply: { fontFamily: COMIC, fontSize: 16, letterSpacing: 1, color: C.red, marginTop: 2 },
  tour: { position: "absolute", left: 10, right: 16, bottom: 196 },
  tourStep: { fontFamily: COMIC, fontSize: 13, letterSpacing: 1, color: "#555" },
  tourTitle: { fontFamily: COMIC, fontSize: 26, letterSpacing: 1, color: INK },
  skip: { fontFamily: COMIC, fontSize: 15, letterSpacing: 1, color: "#555" },
  courtBtn: { position: "absolute", right: 22, bottom: 150 },
  verdict: { fontFamily: COMIC, fontSize: 24, letterSpacing: 1, transform: [{ rotate: "-6deg" }] },
  totals: { position: "absolute", top: TOP + 110, right: 12, minWidth: 160, maxWidth: 250 },
  totalsRow: { color: INK, fontSize: 13, fontWeight: "700", marginTop: 3 },
  money: { fontFamily: COMIC, fontSize: 16, letterSpacing: 1 },
  delta: { fontFamily: COMIC, fontSize: 15, letterSpacing: 1 },
  final: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(17,17,17,0.55)" },
  win: { fontFamily: COMIC, fontSize: 40, letterSpacing: 2, color: C.red, transform: [{ rotate: "-4deg" }], textAlign: "center" },
  rank: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderBottomWidth: 2, borderColor: INK },
  rankN: { fontFamily: COMIC, fontSize: 22, width: 24, color: INK },
  rankM: { marginLeft: "auto", fontFamily: COMIC, fontSize: 20, letterSpacing: 1, color: INK },
  roleChip: { backgroundColor: C.yellow, borderWidth: 2, borderColor: INK, borderRadius: 10, paddingHorizontal: 6 },
  roleChipText: { fontSize: 11, fontWeight: "800", color: INK },
});
