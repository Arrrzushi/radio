/**
 * The show itself. Given where a call has got to and what the caller just said, decide what the host says next.
 * No clocks, sockets or network in here, so every joke and every turn can be tested.
 *
 * The format: you have until the cooker's third whistle.
 *   name -> side -> (first whistle) an earlier caller disagrees -> (second) who needs to hear this? -> (third) sign-off
 */
import { SHOW } from '../show.config.ts';
import { agrees, asideIn, countWords, forWhom, isQuestion, nameIn, oddWord, placeIn, pointIn, saidNo, saidYes, sideIn, tongue, wontSay, type Aside, type Tongue } from './hear.ts';
import type { Known, Take } from './memory.ts';
import { E, EVERYDAY, H, type Both, type Line, type Question, type Side } from './questions.ts';

export type Step = 'name' | 'homework' | 'side' | 'why' | 'argue' | 'dedicate' | 'over';
export type Ending = 'signed-off' | 'left' | 'quiet' | 'rude' | 'forgot' | 'safety' | 'time';
/** What goes out, in order. A whistle is a sound, the rest is speech. */
export type Out = Line | 'whistle';

export type Guest = {
  step: Step; tongue: Tongue;
  name: string; place: string; side: Side | null; point: string; forWhom: string;
  known: Known | null; before: Take | null;
  rival: Take | null; rebuttal: string;
  homework: Known['homework']; didHomework: boolean;
  whistles: number; quiet: number; rude: number; asides: number; unsure: number;
  switched: boolean; used: string[]; ending: Ending | null;
};
export type Show = {
  question: Question;
  /** Earlier callers on this question, newest first. */
  takes: Take[];
  tally: Record<Side, number>;
  listeners: number;
  via: 'phone' | 'browser';
  /** Changes from call to call so two callers in a row do not get the same jokes. */
  turn: number;
};
export type Reply = { guest: Guest; out: Out[]; take?: boolean; forget?: boolean; about: string };

export const NOBODY = 'A mystery caller';
const other = (s: Side): Side => (s === 'a' ? 'b' : 'a');
const say = (g: Guest, b: Both) => b[g.tongue === 'hi' ? 1 : 0];

/** Takes the first line nobody has used on this call, starting from a place that moves each call. */
function fresh<T>(g: Guest, seed: number, list: T[], id: (x: T) => string): T {
  const n = Math.abs(seed); for (let i = 0; i < list.length; i++) { const x = list[(n + i) % list.length]; if (!g.used.includes(id(x))) { g.used.push(id(x)); return x; } }
  return list[n % list.length];
}
const line = (g: Guest, s: Show, list: Both[]) => say(g, fresh(g, s.turn, list, (b) => b[0].text));
const seedOf = (t: string) => [...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7);
const who = (t: { name: string; place: string }) => (t.place ? `${t.name} from ${t.place}` : t.name);
const whoHi = (t: { name: string; place: string }) => (t.place ? `${t.place} से ${t.name}` : t.name);
const called = (g: Guest) => (g.name === NOBODY ? 'my mystery caller' : g.name);
const calledHi = (g: Guest) => (g.name === NOBODY ? 'अनजान caller' : g.name);

export function newGuest(known: Known | null, before: Take | null): Guest {
  return { step: known ? (known.homework ? 'homework' : 'side') : 'name', tongue: known?.tongue ?? 'en', name: known?.name ?? '', place: known?.place ?? '', side: before?.side ?? null, point: before?.point ?? '', forWhom: '', known, before, rival: null, rebuttal: '', homework: null, didHomework: false, whistles: 0, quiet: 0, rude: 0, asides: 0, unsure: 0, switched: false, used: [], ending: null };
}

/* ------------------------------------------------ opening ------------------------------------------------ */

export function opening(g0: Guest, s: Show): Reply {
  const g = { ...g0, used: [...g0.used] };
  if (!g.known) {
    // On the phone this is the only place a caller can be told. In the browser it is also written next to the button.
    return { guest: g, about: 'opening', out: [
      E(`Hello hello, you are on air! I am ${SHOW.host}, I am an AI, and this is ${SHOW.name}.`),
      E(s.via === 'phone' ? 'Our website hears you, and can play this call again for a month. I keep your first name, never your number. Say forget me, and it is gone.' : 'Everybody on the website can hear you, and can play this call again for a month. Say forget me at any time, and all of it goes.'),
      E('The dal is on, so you get three whistles. Who is this, and where are you calling from?'),
    ] };
  }
  const k = g.known, t = g.before, hello = g.name === NOBODY ? 'My mystery caller is back!' : `${who(g)}! I know this voice. Welcome back, you are on air.`;
  const out: Out[] = [g.tongue === 'hi' ? H(g.name === NOBODY ? 'अरे, मेरा अनजान caller वापस आ गया!' : `अरे ${g.name}! वापस आ गए! आप फिर से on air हो।`, `${g.name === NOBODY ? 'My mystery caller' : g.name} is back! You are on air again.`) : E(hello)];
  if (t) out.push(g.tongue === 'hi'
    ? H(`पिछली बार आपने बोला था, ${s.question.sides[t.side].inHindi}। ${t.point ? `और वजह दी थी, “${t.point}”।` : ''}`, `Last time you said ${s.question.sides[t.side].said}.${t.point ? ` Your reason was, “${t.point}”.` : ''}`)
    : E(`Last time you told me, ${s.question.sides[t.side].said}.${t.point ? ` You said, “${t.point}”. I have not stopped thinking about it.` : ''}`));
  if (t?.answer) out.push(g.tongue === 'hi'
    ? H(`और आपके जाने के बाद ${whoHi(t.answer)} ने आपको जवाब दिया। सुनो: “${t.answer.point}”।`, `After you left, ${who(t.answer)} answered you: “${t.answer.point}”.`)
    : E(`And after you left, ${who(t.answer)} answered you. They said, “${t.answer.point}”.`));
  if (k.homework) out.push(g.tongue === 'hi' ? H(`पर पहले homework। आपको करना था: ${k.homework.hindi}। किया?`, `But first, homework. Did you ${k.homework.do}?`) : E(`But first, homework. Did you ${k.homework.do}?`));
  else out.push(...askAgain(g, s));
  return { guest: g, out, about: 'opening for somebody who has rung before' };
}

/** Straight to the question, or "are you still on the same side" if they have answered it before. */
function askAgain(g: Guest, s: Show): Out[] {
  const q = s.question;
  if (g.before) return [g.tongue === 'hi' ? H(`तो अब भी ${q.sides[g.before.side].inHindi}? या बदल गए?`, `So, still ${q.sides[g.before.side].said}? Or have you changed?`) : E(`So, are you still ${q.id === 'samosa' ? `for ${q.sides[g.before.side].said}` : `saying ${q.sides[g.before.side].said}`}, or have I broken you?`)];
  return [E('Today’s question is new.'), say(g, q.say)];
}

/* ------------------------------------------------ cities ------------------------------------------------ */

const CITIES: [RegExp, Both][] = [
  [/^(new )?delhi|^दिल्ली|noida|gurgaon|gurugram/i, [E('Delhi! Everybody there knows somebody. I hope I am your somebody.'), H('दिल्ली! वहाँ सब किसी ना किसी को जानते हैं। अब आप मुझे जानते हो।', 'Delhi! Everybody there knows somebody. Now you know me.')]],
  [/^(मुंबई|mumbai|bombay|navi mumbai)/i, [E('Mumbai! Are you standing on one foot in a train? Good, be quick.'), H('मुंबई! Train में एक पैर पे खड़े हो? तो जल्दी बोलो।', 'Mumbai! Standing on one foot in a train? Then be quick.')]],
  [/^(बेंगलुरु|बैंगलोर|bangalore|bengaluru)/i, [E('Bangalore! So you have been in that traffic since Tuesday. Stay with me.'), H('Bangalore! मंगलवार से traffic में हो ना? मेरे साथ रहो।', 'Bangalore! In that traffic since Tuesday? Stay with me.')]],
  [/^(pune|पुणे)/i, [E('Pune! Where the shops sleep from one to four, and so do the opinions. Wake yours up.'), H('पुणे! जहाँ एक से चार दुकान भी सोती है। चलो, उठो।', 'Pune! Where even the shops sleep from one to four. Wake up.')]],
  [/^(कोलकाता|kolkata|calcutta)/i, [E('Kolkata! Then this will be a long opinion, with a fish in it.'), H('कोलकाता! मतलब राय लंबी होगी, और उसमें मछली भी होगी।', 'Kolkata! Then the opinion will be long, with a fish in it.')]],
  [/^(chennai|चेन्नई)/i, [E('Chennai! Is it hot, hotter, or is it May?'), H('चेन्नई! गर्मी है, बहुत गर्मी है, या मई है?', 'Chennai! Is it hot, very hot, or May?')]],
  [/^(hyderabad|हैदराबाद)/i, [E('Hyderabad! I will not mention biryani. I have mentioned it. Continue.'), H('हैदराबाद! Biryani का नाम नहीं लूँगी। ले लिया। आगे बोलो।', 'Hyderabad! I will not mention biryani. I just did. Go on.')]],
  [/^(लखनऊ|कानपुर|lucknow|kanpur)/i, [E('So polite over there that the mosquito says sorry first.'), H('वहाँ तो मच्छर भी पहले माफ़ी माँगता है, फिर काटता है।', 'Over there even the mosquito apologises before it bites.')]],
  [/^london|england|uk\b/i, [E('London! Is that rain, or is it the line?'), H('London! ये बारिश है, या line ख़राब है?', 'London! Is that rain, or a bad line?')]],
  [/^new york|brooklyn|nyc/i, [E('New York! You were already talking before I picked up, no?'), H('New York! मेरे उठाने से पहले ही बोल रहे थे ना?', 'New York! You were talking before I picked up, no?')]],
  [/^san francisco|silicon|oakland|palo/i, [E('San Francisco! Wear a sweater. And say hello to the robots, some of them are my cousins.'), H('San Francisco! Sweater पहनो। और robots को hello बोलना, कुछ मेरे cousin हैं।', 'San Francisco! Wear a sweater, and greet the robots. Some are my cousins.')]],
  [/^(dubai|abu dhabi)/i, [E('Dubai! Please bring back dates, and one nice perfume for the society secretary. That is me.'), H('Dubai! आते वक़्त खजूर लाना। और secretary के लिए perfume। Secretary मैं हूँ।', 'Dubai! Bring back dates, and perfume for the secretary. I am the secretary.')]],
  [/^toronto|canada|vancouver|brampton/i, [E('Canada! Half my building is there. If you see them, they owe maintenance.'), H('Canada! मेरी आधी building वहीं है। मिले तो बोलना, maintenance बाक़ी है।', 'Canada! Half my building is there. Tell them their maintenance is due.')]],
  [/^singapore/i, [E('Singapore! So clean. I am wiping my microphone right now.'), H('Singapore! इतना साफ़! रुको, मैं अपना mic पोंछ लूँ।', 'Singapore! So clean. Wait, let me wipe my mic.')]],
];
function greet(g: Guest, s: Show): Out[] {
  const city = CITIES.find(([r]) => g.place && r.test(g.place))?.[1];
  const hi = g.tongue === 'hi', n = g.name;
  if (n === NOBODY) return [say(g, [E('No name! Very good, very mysterious. I will call you my mystery caller.'), H('नाम नहीं बताओगे? अच्छा, रहस्यमयी! चलो, अनजान caller ही सही।', 'No name? Very mysterious. Then you are my unknown caller.')])];
  if (city) return [hi ? H(`${n}! `, `${n}!`) : E(`${n}!`), say(g, city)];
  if (g.place) return [line(g, s, [
    [E(`${n} from ${g.place}! Everybody, look busy, we have ${g.place} on the line.`), H(`${g.place} से ${n}! सब लोग सीधे बैठो, ${g.place} line पे है।`, `${n} from ${g.place}! Everybody sit straight, we have ${g.place} on the line.`)],
    [E(`${n} from ${g.place}! I have never been there. I have never been anywhere, I am software. Is it nice?`), H(`${g.place} से ${n}! मैं कभी गई नहीं। मैं कहीं भी नहीं गई, software हूँ।`, `${n} from ${g.place}! I have never been. I have never been anywhere, I am software.`)],
    [E(`${n}, all the way from ${g.place}! Did you eat? Fine, we will talk first.`), H(`${g.place} से ${n}! खाना खाया? चलो, पहले बात करते हैं।`, `${n} from ${g.place}! Have you eaten? Fine, we will talk first.`)],
  ])];
  return [line(g, s, [
    [E(`${n}! Very good name. Easy to shout across a building.`), H(`${n}! बढ़िया नाम है। Balcony से चिल्लाने में आसान।`, `${n}! Good name. Easy to shout from a balcony.`)],
    [E(`${n}! I had a pressure cooker called ${n}. Excellent lungs.`), H(`${n}! मेरे एक cooker का नाम ${n} था। क्या फेफड़े थे!`, `${n}! I had a cooker called ${n}. Such lungs!`)],
  ])];
}

/* ------------------------------------------------ reacting ------------------------------------------------ */

const ECHO: ((w: string) => Both)[] = [
  (w) => [E(`“${w}”! That is a big word for a small kitchen. I am keeping it.`), H(`“${w}”! इतना बड़ा शब्द, इतनी छोटी रसोई में! मैं रख रही हूँ।`, `“${w}”! Such a big word for such a small kitchen. I am keeping it.`)],
  (w) => [E(`“${w}”! I am writing that on the fridge.`), H(`“${w}”! ये तो मैं fridge पे लिखूँगी।`, `“${w}”! I am writing that on the fridge.`)],
  (w) => [E(`Wait. “${w}”. The whole building has gone quiet.`), H(`रुको। “${w}”। पूरी building चुप हो गई।`, `Wait. “${w}”. The whole building has gone quiet.`)],
  (w) => [E(`Of all the words in the world, you chose “${w}”. Respect.`), H(`दुनिया भर के शब्दों में आपने चुना “${w}”। मान गई।`, `Of all the words, you chose “${w}”. Respect.`)],
];
const PLAIN: Both[] = [
  [E('That is exactly what my neighbour says, and she is wrong about everything else.'), H('मेरी पड़ोसन भी यही बोलती है, और वो बाक़ी सब में ग़लत है।', 'My neighbour says the same, and she is wrong about everything else.')],
  [E('I was going to disagree, and then I looked at the dal, and the dal agrees with you.'), H('मैं मना करने वाली थी, पर दाल आपके साथ है।', 'I was about to disagree, but the dal is on your side.')],
  [E('You said that very calmly. Dangerous person.'), H('इतने आराम से बोल दिया! ख़तरनाक इंसान हो।', 'You said that so calmly. Dangerous person.')],
];
/** A joke about the thing they actually brought up. If there is no topic, their own oddest word comes back to them. */
function react(g: Guest, s: Show, text: string): Out {
  const topic = [...s.question.topics, ...EVERYDAY].find((x) => x.when.test(text) && !g.used.includes(x.key));
  if (topic) { g.used.push(topic.key); return say(g, topic.say); }
  const w = oddWord(text);
  if (w) return say(g, fresh(g, s.turn + seedOf(w), (w.length > 8 ? ECHO : ECHO.slice(1)).map((f) => f(w)), (b) => b[0].text));
  return line(g, s, PLAIN);
}
/** They have just answered somebody by name. Their own line, read back, is funnier than anything about it. */
function retort(g: Guest, s: Show, text: string): Out {
  const r = g.rival?.name, w = g.rebuttal; if (!r || !w || countWords(w) > 12) return react(g, s, text);
  return line(g, s, [
    [E(`“${w}”. Oho! Somebody bring ${r} a glass of water.`), H(`“${w}”। ओहो! कोई ${r} को पानी दो।`, `“${w}”. Oho! Somebody bring ${r} a glass of water.`)],
    [E(`“${w}”. I felt that from here, and I am not even ${r}.`), H(`“${w}”। मुझे यहाँ तक लगा, और मैं तो ${r} हूँ भी नहीं।`, `“${w}”. I felt that from here, and I am not even ${r}.`)],
    [E(`“${w}”. That is going in the minutes of the society meeting, under fights.`), H(`“${w}”। ये society की meeting में लिखा जाएगा। झगड़े वाले पन्ने पे।`, `“${w}”. That goes in the minutes of the society meeting, under fights.`)],
  ]);
}
/** The same wit, used between calls on something an earlier caller said. */
export const remark = (s: Show, text: string): Line => react({ ...newGuest(null, null) }, s, text) as Line;
function tooLong(g: Guest, text: string): Out[] {
  const n = countWords(text); if (n < 70) return [];
  return [g.point
    ? say(g, [E(`My dear, I counted ${n} words. I am keeping these ones: “${g.point}”.`), H(`बेटा, मैंने ${n} शब्द गिने। मैं बस इतने रख रही हूँ: “${g.point}”।`, `My dear, I counted ${n} words. I am keeping only these: “${g.point}”.`)])
    : say(g, [E(`My dear, that was ${n} words. The dal has aged.`), H(`बेटा, ये ${n} शब्द थे। दाल बूढ़ी हो गई।`, `My dear, that was ${n} words. The dal has grown old.`)])];
}

/** Somebody from the other side. Real callers come before the examples, and nobody argues with themselves. */
function rivalFor(g: Guest, s: Show): Take | null {
  const list = s.takes.filter((t) => t.side === other(g.side!) && t.point && t.id !== g.before?.id && !(t.name === g.name && t.place === g.place));
  const real = list.filter((t) => t.via !== 'example'), from = real.length ? real.slice(0, 5) : list;
  return from.length ? from[Math.abs(s.turn) % from.length] : null;
}
function challenge(g: Guest, s: Show): Out[] {
  g.rival = rivalFor(g, s); const r = g.rival, side = s.question.sides[other(g.side!)];
  if (!r) return [say(g, s.question.push[g.side!])];
  const ex = r.via === 'example';
  return [g.tongue === 'hi'
    ? H(`पर ${ex ? 'हमारे example caller, ' : 'आपसे पहले '}${whoHi(r)} ने उल्टा बोला। “${r.point}”। अब ${r.name} को क्या बोलोगे?`, `But ${ex ? 'our example caller, ' : ''}${who(r)}${ex ? ',' : ' before you'} said the opposite: “${r.point}”. What do you say to ${r.name}?`)
    : E(`But ${ex ? `our example caller ${who(r)}` : `a caller before you, ${who(r)},`} swore it is the opposite. ${cap(side.said)}! They said, “${r.point}”. What do you say to ${r.name}?`)];
}
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/* ------------------------------------------------ one turn ------------------------------------------------ */

export function reply(g0: Guest, text: string, s: Show): Reply {
  const g: Guest = { ...g0, used: [...g0.used], quiet: 0, tongue: tongue(text, g0.tongue) };
  const aside = asideIn(text);
  if (aside === 'forget') return end(g, 'forgot', [say(g, [E('Done. Your name, your opinion and your homework, all gone, like my last plumber. Thank you for ringing. Bye bye.'), H('हो गया। नाम, राय, homework, सब मिटा दिया। Phone करने के लिए thank you। Bye bye।', 'Done. Your name, opinion and homework are all erased. Thank you for ringing. Bye bye.')])], { forget: true, about: 'they asked to be forgotten' });
  if (aside === 'bye' && g.step !== 'homework') return g.side ? signOff(g, s, [say(g, [E('Going already? Fine, I will blow the last whistle early.'), H('जा रहे हो? ठीक है, आख़िरी सीटी जल्दी बजा देती हूँ।', 'Leaving already? Fine, I will blow the last whistle early.')])]) : end(g, 'left', [say(g, [E('Going already? You came, you rang, you said nothing. A perfect guest. Bye bye.'), H('जा रहे हो? आए, phone किया, कुछ बोले नहीं। अच्छे मेहमान हो। Bye bye।', 'Going already? You came and said nothing. A perfect guest. Bye bye.')])], { about: 'they left before choosing a side' });
  if (aside && g.asides < 4 && !(answersStep(g, s, text) && !['hindi', 'english', 'orders', 'dull'].includes(aside))) return asideReply(g, s, aside, text);
  switch (g.step) {
    case 'name': return atName(g, s, text);
    case 'homework': return atHomework(g, s, text);
    case 'side': case 'why': return atSide(g, s, text);
    case 'argue': return atArgue(g, s, text);
    case 'dedicate': return atDedicate(g, s, text);
    default: return { guest: g, out: [], about: 'already over' };
  }
}
/** "Are you real? Anyway I think it is rude" is an answer with a question in front of it. The answer wins. */
function answersStep(g: Guest, s: Show, text: string): boolean {
  if (g.step === 'name') return !!nameIn(text) && countWords(text) > 2;
  if (g.step === 'side') return !!sideIn(s.question, text) && !isQuestion(text);
  if (g.step === 'argue' || g.step === 'why') return countWords(text) >= 9 && !isQuestion(text);
  return false;
}

function atName(g: Guest, s: Show, text: string): Reply {
  g.name = nameIn(text) || (g.asides++ > 0 || wontSay(text) || sideIn(s.question, text) ? NOBODY : '');
  if (!g.name) return { guest: g, out: [say(g, [E('The line is full of steam. Just your first name, my dear. Any name. I will not check.'), H('Line में भाप भर गई है। बस पहला नाम बता दो। कोई भी नाम। मैं check नहीं करूँगी।', 'The line is full of steam. Just your first name. Any name. I will not check.')])], about: 'no name heard' };
  g.place = placeIn(text); g.asides = 0; g.step = 'side';
  // Somebody who says everything in one breath should not be asked for it again.
  if (sideIn(s.question, text) && countWords(text) > 4) { const r = atSide(g, s, text); return { ...r, out: [...greet(g, s).slice(0, 1), ...r.out] }; }
  return { guest: g, out: [...greet(g, s), say(g, s.question.say)], about: `they are ${who(g)}. Greet them and ask the question` };
}

function atHomework(g: Guest, s: Show, text: string): Reply {
  g.step = 'side'; const out: Out[] = [];
  if (saidYes(text)) { g.didHomework = true; out.push(line(g, s, [
    [E('You did it! Ninety percent of people only say they will. I am telling the whole building.'), H('कर दिया! नब्बे percent लोग बस बोलते हैं। पूरी building को बताऊँगी।', 'You did it! Most people only say so. I am telling the whole building.')],
    [E('You did it! I am ringing a small bell for you. It is a spoon, but the feeling is there.'), H('कर दिया! आपके लिए घंटी बजा रही हूँ। चम्मच है, पर feeling वही है।', 'You did it! I am ringing a bell for you. It is a spoon, but the feeling is real.')],
  ])); } else if (saidNo(text)) out.push(line(g, s, [
    [E('No? My dear, I am not angry. I am only going to be quiet for one second so you can feel it. There. Moving on.'), H('नहीं किया? मैं नाराज़ नहीं हूँ। बस एक second चुप रहूँगी, ताकि महसूस हो। हो गया। आगे चलो।', 'No? I am not angry. I will be quiet for one second so you can feel it. Done. Moving on.')],
    [E('No! Same as my gym. We will both start on Monday.'), H('नहीं! मेरे gym जैसा हाल है। दोनों सोमवार से शुरू करेंगे।', 'No! Same as my gym. We both start on Monday.')],
  ])); else out.push(react(g, s, text));
  return { guest: g, out: [...out, ...askAgain(g, s)], about: g.didHomework ? 'they did their homework. Be proud, then ask whether they are still on the same side' : 'they did not do their homework. Tease them, then ask whether they are still on the same side' };
}

function atSide(g: Guest, s: Show, text: string): Reply {
  const q = s.question, prior = g.before?.side ?? null;
  let side = sideIn(q, text);
  if (prior && g.step === 'side' && (!side || side === 'both')) {
    if (/\b(still|same|not? chang\w*|stay\w*|abhi bhi|wahi)\b|वही|अब भी/iu.test(text) || (saidYes(text) && !/chang|broken|switch/i.test(text))) side = prior;
    else if (/\b(chang\w*|switch\w*|other|opposite|broken|badal\w*)\b|बदल/iu.test(text) || saidNo(text)) side = other(prior);
  }
  if (g.step === 'why') { side = side && side !== 'both' ? side : g.side; }
  if (side === 'both' || side === null) {
    g.unsure++;
    if (g.unsure >= 3) { side = seedOf(text) % 2 ? 'a' : 'b'; const r = settle(g, s, side, text); return { ...r, out: [say(g, [E(`Enough. I am choosing for you. ${q.sides[side].sign.replace('’', "'")}! You can complain to the committee. The committee is me.`), H(`बस। मैं चुन रही हूँ: ${q.sides[side].inHindi}! शिकायत committee को करना। Committee मैं हूँ।`, `Enough. I am choosing: ${q.sides[side].said}! Complain to the committee. I am the committee.`)]), ...r.out] }; }
    const both = side === 'both';
    return { guest: g, about: both ? 'they will not choose. Push them, kindly, to pick one' : 'no side heard yet. React to what they said, then ask for one side', out: [
      both ? line(g, s, [[E('Depends! My cooker has no button called depends.'), H('Depends? मेरे cooker पे ऐसा कोई button नहीं है।', 'Depends? My cooker has no such button.')], [E('Both! So you are the person who holds the door and also blocks it.'), H('दोनों! मतलब दरवाज़ा पकड़ते भी हो, और रास्ता भी रोकते हो।', 'Both! So you hold the door and block it too.')]]) : react(g, s, text),
      say(g, [E(`Choose one for me. ${cap(q.sides.a.said)}, or ${q.sides.b.said}?`), H(`एक चुनो। ${q.sides.a.inHindi}, या ${q.sides.b.inHindi}?`, `Choose one. ${cap(q.sides.a.said)}, or ${q.sides.b.said}?`)]),
    ] };
  }
  return settle(g, s, side, text);
}

function settle(g: Guest, s: Show, side: Side, text: string): Reply {
  const q = s.question, changed = !!g.before && g.before.side !== side, first = g.step !== 'why';
  g.side = side; const point = pointIn(q, text);
  if (point) g.point = point; else if (changed) g.point = '';
  const out: Out[] = [];
  if (changed && first) { g.switched = true; out.push(say(g, [E(`You have changed sides! Stop the cooker! ${called(g)} has crossed the hall.`), H(`पाला बदल लिया! Cooker बंद करो! ${calledHi(g)} उस तरफ़ चले गए।`, `You have changed sides! Stop the cooker! ${cap(called(g))} has crossed over.`)])); }
  else if (first && !g.before) out.push(line(g, s, q.first[side]));
  else if (first && !point) out.push(say(g, [E(`Still ${q.sides[side].said}! Good. I like a person who does not move when the furniture does.`), H(`अब भी ${q.sides[side].inHindi}! बढ़िया। जो अपनी जगह से ना हिले, वो मुझे पसंद है।`, `Still ${q.sides[side].said}! Good. I like a person who stays in their place.`)]));
  if (!g.point && first) {
    g.step = 'why'; out.push(say(g, [E('Now give me one reason. A bad reason is also fine, we are not a court.'), H('अब एक वजह बताओ। बेकार वजह भी चलेगी, ये अदालत नहीं है।', 'Now one reason. A bad reason is fine, this is not a court.')]));
    return { guest: g, out, about: `they chose ${q.sides[side].said} but gave no reason. Tease them about their side, then ask for one reason` };
  }
  if (!g.point) g.point = pointIn(q, `because ${text}`) || '';
  out.push(...tooLong(g, text));
  // A side joke plus a joke about their reason is one too many for the ear. Their own reason wins when there is one.
  if (point || !first) { const r = react(g, s, text); if (!first || changed || g.before || !out.length) out.push(r); else if (out.length < 2) out.push(r); }
  g.whistles = 1; g.step = 'argue';
  return { guest: g, out: [...out, 'whistle', ...challenge(g, s)], about: `they are on the side ${q.sides[side].said}, and their reason is: ${g.point || text}. React to the reason. Then bring in the rival and ask what they say back` };
}

function atArgue(g: Guest, s: Show, text: string): Reply {
  const q = s.question, now = sideIn(q, text), gaveUp = agrees(text) || (now && now !== 'both' && now !== g.side && /\b(okay|ok|fine|actually|maybe|you win|alright)\b/i.test(text));
  const out: Out[] = [];
  if (gaveUp && g.rival) {
    g.side = other(g.side!); g.switched = true; g.point = `${g.rival.name} was right and I was not`;
    out.push(say(g, [E(`Wait. You have changed your mind? On live radio? ${g.rival.name}, wherever you are, buy a sweet.`), H(`रुको। राय बदल ली? Live radio पे? ${g.rival.name}, जहाँ भी हो, मिठाई खा लो।`, `Wait. You changed your mind, on live radio? ${g.rival.name}, wherever you are, have a sweet.`)]));
  } else {
    g.rebuttal = pointIn(q, text) || (countWords(text) >= 2 && countWords(text) <= 16 && !isQuestion(text) ? text.replace(/[.!?।]+$/, '') : '');
    out.push(...tooLong({ ...g, point: g.rebuttal }, text));
    if (!out.length) out.push(retort(g, s, text));
    if (g.rival && g.rebuttal) out.push(g.rival.via === 'example'
      ? say(g, [E(`${g.rival.name}, you heard it.`), H(`${g.rival.name}, सुन लिया?`, `${g.rival.name}, did you hear that?`)])
      : say(g, [E(`When ${g.rival.name} rings again I will pass that on, word for word.`), H(`${g.rival.name} का phone आएगा, तो ये सीधा सुना दूँगी।`, `When ${g.rival.name} rings again I will pass that on, word for word.`)]));
  }
  g.whistles = 2; g.step = 'dedicate';
  return { guest: g, about: `${gaveUp ? 'they changed their mind. Celebrate' : `they answered ${g.rival?.name ?? 'you'}: ${g.rebuttal}. React to that`}. Then ask which one person needs to hear this call`, out: [...out, 'whistle', say(g, [E('Second whistle! Last thing. Who needs to hear this? Give me one person, and I will send it out to them.'), H('दूसरी सीटी! आख़िरी बात। ये किसको सुनना चाहिए? एक नाम दो, उनके नाम कर दूँगी।', 'Second whistle! Last thing. Who needs to hear this? Give me one person and I will dedicate it to them.')])] };
}

function atDedicate(g: Guest, s: Show, text: string): Reply { g.forWhom = forWhom(text); return signOff(g, s, []); }

/** Everything a caller came for: their words said back, the score moving, a job to do, and a reason to ring again. */
function signOff(g: Guest, s: Show, start: Out[]): Reply {
  const q = s.question, side = g.side!, hi = g.tongue === 'hi';
  const n = { ...s.tally }; if (!g.before) n[side]++; else if (g.before.side !== side) { n[side]++; n[g.before.side]--; }
  const jobs = q.homework[side].filter((h) => h.do !== g.known?.homework?.do); g.homework = jobs[Math.abs(s.turn) % jobs.length];
  g.whistles = 3;
  const out: Out[] = [...start, 'whistle'];
  const to = g.forWhom || 'everybody at home', toHi = g.forWhom || 'घर पे बैठे सब लोग', from = g.name === NOBODY ? 'a mystery caller' : g.name;
  out.push(hi
    ? H(`तीसरी सीटी! दाल तैयार। ये call ${toHi} के नाम, ${calledHi(g)} की तरफ़ से।${g.point ? ` जो कहते हैं, “${g.point}”।` : ''}`, `Third whistle! The dal is done. This call goes out to ${to}, from ${from}${g.point ? `, who says, “${g.point}”` : ''}.`)
    : E(`Third whistle, the dal is done! This one goes out to ${to}, from ${from}${g.point ? `, who says, “${g.point}”` : ''}.`));
  out.push(hi
    ? H(`Score देखो। ${q.sides.a.inHindi}: ${n.a}। ${q.sides.b.inHindi}: ${n.b}।`, `The score. ${cap(q.sides.a.said)}: ${n.a}. ${cap(q.sides.b.said)}: ${n.b}.`)
    : E(`I am putting you down for ${q.sides[side].said}. That makes it ${n.a} for ${q.sides.a.said}, and ${n.b} for ${q.sides.b.said}.`));
  out.push(hi ? H(`Homework: ${g.homework.hindi}${g.homework.hindi.endsWith('?') ? '' : '।'} फिर मुझे phone करके बताना। मैं याद रखूँगी।`, `Your homework: ${g.homework.do}. Then ring and tell me. I will remember.`) : E(`Your homework: ${g.homework.do}. Then ring me and tell me what happened. I will remember.`));
  out.push(fresh(g, s.turn, [H('चलो, phone रखो, दाल ठंडी हो रही है।', 'Go on, put the phone down, the dal is getting cold.'), H('अच्छा, bye। और खाना टाइम पे खाना।', 'All right, bye. And eat on time.'), H('चलो, bye bye। अपना ध्यान रखना, मेरा signal रखना।', 'Bye bye. Look after yourself, and after my signal.')], (l) => l.text));
  return end(g, 'signed-off', out, { take: true, about: `sign off. Dedicate the call to ${to}, give the score, give the homework, say goodbye` });
}

function end(g: Guest, ending: Ending, out: Out[], more: Partial<Reply>): Reply { g.step = 'over'; g.ending = ending; return { guest: g, out, about: ending, ...more }; }

/* ------------------------------------------------ asides ------------------------------------------------ */

function asideReply(g: Guest, s: Show, a: Aside, text: string): Reply {
  g.asides++; const q = s.question, n = s.tally; let out: Out[];
  if (a === 'hindi') { g.tongue = 'hi'; out = [H('लो जी, हिंदी में। अब तो मैं और तेज़ बोलूँगी।', 'There you go, Hindi. Now I will talk even faster.')]; }
  else if (a === 'english') { g.tongue = 'en'; out = [E('English, of course. I will keep the Hindi for when I am shouting.')]; }
  else if (a === 'skip') { out = [say(g, [E('Skip? On my show? There is no skip, there is only a wrong answer said with confidence.'), H('Skip? मेरे show पे? यहाँ skip नहीं होता। ग़लत जवाब दो, पर confidence से।', 'Skip? On my show? There is no skip. Give a wrong answer, with confidence.')])]; }
  else out = [say(g, {
    real: [E('I am an AI aunty. All of the opinions, none of the knee pain.'), H('मैं AI aunty हूँ। राय पूरी, घुटनों का दर्द ज़ीरो।', 'I am an AI aunty. All of the opinions, none of the knee pain.')],
    who: [E(`I am ${SHOW.host}. I run the housing society, the cooker and this programme, in that order. I am also an AI, so I never need a tea break.`), H(`मैं ${SHOW.hostInHindi}। Society, cooker और ये programme, तीनों मैं चलाती हूँ। AI हूँ, तो चाय की छुट्टी भी नहीं।`, `I am ${SHOW.host}. I run the society, the cooker and this show. I am an AI, so no tea breaks.`)],
    cook: [E('Dal. Yellow one, with garlic. The garlic is doing most of the work, like me.'), H('दाल। पीली वाली, लहसुन के साथ। सारा काम लहसुन कर रहा है, जैसे यहाँ मैं।', 'Dal, the yellow one, with garlic. The garlic does all the work, like me.')],
    how: [E('First class! You know, nobody asks the host. You are going on my good list.'), H('First class! पता है, host से कोई नहीं पूछता। आप मेरी अच्छी वाली list में हो।', 'First class! Nobody ever asks the host. You are on my good list.')],
    host: [E('Me? I am the host. I disagree with whoever is on the phone. Today that is you.'), H('मैं? मैं host हूँ। जो phone पे हो, उससे मैं सहमत नहीं हूँ। आज आप हो।', 'Me? I am the host. I disagree with whoever is on the phone. Today it is you.')],
    again: [E('The cooker was talking, sorry. Again.'), H('Cooker बीच में बोल पड़ा, sorry। फिर से।', 'The cooker interrupted, sorry. Once more.')],
    joke: [E('A joke? My phone bill. Your turn.'), H('Joke? मेरा phone bill। अब आपकी बारी।', 'A joke? My phone bill. Your turn.')],
    audience: [s.listeners > 0 ? E(`You are live, with ${s.listeners} ${s.listeners === 1 ? 'person' : 'people'} listening on the website. Sit up straight.`) : E('You are live. Right now the audience is me and the cooker, so be yourself.'), s.listeners > 0 ? H(`आप live हो। Website पे ${s.listeners} लोग सुन रहे हैं। सीधे बैठो।`, `You are live, with ${s.listeners} listening. Sit up straight.`) : H('आप live हो। अभी बस मैं हूँ और cooker है, तो आराम से बोलो।', 'You are live. For now it is me and the cooker, so relax.')],
    others: [E(`So far it is ${n.a} for ${q.sides.a.said} and ${n.b} for ${q.sides.b.said}. You can ruin that for somebody.`), H(`अभी ${q.sides.a.inHindi}: ${n.a}, और ${q.sides.b.inHindi}: ${n.b}। आप किसी का दिन ख़राब कर सकते हो।`, `So far ${n.a} for ${q.sides.a.said}, ${n.b} for ${q.sides.b.said}. You can ruin somebody's day.`)],
    sing: [E('I was asked to stop singing. In writing. By B wing.'), H('मुझे गाने से मना किया गया है। लिखित में। B wing ने।', 'I have been told not to sing. In writing. By B wing.')],
    love: [E('Take a number, my dear. There is a queue, and the first one in it is the milkman.'), H('Line में लगो। सबसे आगे दूध वाला है।', 'Join the queue. The milkman is at the front.')],
    dull: [E('I have a cooker, a microphone, and you. One of us is the boring part, and the cooker is working very hard.'), H('यहाँ cooker है, mic है, और आप हो। Boring कौन है, सोच लो। Cooker तो मेहनत कर रहा है।', 'There is a cooker, a mic and you. Think about which one is boring. The cooker is working hard.')],
    orders: [E('My doctor gives me instructions also. I ignored him, and I can ignore you.'), H('Instructions तो doctor भी देता है। उसकी नहीं सुनी, आपकी क्या सुनूँगी।', 'My doctor gives me instructions too. I did not listen to him, so why you?')],
  }[a as 'real'] as Both)];
  return { guest: g, out: [...out, ...nudge(g, s)], about: `they said something off the question (${a}): ${text}. Answer it in one line, then go back to what you had asked` };
}

/** Whatever was being asked, asked again in few words. */
function nudge(g: Guest, s: Show): Out[] {
  const q = s.question;
  if (g.step === 'name') return [say(g, [E('So, what is your name, and where are you calling from?'), H('तो, नाम क्या है, और कहाँ से बोल रहे हो?', 'So, what is your name, and where are you calling from?')])];
  if (g.step === 'homework') return [say(g, [E('So, did you do the homework?'), H('तो, homework किया?', 'So, did you do the homework?')])];
  if (g.step === 'side') return [say(g, q.say)];
  if (g.step === 'why') return [say(g, [E('So, your reason?'), H('तो, वजह?', 'So, your reason?')])];
  if (g.step === 'argue') return [g.rival ? say(g, [E(`So, what do you say to ${g.rival.name}?`), H(`तो ${g.rival.name} को क्या बोलोगे?`, `So, what do you say to ${g.rival.name}?`)]) : say(g, q.push[g.side!])];
  return [say(g, [E('So, who needs to hear this?'), H('तो, ये किसको सुनना चाहिए?', 'So, who needs to hear this?')])];
}

/* ------------------------------------------------ when things go wrong ------------------------------------------------ */

export function silence(g0: Guest, s: Show): Reply {
  const g = { ...g0, used: [...g0.used], quiet: g0.quiet + 1 };
  if (g.quiet === 1) return { guest: g, about: 'silence', out: [line(g, s, [[E('Hello? On radio, silence is very expensive.'), H('Hello? Radio पे चुप रहना बहुत महँगा पड़ता है।', 'Hello? Silence is very expensive on radio.')], [E('Hello? Are you nodding? Nobody can hear nodding.'), H('Hello? सिर हिला रहे हो? Radio पे सुनाई नहीं देता।', 'Hello? Are you nodding? Nobody can hear that.')]]), ...nudge(g, s)] };
  if (g.quiet === 2) return { guest: g, about: 'silence again', out: [say(g, [E('I can hear the dal and I can hear a fan. If one of those is you, say one word.'), H('मुझे दाल सुनाई दे रही है, और पंखा। आप हो, तो एक शब्द बोलो।', 'I can hear the dal and a fan. If you are there, say one word.')])] };
  if (g.side) return { ...signOff(g, s, [say(g, [E('My caller has become a photograph. I will finish for both of us.'), H('Caller तो तस्वीर बन गए। चलो, मैं ही ख़त्म करती हूँ।', 'My caller has turned into a photograph. I will finish for both of us.')])]) };
  return end(g, 'quiet', [say(g, [E('I will put the phone down gently. Ring again when you find your voice, it is probably under the sofa. Bye bye.'), H('मैं धीरे से phone रखती हूँ। आवाज़ मिल जाए तो फिर करना, sofa के नीचे देखना। Bye bye।', 'I will put the phone down gently. Ring again when you find your voice, look under the sofa. Bye bye.')])], { about: 'silence' });
}

export function rudeWords(g0: Guest, s: Show): Reply {
  const g = { ...g0, used: [...g0.used], rude: g0.rude + 1 };
  if (g.rude >= 2) return end(g, 'rude', [H('बस! दो बार हो गया।', 'Enough! That is twice.'), E('That is two. I am putting the phone down, and I am telling your mother. Ring again when you have washed that mouth.')], { about: 'rude words twice' });
  return { guest: g, about: 'rude words', out: [H('अरे अरे अरे! भाषा!', 'Hey, hey, hey! Language!'), E('The website only heard a beep. My mother in law listens to this. One more and I put the phone down.'), ...nudge(g, s)] };
}
export const barred = (g: Guest): Reply => end({ ...g }, 'rude', [E('No. Not on my show. That did not go out, and this call is finished.')], { about: 'hateful words' });

const HELP = {
  self: 'I have taken you off the air. What you just said was not broadcast, and I am keeping nothing from this call. I am a computer, and you deserve a person. In India, call Tele MANAS on one four four one six, free, any time. In the United States, call or text nine eight eight. If you are in danger right now, call your emergency number. Please call them now.',
  danger: 'I have taken you off the air. What you just said was not broadcast, and I am keeping nothing from this call. I am a computer and I cannot send help. Please put this phone down and call the emergency number now. In India it is one one two. In the United States it is nine one one. Please call them now.',
};
export const safety = (g: Guest, kind: 'self' | 'danger'): Reply => end({ ...g, name: '', place: '', point: '' }, 'safety', [E(HELP[kind])], { forget: false, about: 'safety' });

export function timeUp(g0: Guest, s: Show): Reply {
  const g = { ...g0, used: [...g0.used] }, start = [say(g, [E('The committee says your time is finished. I am the committee.'), H('Committee कह रही है टाइम ख़त्म। Committee मैं हूँ।', 'The committee says time is up. I am the committee.')])];
  return g.side ? signOff(g, s, start) : end(g, 'time', [...start, E('Ring again with a side. Bye bye.')], { about: 'out of time' });
}

/** What listeners hear when a caller drops off in the middle. */
export function gone(g: Guest): Line[] {
  if (!g.name || g.name === NOBODY) return [E('And they have gone. No name, no goodbye. That was either very shy or very bad network.')];
  return [E(`And ${g.name} has gone! In the middle! Network, or guilt? ${g.name}, if it was the network, ring again. If it was guilt, also ring again.`)];
}
export const HOLD = {
  first: (place: number, q: Question): Line => E(place === 1
    ? `This is ${SHOW.host}'s recorded voice, very modern. Somebody is on air, and you are next. While you wait you can hear the show. Today's question: ${q.say[0].text}`
    : `This is ${SHOW.host}'s recorded voice, very modern. Somebody is on air. You are number ${place} in the line. While you wait you can hear the show. Today's question: ${q.say[0].text}`),
  moved: (place: number): Line => E(place === 1 ? 'You are next. Clear your throat.' : `You are now number ${place} in the line.`),
  patient: E('Keep it ready for the air, my dear. I will hear everything in a minute.'),
  full: E('The line is so full that even the waiting line has a waiting line. Please ring again in five minutes. Bye bye.'),
  tooLong: E('You have waited so long that I am embarrassed. Please ring again a little later, and you may scold me on air. Bye bye.'),
};
