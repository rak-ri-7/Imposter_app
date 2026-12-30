// src/games/pass-the-bomb/data/prompts.ts
// 🎤 The prompt deck. The holder does it themselves (out loud, fast), then
// passes to anyone, except straight back to whoever gave it to them.
// Nobody else has to cooperate, so nobody can stall the room. If a holder
// fakes it, the room calls it out in the replay.
//
// Tokens: the usual [TOKENS] from content.ts ([PLACE] for places), plus [PLAYER] = another
// player still in the round (picked fresh each time).
// Keep every prompt doable in a few seconds: the clock is running.
// `time`: how long the task fairly takes. Inside it, neither stalling rule
// bites (Pass Speed still counts it quick, heat doesn't build).
import type { Instruction } from './content';

const p = (
    id: string,
    text: string,
    extra: Partial<Omit<Instruction, 'id' | 'text' | 'category'>> & { category?: Instruction['category'] } = {}
): Instruction => ({ id, text, category: extra.category ?? 'chaos', ...extra });

export const PROMPTS: Instruction[] = [
    // ── NAME 3 (fast, out loud) ─────────────────────────────────────
    p('pn1', 'Name {n} {[TOPIC_THING]|[TOPIC_THINGS]}', { kind: 'taste', time: 'medium' }),
    p('pn2', 'Name {n} {[TOPIC_THING]|[TOPIC_THINGS]}, no repeats from tonight', { kind: 'taste', time: 'medium' }),
    p('pn3', 'Name {n} {thing|things} you find in [PLACE]', { time: 'medium' }),
    p('pn4', 'Name 3 [CHAIN_TOPIC]s that start with the same letter', { time: 'long' }),
    p('pn5', 'Name 3 [CHAIN_TOPIC]s in 3 seconds', { time: 'medium' }),
    p('pn6', 'Name {n} {word that rhymes|words that rhyme} with "[RHYME]"', { time: 'medium' }),
    p('pn7', 'Name {n} {thing|things} that {is|are} red', { time: 'medium' }),
    p('pn8', 'Name {n} {thing|things} you\'d save in a fire', { time: 'medium' }),
    p('pn9', 'Name {n} {thing|things} you can\'t live without', { time: 'medium' }),
    p('pn10', 'Name {n} {excuse|excuses} for being late', { time: 'medium' }),
    p('pn11', 'Name {n} {thing|things} your mom always says', { time: 'medium' }),
    p('pn12', 'Name {n} {snack|snacks} in one breath', { time: 'medium' }),
    p('pn13', 'Name {n} {app|apps} on your phone you never open', { time: 'medium' }),
    p('pn14', 'Name {n} {song|songs} with a colour in the title', { time: 'long' }),
    p('pn15', 'Name {n} {movie|movies} with a number in the title', { time: 'long' }),

    // ── ABOUT SOMEONE HERE (you say it, they just sit there) ─────────
    p('pp1', 'Do your best impression of [PLAYER]', { kind: 'dare', needs: ['knows'], time: 'long' }),
    p('pp2', 'Say one thing [PLAYER] always says', { kind: 'story', needs: ['knows'], time: 'quick' }),
    p('pp3', 'Give [PLAYER] a new nickname', { kind: 'wholesome', time: 'quick' }),
    p('pp4', 'Compliment [PLAYER] in exactly 5 words', { kind: 'wholesome', time: 'medium' }),
    p('pp5', 'Name {n} {thing|things} [PLAYER] would pack for a desert island', { needs: ['knows'], time: 'medium' }),
    p('pp6', 'Say which celebrity [PLAYER] looks like', { kind: 'dare', time: 'quick' }),
    p('pp7', 'Guess [PLAYER]\'s phone screen time for today', { time: 'quick' }),
    p('pp8', 'Say what job [PLAYER] would have in a zombie movie', { time: 'quick' }),
    p('pp9', 'Describe [PLAYER] using only food', { kind: 'dare', time: 'medium' }),
    p('pp10', 'Say [PLAYER]\'s most-used emoji', { needs: ['knows'], time: 'quick' }),
    p('pp11', 'Name {n} {thing|things} [PLAYER] is secretly great at', { kind: 'wholesome', needs: ['knows'], time: 'medium' }),
    p('pp12', 'Roast [PLAYER] in one sentence', { kind: 'dare', spice: 'cheeky', time: 'medium' }),
    p('pp13', 'Tell the room [PLAYER]\'s worst habit', { kind: 'story', spice: 'cheeky', needs: ['close'], time: 'quick' }),
    p('pp14', 'Say who [PLAYER] would call at 3AM', { kind: 'story', spice: 'cheeky', needs: ['close'], time: 'quick' }),
    p('pp15', 'Rate [PLAYER]\'s outfit out of 10 and say why', { kind: 'dare', spice: 'cheeky', time: 'medium' }),

    // ── PERFORM IT (silly, quick) ───────────────────────────────────
    p('pf1', 'Say "pass the bomb" like a [VOICE]', { kind: 'dare', time: 'medium' }),
    p('pf2', 'Make a [SOUND] sound', { kind: 'dare', time: 'medium' }),
    p('pf3', 'Sing one line of a [SONG_KIND] song', { kind: 'dare', time: 'long' }),
    p('pf4', 'Do 3 [EXERCISE]', { kind: 'dare', time: 'long' }),
    p('pf5', 'Say "red lorry, yellow lorry" 3 times fast', { kind: 'dare', time: 'medium' }),
    p('pf6', 'Spell your name backwards out loud', { kind: 'dare', time: 'medium' }),
    p('pf7', 'Count to 10 in a language you don\'t speak', { kind: 'dare', time: 'long' }),
    p('pf8', 'Give a 5-second wedding speech for the bomb', { kind: 'dare', time: 'long' }),
    p('pf9', 'Announce your pass like a cricket commentator', { kind: 'dare', time: 'medium' }),
    p('pf10', 'Do a villain laugh, then pass dramatically', { kind: 'dare', time: 'medium' }),
    p('pf11', 'Strike your best photo pose', { kind: 'dare', time: 'quick' }),
    p('pf12', 'Say the alphabet backwards from G', { kind: 'dare', time: 'long' }),
    p('pf13', 'Do a slow-motion pass with sound effects', { kind: 'dare', time: 'long' }),
    p('pf14', 'Say a famous movie dialogue', { kind: 'dare', time: 'medium' }),
    p('pf15', 'Whisper your pass like it\'s top secret', { kind: 'dare', time: 'quick' }),

    // ── QUICK CONFESSIONS ───────────────────────────────────────────
    p('pc1', 'Say the last thing you searched on your phone', { kind: 'confess', time: 'quick' }),
    p('pc2', 'Say the last song you played', { kind: 'confess', time: 'quick' }),
    p('pc3', 'Say your most-used emoji', { kind: 'confess', time: 'quick' }),
    p('pc4', 'Say the worst gift you ever got', { kind: 'confess', time: 'quick' }),
    p('pc5', 'Say the last time you cried at a movie', { kind: 'confess', time: 'quick' }),
    p('pc6', 'Admit your guilty-pleasure show', { kind: 'confess', time: 'quick' }),
    p('pc7', 'Say your childhood nickname', { kind: 'confess', needs: ['close'], time: 'quick' }),
    p('pc8', 'Say who you texted last', { kind: 'confess', spice: 'cheeky', time: 'quick' }),
    p('pc9', 'Admit the pettiest thing you\'ve done', { kind: 'confess', spice: 'cheeky', time: 'medium' }),
    p('pc10', 'Say your first crush\'s name', { kind: 'confess', spice: 'cheeky', needs: ['notCouples'], time: 'quick' }),
    p('pc11', 'Admit one lie you told this group', { kind: 'confess', spice: 'savage', needs: ['knows'], time: 'medium' }),
    p('pc12', 'Say who here you\'d least want to be stuck in a lift with', { kind: 'confess', spice: 'savage', time: 'quick' }),

    // ── QUICK OPINIONS (one line, no thinking) ──────────────────────
    p('po1', 'Say your hottest food take', { time: 'quick' }),
    p('po2', 'Pick: mountains or beaches, and one reason', { time: 'medium' }),
    p('po3', 'Say the most overrated [TOPIC_THING]', { kind: 'taste', time: 'quick' }),
    p('po4', 'Say the best [TOPIC_THING] ever, no hesitation', { kind: 'taste', time: 'quick' }),
    p('po5', 'Say what superpower you\'d pick and why', { time: 'medium' }),
    p('po6', 'Say the worst movie you\'ve ever seen', { time: 'quick' }),
    p('po7', 'Say one rule you\'d make if you ran the country', { time: 'medium' }),
    p('po8', 'Describe your day in 3 words', { time: 'quick' }),
];

// ── NOT twists and fallbacks ────────────────────────────────────────
// A twist makes a card harder ("…, but NOT the famous ones"): dealt about
// 40% of the time, with +3 s task time. A fallback is the easier way out
// when you're stuck (slide 2 of the card, flagged in the replay).
export const NOT_CHANCE = 0.4;
export const NOT_EXTRA_MS = 3000;

type Extra = { nots?: string[]; fallback?: Instruction['fallback'] };
const N1 = 'stuckName1', PL = 'stuckPlayer', PF = 'stuckPerform', CF = 'stuckConfess', OP = 'stuckOpinion';
const EXTRAS: Record<string, Extra> = {
    pn1: { fallback: N1, nots: ['but NOT the most famous ones', 'but NOT any already said tonight', 'and do NOT say "umm"'] },
    pn2: { fallback: N1, nots: ['and NOT two starting with the same letter'] },
    pn3: { fallback: N1, nots: ['but NOT anything you can eat', 'but NOT anything with wheels or a screen'] },
    pn4: { fallback: N1, nots: ['but NOT starting with A or S'] },
    pn5: { fallback: N1, nots: ['and NOT two starting with the same letter'] },
    pn6: { fallback: N1, nots: ['and NOT any starting with B', 'and NOT two starting with the same letter'] },
    pn7: { fallback: N1, nots: ['but NOT any food', 'but NOT a fruit or a flag'] },
    pn8: { fallback: N1, nots: ['but NOT your phone, wallet or keys', 'but NOT a person or a pet'] },
    pn9: { fallback: N1, nots: ['but NOT your phone or food', 'but NOT a person'] },
    pn10: { fallback: N1, nots: ['but NOT traffic', 'but NOT traffic, rain or the alarm'] },
    pn11: { fallback: N1, nots: ['but NOT anything about food or sleep'] },
    pn12: { fallback: N1, nots: ['but NOT chips or biscuits', 'but NOT anything sweet'] },
    pn13: { fallback: N1, nots: ['but NOT the ones your phone came with'] },
    pn14: { fallback: N1, nots: ['but NOT red or blue', 'but NOT English songs'] },
    pn15: { fallback: N1, nots: ['but NOT sequels', 'but NOT Hollywood movies'] },

    pp1: { fallback: PL, nots: ['but NOT using your voice: actions only', 'but do NOT make a single sound'] },
    pp2: { fallback: PL, nots: ['but NOT "hi", "bye" or "okay"'] },
    pp3: { fallback: PL, nots: ['but NOT based on their name', 'but NOT anything mean'] },
    pp4: { fallback: PL, nots: ['but NOT about their looks', 'but NOT using "nice", "good" or "great"'] },
    pp5: { fallback: PL, nots: ['but NOT their phone or charger'] },
    pp6: { fallback: PL, nots: ['but NOT an actor or actress', 'but NOT someone from this country'] },
    pp7: { fallback: PL, nots: ['and NOT a round number'] },
    pp8: { fallback: PL, nots: ['but NOT the first one to die', 'but NOT the hero'] },
    pp9: { fallback: PL, nots: ['but NOT dessert', 'but NOT anything spicy'] },
    pp10: { fallback: PL, nots: ['but NOT a laughing face', 'but NOT a heart'] },
    pp11: { fallback: PL, nots: ['but NOT anything to do with work or studies'] },
    pp12: { fallback: PL, nots: ['but NOT about their looks'] },
    pp13: { fallback: PL, nots: ['but NOT their phone habits'] },
    pp14: { fallback: PL, nots: ['but NOT their parents or partner'] },
    pp15: { fallback: PL, nots: ['but NOT higher than 8', 'but NOT lower than 5'] },

    pf1: { fallback: PF, nots: ['and do NOT blink', 'and do NOT laugh'] },
    pf2: { fallback: PF, nots: ['and do NOT smile', 'but NOT using your hands'] },
    pf3: { fallback: PF, nots: ['but NOT the chorus', 'and do NOT laugh'] },
    pf4: { fallback: PF, nots: ['but do NOT let go of the phone', 'counting backwards, NOT forwards'] },
    pf5: { fallback: PF, nots: ['and do NOT get a single word wrong', 'and do NOT smile'] },
    pf6: { fallback: PF, nots: ['and do NOT pause between letters'] },
    pf7: { fallback: PF, nots: ['but do NOT use your fingers', 'and NOT a language anyone here speaks'] },
    pf8: { fallback: PF, nots: ['but NOT using the word "love"', 'and do NOT laugh'] },
    pf9: { fallback: PF, nots: ['but NOT in English', 'but NOT saying "four" or "six"'] },
    pf10: { fallback: PF, nots: ['but NOT out loud: a silent laugh only'] },
    pf11: { fallback: PF, nots: ['but NOT a peace sign or a pout', 'but NOT using your hands'] },
    pf12: { fallback: PF, nots: ['and do NOT pause', 'but NOT the vowels: skip them'] },
    pf13: { fallback: PF, nots: ['and do NOT laugh'] },
    pf14: { fallback: PF, nots: ['but NOT a hero\'s line: villains only', 'but NOT in its original language'] },
    pf15: { fallback: PF, nots: ['and do NOT look at who you pass to'] },

    pc1: { fallback: CF },
    pc2: { fallback: CF },
    pc3: { fallback: CF },
    pc4: { fallback: CF, nots: ['but NOT clothes', 'but NOT from family'] },
    pc5: { fallback: CF },
    pc6: { fallback: CF, nots: ['but NOT a reality show'] },
    pc7: { fallback: CF },
    pc8: { fallback: CF },
    pc9: { fallback: CF, nots: ['but NOT involving anyone here', 'but NOT about food'] },
    pc10: { fallback: CF, nots: ['but NOT a celebrity'] },
    pc11: { fallback: CF, nots: ['but NOT "I\'m on the way"'] },
    pc12: { fallback: CF },

    po1: { fallback: OP, nots: ['but NOT about pineapple on pizza'] },
    po2: { fallback: OP, nots: ['but NOT saying "peaceful"'] },
    po3: { fallback: OP, nots: ['but NOT the obvious one everyone hates'] },
    po4: { fallback: OP, nots: ['but NOT the most famous one'] },
    po5: { fallback: OP, nots: ['but NOT flying or invisibility'] },
    po6: { fallback: OP, nots: ['but NOT one from this year'] },
    po7: { fallback: OP, nots: ['but NOT about traffic or taxes'] },
    po8: { fallback: OP, nots: ['but NOT "good", "tired" or "busy"'] },
};
for (const x of PROMPTS) Object.assign(x, EXTRAS[x.id] ?? {});

// ── MORE PROMPTS ──────────────────────────────────────────────────
// Same rules: you do it, then pass. {n} = 1, 2 or 3 by luck.
const MK = 'stuckMake', FN = 'stuckFinish';
const MORE: Instruction[] = [
    // Name {n} (fast, out loud)
    p('pn16', 'Name {n} {fruit that isn\'t|fruits that aren\'t} round', { time: 'medium', fallback: N1, nots: ['but NOT bananas'] }),
    p('pn17', 'Name {n} {thing|things} in a doctor\'s bag', { time: 'medium', fallback: N1, nots: ['but NOT a stethoscope'] }),
    p('pn18', 'Name {n} {animal that lives|animals that live} in water', { time: 'medium', fallback: N1, nots: ['but NOT any fish'] }),
    p('pn19', 'Name {n} {country|countries} starting with I', { time: 'medium', fallback: N1, nots: ['but NOT India'] }),
    p('pn20', 'Name {n} {city|cities} you\'ve never been to', { time: 'medium', fallback: N1, nots: ['but NOT outside this country'] }),
    p('pn21', 'Name {n} {thing that is|things that are} always cold', { time: 'medium', fallback: N1, nots: ['but NOT ice or snow'] }),
    p('pn22', 'Name {n} {thing|things} you\'d hate to forget on a trip', { time: 'medium', fallback: N1, nots: ['but NOT your phone or charger'] }),
    p('pn23', 'Name {n} {sweet|sweets} you\'d fight someone for', { time: 'medium', fallback: N1, nots: ['but NOT chocolate'] }),
    p('pn24', 'Name {n} {thing|things} in this room that {is|are} blue', { time: 'medium', fallback: N1, nots: ['but NOT clothes'] }),
    p('pn25', 'Name {n} {thing|things} you can do with a spoon', { time: 'medium', fallback: N1, nots: ['but NOT eating'] }),
    p('pn26', 'Name {n} {superhero|superheroes}', { time: 'medium', fallback: N1, nots: ['but NOT from Marvel', 'but NOT anyone who can fly'] }),
    p('pn27', 'Name {n} {cartoon character|cartoon characters} from your childhood', { time: 'medium', fallback: N1, nots: ['but NOT animals'] }),
    p('pn28', 'Name {n} {thing that makes|things that make} a loud noise', { time: 'medium', fallback: N1, nots: ['but NOT vehicles'] }),
    p('pn29', 'Name {n} {word|words} that start with Z', { time: 'medium', fallback: N1, nots: ['but NOT zebra or zero'] }),
    p('pn30', 'Name {n} {thing|things} you\'d buy with a lottery win', { time: 'medium', fallback: N1, nots: ['but NOT a house or a car'] }),
    p('pn31', 'Name {n} {job that starts|jobs that start} early in the morning', { time: 'medium', fallback: N1, nots: ['but NOT farmers'] }),
    p('pn32', 'Name {n} {vegetable|vegetables} you secretly hate', { time: 'medium', fallback: N1, nots: ['but NOT bitter gourd'] }),
    p('pn33', 'Name {n} {thing that comes|things that come} in pairs', { time: 'medium', fallback: N1, nots: ['but NOT body parts'] }),
    p('pn34', 'Name {n} {sport|sports} played with a ball', { time: 'medium', fallback: N1, nots: ['but NOT cricket or football'] }),
    p('pn35', 'Name {n} {thing|things} you see at every wedding', { time: 'medium', fallback: N1, nots: ['but NOT food'] }),
    p('pn36', 'Name {n} {thing that is|things that are} sticky', { time: 'medium', fallback: N1, nots: ['but NOT glue or tape'] }),
    p('pn37', 'Name {n} {game|games} you played as a kid', { time: 'medium', fallback: N1, nots: ['but NOT on a screen'] }),
    p('pn38', 'Name {n} {thing|things} you should never say on a first date', { time: 'medium', fallback: N1, spice: 'cheeky' }),
    p('pn39', 'Name {n} {shoe brand|shoe brands}', { time: 'medium', fallback: N1, nots: ['but NOT Nike or Adidas'] }),
    p('pn40', 'Name {n} {thing|things} people do on a long train ride', { time: 'medium', fallback: N1, nots: ['but NOT sleeping'] }),
    p('pn41', 'Name {n} {song everyone dances|songs everyone dances} to at weddings', { time: 'long', fallback: N1 }),
    p('pn42', 'Name {n} {thing that smells|things that smell} amazing', { time: 'medium', fallback: N1, nots: ['but NOT food'] }),
    p('pn43', 'Name {n} {thing that smells|things that smell} terrible', { time: 'medium', fallback: N1, nots: ['but NOT socks'] }),
    p('pn44', 'Name {n} {flower|flowers}', { time: 'medium', fallback: N1, nots: ['but NOT a rose'] }),
    p('pn45', 'Name {n} {thing|things} you\'d find under a sofa', { time: 'medium', fallback: N1, nots: ['but NOT dust or coins'] }),
    p('pn46', 'Name {n} {festival|festivals} you love', { time: 'medium', fallback: N1, nots: ['but NOT the biggest one'] }),
    p('pn47', 'Name {n} {famous duo|famous duos}', { time: 'long', fallback: N1, nots: ['but NOT cartoon ones'] }),
    p('pn48', 'Name {n} {thing that has|things that have} wheels', { time: 'medium', fallback: N1, nots: ['but NOT cars or bikes'] }),
    p('pn49', 'Name {n} {thing|things} every teacher says', { time: 'medium', fallback: N1, nots: ['but NOT "be quiet"'] }),
    p('pn50', 'Name {n} {excuse|excuses} for not replying to a message', { time: 'medium', fallback: N1, nots: ['but NOT "my phone died"'] }),
    p('pn51', 'Name {n} {thing|things} you\'d do if you were invisible for a day', { time: 'medium', fallback: N1, spice: 'cheeky' }),
    p('pn52', 'Name {n} {dish|dishes} you can actually cook', { time: 'medium', fallback: N1, nots: ['but NOT instant noodles or eggs'] }),
    p('pn53', 'Name {n} {thing that is|things that are} yellow', { time: 'medium', fallback: N1, nots: ['but NOT fruit'] }),
    p('pn54', 'Name {n} {insect|insects}', { time: 'medium', fallback: N1, nots: ['but NOT mosquitoes'] }),
    p('pn55', 'Name {n} {planet|planets}', { time: 'quick', fallback: N1, nots: ['but NOT Earth'] }),
    p('pn56', 'Name {n} {thing|things} you can fold', { time: 'medium', fallback: N1, nots: ['but NOT clothes or paper'] }),
    p('pn57', 'Name {n} {thing that is|things that are} round', { time: 'medium', fallback: N1, nots: ['but NOT a ball'] }),
    p('pn58', 'Name {n} {ice cream flavour|ice cream flavours}', { time: 'medium', fallback: N1, nots: ['but NOT vanilla or chocolate'] }),
    p('pn59', 'Name {n} {movie that made|movies that made} you cry', { time: 'medium', fallback: N1 }),
    p('pn60', 'Name {n} {bird|birds}', { time: 'medium', fallback: N1, nots: ['but NOT a crow or a parrot'] }),
    p('pn61', 'Name {n} {thing people lose|things people lose} all the time', { time: 'medium', fallback: N1, nots: ['but NOT keys'] }),
    p('pn62', 'Name {n} {sound|sounds} you hear at night', { time: 'medium', fallback: N1, nots: ['but NOT dogs barking'] }),
    p('pn63', 'Name {n} {food|foods} you\'d never eat', { time: 'medium', fallback: N1 }),
    p('pn64', 'Name {n} {thing|things} in your bag right now', { time: 'medium', fallback: N1, nots: ['but NOT your phone or wallet'] }),
    p('pn65', 'Name {n} {movie villain|movie villains}', { time: 'medium', fallback: N1, nots: ['but NOT from Hollywood'] }),

    // About someone in the room
    p('pp16', 'Guess [PLAYER]\'s favourite food', { time: 'quick', fallback: PL, nots: ['but NOT anything sweet'] }),
    p('pp17', 'Say what [PLAYER] was like as a kid, in one line', { time: 'medium', fallback: PL, needs: ['knows'] }),
    p('pp18', 'Name {n} {thing|things} [PLAYER] always carries', { time: 'medium', fallback: PL, needs: ['knows'], nots: ['but NOT their phone'] }),
    p('pp19', 'Give [PLAYER] a superhero name', { time: 'quick', fallback: PL, nots: ['but NOT ending in "man" or "woman"'] }),
    p('pp20', 'Say what [PLAYER]\'s ringtone should be', { time: 'quick', fallback: PL }),
    p('pp21', 'Guess the last thing [PLAYER] bought online', { time: 'quick', fallback: PL, nots: ['but NOT clothes'] }),
    p('pp22', 'Say what [PLAYER] would do with a lottery win', { time: 'medium', fallback: PL, nots: ['but NOT travel'] }),
    p('pp23', 'Say which animal [PLAYER] would be, and why', { time: 'medium', fallback: PL, nots: ['but NOT a dog or a cat'] }),
    p('pp24', 'Say [PLAYER]\'s classic excuse for being late', { time: 'quick', fallback: PL, needs: ['knows'] }),
    p('pp25', 'Name a movie [PLAYER] should star in', { time: 'quick', fallback: PL, nots: ['but NOT a comedy'] }),
    p('pp26', 'Describe [PLAYER] in exactly 3 words', { time: 'medium', fallback: PL, nots: ['but NOT "nice", "funny" or "cool"'] }),
    p('pp27', 'Guess [PLAYER]\'s dream holiday spot', { time: 'quick', fallback: PL, nots: ['but NOT a beach'] }),
    p('pp28', 'Say what [PLAYER] will be famous for one day', { time: 'quick', fallback: PL }),
    p('pp29', 'Do [PLAYER]\'s signature move or pose', { time: 'long', kind: 'dare', fallback: PL, needs: ['knows'] }),
    p('pp30', 'Say [PLAYER]\'s catchphrase in their voice', { time: 'medium', kind: 'dare', fallback: PL, needs: ['knows'] }),
    p('pp31', 'Guess how many unread messages [PLAYER] has', { time: 'quick', fallback: PL }),
    p('pp32', 'Say one thing you\'ve learned from [PLAYER]', { time: 'medium', kind: 'wholesome', fallback: PL, needs: ['knows'] }),
    p('pp33', 'Say what [PLAYER] orders at every restaurant', { time: 'quick', fallback: PL, needs: ['knows'] }),
    p('pp34', 'Name the song that sounds like [PLAYER]', { time: 'medium', fallback: PL, nots: ['but NOT a love song'] }),
    p('pp35', 'Give [PLAYER] a video game username', { time: 'quick', fallback: PL }),
    p('pp36', 'Say what [PLAYER] would name their pet', { time: 'quick', fallback: PL }),
    p('pp37', 'Say what [PLAYER] is really doing at 2AM', { time: 'quick', fallback: PL, spice: 'cheeky' }),
    p('pp38', 'Guess [PLAYER]\'s weirdest food combo', { time: 'quick', fallback: PL }),
    p('pp39', 'Thank [PLAYER] for one thing', { time: 'medium', kind: 'wholesome', fallback: PL, needs: ['knows'] }),
    p('pp40', 'Say what [PLAYER] would bring to a party', { time: 'quick', fallback: PL, nots: ['but NOT food or drinks'] }),
    p('pp41', 'Say which TV character [PLAYER] is most like', { time: 'medium', fallback: PL }),
    p('pp42', 'Predict [PLAYER]\'s job in 10 years', { time: 'quick', fallback: PL, nots: ['but NOT their current job'] }),
    p('pp43', 'Say what award [PLAYER] would win', { time: 'quick', fallback: PL }),
    p('pp44', 'Guess the last photo in [PLAYER]\'s gallery', { time: 'quick', fallback: PL, spice: 'cheeky' }),
    p('pp45', 'Copy [PLAYER]\'s dance moves for 3 seconds', { time: 'long', kind: 'dare', fallback: PL, needs: ['knows'] }),

    // Perform it
    p('pf16', 'Say "bomb" in 3 different voices', { time: 'medium', kind: 'dare', fallback: PF, nots: ['and NOT your own voice for any of them'] }),
    p('pf17', 'Do a robot walk for 3 steps', { time: 'medium', kind: 'dare', fallback: PF, nots: ['and do NOT laugh'] }),
    p('pf18', 'Hum a famous movie theme', { time: 'medium', kind: 'dare', fallback: PF, nots: ['but NOT from Hollywood'] }),
    p('pf19', 'Say your name like a news headline', { time: 'medium', kind: 'dare', fallback: PF }),
    p('pf20', 'Do a slow clap for 3 seconds', { time: 'quick', kind: 'dare', fallback: PF, nots: ['and do NOT smile'] }),
    p('pf21', 'Say "unique New York" 3 times fast', { time: 'medium', kind: 'dare', fallback: PF, nots: ['and do NOT stumble once'] }),
    p('pf22', 'Make the sound of a phone ringing', { time: 'quick', kind: 'dare', fallback: PF }),
    p('pf23', 'Act like you just won an award', { time: 'medium', kind: 'dare', fallback: PF, nots: ['but do NOT say "thank you"'] }),
    p('pf24', 'Say the days of the week backwards', { time: 'medium', kind: 'dare', fallback: PF, nots: ['and do NOT pause'] }),
    p('pf25', 'Do your best cat impression', { time: 'quick', kind: 'dare', fallback: PF, nots: ['but NOT saying "meow"'] }),
    p('pf26', 'Do your best dog impression', { time: 'quick', kind: 'dare', fallback: PF, nots: ['but NOT barking'] }),
    p('pf27', 'Calm the bomb down like it\'s a crying baby', { time: 'medium', kind: 'dare', fallback: PF }),
    p('pf28', 'Give the bomb a dramatic goodbye', { time: 'medium', kind: 'dare', fallback: PF, nots: ['and do NOT laugh'] }),
    p('pf29', 'Announce the pass like a railway station announcement', { time: 'medium', kind: 'dare', fallback: PF }),
    p('pf30', 'Do a fake sneeze, then pass', { time: 'quick', kind: 'dare', fallback: PF }),
    p('pf31', 'Say "she sells sea shells" 3 times fast', { time: 'medium', kind: 'dare', fallback: PF, nots: ['and do NOT stumble once'] }),
    p('pf32', 'Moonwalk for 2 steps', { time: 'medium', kind: 'dare', fallback: PF }),
    p('pf33', 'Strike a superhero landing pose', { time: 'quick', kind: 'dare', fallback: PF }),
    p('pf34', 'Count to 5 in a whisper, then shout the pass', { time: 'medium', kind: 'dare', fallback: PF }),
    p('pf35', 'Say one line like a strict school principal', { time: 'medium', kind: 'dare', fallback: PF }),
    p('pf36', 'Give your best villain stare for 3 seconds', { time: 'quick', kind: 'dare', fallback: PF, nots: ['and do NOT blink'] }),
    p('pf37', 'Pretend you\'re hosting a cooking show for 5 seconds', { time: 'long', kind: 'dare', fallback: PF }),
    p('pf38', 'Rap one line about the bomb', { time: 'long', kind: 'dare', fallback: PF, nots: ['but NOT rhyming "bomb" with "mom"'] }),
    p('pf39', 'Give a weather report for this room', { time: 'long', kind: 'dare', fallback: PF }),
    p('pf40', 'Freeze like a statue for 3 seconds', { time: 'quick', kind: 'dare', fallback: PF, nots: ['and do NOT blink'] }),
    p('pf41', 'Clap 3 times above your head', { time: 'quick', kind: 'dare', fallback: PF }),
    p('pf42', 'Say the alphabet up to J as fast as you can', { time: 'medium', kind: 'dare', fallback: PF, nots: ['but NOT the vowels: skip them'] }),
    p('pf43', 'Laugh like a cartoon character', { time: 'quick', kind: 'dare', fallback: PF }),
    p('pf44', 'Do the worst dance move you know', { time: 'medium', kind: 'dare', fallback: PF, nots: ['but do NOT move your feet'] }),
    p('pf45', 'Sell the bomb like a TV shopping host', { time: 'long', kind: 'dare', fallback: PF, nots: ['but NOT saying "bomb"'] }),
    p('pf46', 'Read your battery level like it\'s breaking news', { time: 'quick', kind: 'dare', fallback: PF }),
    p('pf47', 'Dance for 3 seconds without moving your feet', { time: 'medium', kind: 'dare', fallback: PF }),
    p('pf48', 'Say one sentence like a pirate', { time: 'medium', kind: 'dare', fallback: PF }),
    p('pf49', 'Make the bomb\'s ticking sound', { time: 'quick', kind: 'dare', fallback: PF }),
    p('pf50', 'Walk like a model to the nearest wall and back', { time: 'long', kind: 'dare', fallback: PF, nots: ['and do NOT smile'] }),

    // Quick confessions
    p('pc13', 'Say the last thing you ate', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc14', 'Say the last app you opened before this game', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc15', 'Say the last time you were late, and why', { time: 'medium', kind: 'confess', fallback: CF }),
    p('pc16', 'Admit a food you pretend to like', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc17', 'Admit a song you secretly love', { time: 'quick', kind: 'confess', fallback: CF, nots: ['but NOT a recent one'] }),
    p('pc18', 'Say a word you said wrong for years', { time: 'medium', kind: 'confess', fallback: CF }),
    p('pc19', 'Say how many alarms you set in the morning', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc20', 'Admit the last lie you told your parents', { time: 'medium', kind: 'confess', fallback: CF, spice: 'cheeky' }),
    p('pc21', 'Say your weirdest fear', { time: 'quick', kind: 'confess', fallback: CF, nots: ['but NOT an animal'] }),
    p('pc22', 'Say the last thing that made you laugh', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc23', 'Say the most expensive thing you\'ve broken', { time: 'quick', kind: 'confess', fallback: CF, nots: ['but NOT a phone'] }),
    p('pc24', 'Admit the longest you\'ve gone without a bath', { time: 'quick', kind: 'confess', fallback: CF, spice: 'cheeky' }),
    p('pc25', 'Say the phrase you use the most', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc26', 'Say the strangest thing in your bag or pockets', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc27', 'Admit your worst cooking disaster', { time: 'medium', kind: 'confess', fallback: CF }),
    p('pc28', 'Say the last movie you watched', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc29', 'Admit something you pretend to be good at', { time: 'medium', kind: 'confess', fallback: CF }),
    p('pc30', 'Say what your phone wallpaper is', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc31', 'Admit the last time you cried', { time: 'quick', kind: 'confess', fallback: CF, spice: 'cheeky' }),
    p('pc32', 'Say the worst haircut you\'ve ever had', { time: 'quick', kind: 'confess', fallback: CF }),
    p('pc33', 'Admit your guilty-pleasure snack', { time: 'quick', kind: 'confess', fallback: CF, nots: ['but NOT anything sweet'] }),
    p('pc34', 'Admit the most childish thing you still do', { time: 'medium', kind: 'confess', fallback: CF }),
    p('pc35', 'Say the last thing you argued about', { time: 'medium', kind: 'confess', fallback: CF, spice: 'cheeky' }),

    // Quick opinions
    p('po9', 'Say the best time of day, and why', { time: 'medium', fallback: OP, nots: ['but NOT night'] }),
    p('po10', 'Pick: tea or coffee, and one reason', { time: 'medium', fallback: OP, nots: ['but NOT saying "energy"'] }),
    p('po11', 'Pick: rain or sunshine, and one reason', { time: 'medium', fallback: OP }),
    p('po12', 'Say the most useless invention', { time: 'quick', fallback: OP }),
    p('po13', 'Say the best festival food', { time: 'quick', fallback: OP, nots: ['but NOT a sweet'] }),
    p('po14', 'Say the most annoying sound in the world', { time: 'quick', fallback: OP, nots: ['but NOT an alarm'] }),
    p('po15', 'Pick: early bird or night owl, and why', { time: 'medium', fallback: OP }),
    p('po16', 'Say the best age to be, and why', { time: 'medium', fallback: OP }),
    p('po17', 'Say the most overrated food', { time: 'quick', fallback: OP, nots: ['but NOT pizza'] }),
    p('po18', 'Say the most underrated movie', { time: 'quick', fallback: OP }),
    p('po19', 'Say one thing schools should teach', { time: 'medium', fallback: OP, nots: ['but NOT money or cooking'] }),
    p('po20', 'Pick: beach holiday or hill station, and why', { time: 'medium', fallback: OP }),
    p('po21', 'Say the best cartoon ever made', { time: 'quick', fallback: OP }),
    p('po22', 'Pick: cats or dogs, and one reason', { time: 'medium', fallback: OP, nots: ['but NOT saying "cute"'] }),
    p('po23', 'Say the worst household chore', { time: 'quick', fallback: OP, nots: ['but NOT washing dishes'] }),
    p('po24', 'Say the most useless superpower', { time: 'quick', fallback: OP }),
    p('po25', 'Say the best smell in the world', { time: 'quick', fallback: OP, nots: ['but NOT food'] }),
    p('po26', 'Pick: sweet or spicy, and why', { time: 'medium', fallback: OP }),
    p('po27', 'Say the perfect way to spend a Sunday', { time: 'medium', fallback: OP, nots: ['but NOT sleeping'] }),
    p('po28', 'Say one thing that\'s better at night', { time: 'quick', fallback: OP }),
    p('po29', 'Pick: call or text, and why', { time: 'medium', fallback: OP }),
    p('po30', 'Say the best movie snack', { time: 'quick', fallback: OP, nots: ['but NOT popcorn'] }),

    // Make it up
    p('pm1', 'Invent a new word and say what it means', { time: 'long', kind: 'dare', fallback: MK }),
    p('pm2', 'Make up a slogan for the bomb', { time: 'medium', kind: 'dare', fallback: MK, nots: ['but NOT using the word "bomb"'] }),
    p('pm3', 'Make up a name for this group', { time: 'medium', kind: 'dare', fallback: MK }),
    p('pm4', 'Invent a new festival and say what people do', { time: 'long', kind: 'dare', fallback: MK }),
    p('pm5', 'Make up a superhero with a useless power', { time: 'medium', kind: 'dare', fallback: MK }),
    p('pm6', 'Invent a new ice cream flavour', { time: 'quick', kind: 'dare', fallback: MK, nots: ['but NOT anything sweet'] }),
    p('pm7', 'Make up a movie title about tonight', { time: 'medium', kind: 'dare', fallback: MK }),
    p('pm8', 'Make up a 2-line poem about the bomb', { time: 'long', kind: 'dare', fallback: MK, nots: ['but NOT rhyming "bomb" with "mom"'] }),
    p('pm9', 'Invent a new sport in one sentence', { time: 'medium', kind: 'dare', fallback: MK, nots: ['but NOT using a ball'] }),
    p('pm10', 'Name a brand-new colour and describe it', { time: 'medium', kind: 'dare', fallback: MK }),
    p('pm11', 'Say a made-up fact like it\'s true', { time: 'medium', kind: 'dare', fallback: MK, nots: ['and do NOT smile'] }),
    p('pm12', 'Invent a dish from what\'s in your pockets', { time: 'medium', kind: 'dare', fallback: MK }),
    p('pm13', 'Make up a news headline about [PLAYER]', { time: 'medium', kind: 'dare', fallback: MK }),
    p('pm14', 'Give the bomb a name and a backstory', { time: 'long', kind: 'dare', fallback: MK }),
    p('pm15', 'Invent a dance move, name it, and show it', { time: 'long', kind: 'dare', fallback: MK }),
    p('pm16', 'Make up one new rule for this game', { time: 'medium', kind: 'dare', fallback: MK }),
    p('pm17', 'Invent a new emoji and describe it', { time: 'medium', kind: 'dare', fallback: MK }),
    p('pm18', 'Make up a team chant in 5 words', { time: 'medium', kind: 'dare', fallback: MK, nots: ['but NOT using "we" or "win"'] }),
    p('pm19', 'Pitch a new app idea in one line', { time: 'medium', kind: 'dare', fallback: MK, nots: ['but NOT a social media app'] }),
    p('pm20', 'Tell the next player their fortune', { time: 'quick', kind: 'dare', fallback: MK }),

    // Finish the line
    p('pg1', 'Finish this: "The best thing about today was…"', { time: 'quick', fallback: FN }),
    p('pg2', 'Finish this: "I would never…"', { time: 'quick', fallback: FN }),
    p('pg3', 'Finish this: "My secret talent is…"', { time: 'quick', fallback: FN }),
    p('pg4', 'Finish this: "If I were the boss, I\'d…"', { time: 'quick', fallback: FN }),
    p('pg5', 'Finish this: "The worst advice I ever got was…"', { time: 'medium', fallback: FN }),
    p('pg6', 'Finish this: "It really annoys me when…"', { time: 'quick', fallback: FN }),
    p('pg7', 'Finish this: "In 10 years I\'ll be…"', { time: 'quick', fallback: FN }),
    p('pg8', 'Finish this: "My comfort food is…"', { time: 'quick', fallback: FN }),
    p('pg9', 'Finish this: "I laugh every time…"', { time: 'quick', fallback: FN }),
    p('pg10', 'Finish this: "The weirdest thing I believe is…"', { time: 'medium', fallback: FN }),
    p('pg11', 'Finish this: "My dream house has…"', { time: 'quick', fallback: FN }),
    p('pg12', 'Finish this: "I\'m secretly proud that…"', { time: 'medium', fallback: FN }),
];
PROMPTS.push(...MORE);


// ⏱ The task-time allowance per card.
export const PROMPT_TIME_MS = { quick: 5000, medium: 8000, long: 12000 } as const;
export const DEFAULT_ALLOWANCE_MS = PROMPT_TIME_MS.quick;
const TIME_BY_ID: Record<string, number> = Object.fromEntries(
    PROMPTS.map((x) => [x.id, PROMPT_TIME_MS[x.time ?? 'quick']])
);
// A twisted card (id "pn1~n0") gets a little longer.
// "Pass to someone who…" cards get medium time: you need a look around.
export const LOOK_ALLOWANCE_MS = PROMPT_TIME_MS.medium;
export const allowanceFor = (id?: string): number => {
    if (!id) return DEFAULT_ALLOWANCE_MS;
    const [base, ...rest] = id.split('~');
    let ms = TIME_BY_ID[base] ?? LOOK_ALLOWANCE_MS;
    // 🔢 counted cards: 1 answer = quick, 2 = medium at most, 3 = as tagged
    const c = rest.find((x) => x.startsWith('c'));
    if (c === 'c1') ms = Math.min(ms, PROMPT_TIME_MS.quick);
    if (c === 'c2') ms = Math.min(ms, PROMPT_TIME_MS.medium);
    if (rest.some((x) => x.startsWith('n'))) ms += NOT_EXTRA_MS;
    return ms;
};

// Is this card a "do this, then pass" prompt (vs a "pass to someone who…")?
export const isPrompt = (id?: string): boolean => !!id && id.split('~')[0] in TIME_BY_ID;

// Which prompts mention someone else in the room.
export const needsPlayer = (i: Instruction): boolean => i.text.includes('[PLAYER]');
