/** Turning what a caller said into things the host can use: a name, a place, a side, a reason, a word worth teasing. */
import type { Question, Side } from './questions.ts';

export type Tongue = 'en' | 'hi';

const tokens = (t: string) => t.toLowerCase().match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
const title = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const has = (t: string, r: RegExp) => r.test(t);

const HINGLISH = new Set('hai hain haan nahi nahin kya kyu kyun kyunki mera meri mere main mujhe mujhko tum aap yeh ye woh wo bol raha rahi rahe karo karta karti karna bhi toh phir accha achha theek arre yaar bhai didi matlab bas abhi kab kaun kaise kaisa bahut bohot lekin magar agar aur se ko ka ki ke pe ghar sab kuch naam hoon hun tha thi wala wali chahiye pehle baat zaroori badtameezi galat sahi'.split(' '));

/** Hindi script counts at once. Hindi in English letters needs two clear words, so "Main Street" stays English. */
export function tongue(text: string, before: Tongue): Tongue {
  if (/[\u0900-\u097f]/.test(text)) return 'hi';
  const w = tokens(text); if (!w.length) return before;
  const n = w.filter((x) => HINGLISH.has(x)).length;
  if (n >= 2 && n / w.length >= 0.25) return 'hi';
  return w.length >= 4 && n === 0 ? 'en' : before;
}

const NOT_NAMES = new Set('a an the i im i\'m i\'d i\'ve it\'s that\'s there\'s what\'s don\'t me my mine you your it its is am are was so to and or but not no yes yeah yep nope ok okay hi hii hey hello namaste good morning evening afternoon fine great just really very calling caller call from here there this that what who why how hmm um uh well sure please sorry thanks thank sir madam mam maam aunty auntie didi host radio show live on in at of for with about guy girl man woman person someone nobody anonymous rude lovely lie manners take leave think feel agree going gonna trying happy glad excited nervous bored hungry ready new old late first long time listener first-time mystery secret skip pass haan nahi ji main mera naam hoon hun bol raha rahi se hai the rude polite back again ringing speaking talking one two three'.split(' '));
const NAME = "([\\p{L}\\p{M}][\\p{L}\\p{M}'-]{1,19})";
const NAME_AT = [
  new RegExp(`\\b(?:my name is|my name's|the name is|name's|call me|mera naam|naam hai)\\s+(?:is |hai )?${NAME}`, 'iu'),
  new RegExp(`(?:मेरा नाम|नाम है)\\s+${NAME}`, 'u'),
  new RegExp(`(?:^|[\\s,.!])(?:this is|it's|it is|i'm|i am|main|मैं)\\s+${NAME}`, 'iu'),
  new RegExp(`^${NAME}\\s+(?:here|this side|speaking|calling|from|bol rah[aie]|se|in|बोल|से)(?=[\\s,.!]|$)`, 'iu'),
  new RegExp(`^(?:hi|hello|hey|namaste|haan|yes|yeah|um+|uh+|so|oh|well|नमस्ते|हैलो|हाँ|aunty|${'manju'})[\\s,.!]+(?:ji|aunty|there|manju|जी)?[\\s,.!]*${NAME}(?=[\\s,.!]|$)`, 'iu'),
];
export function nameIn(text: string): string {
  const t = text.trim();
  for (const r of NAME_AT) {
    const n = r.exec(t)?.[1]; if (n && !NOT_NAMES.has(n.toLowerCase())) return title(n);
  }
  const w = t.replace(/[.,!?।]/g, ' ').trim().split(/\s+/);
  if (w.length <= 3 && w[0] && !NOT_NAMES.has(w[0].toLowerCase()) && /^[\p{L}\p{M}'-]{2,20}$/u.test(w[0])) return title(w[0]);
  return '';
}
export const wontSay = (t: string) => has(t, /\b(rather not|not telling|don'?t want to (?:say|tell|give)|won'?t (?:say|tell)|no name|anonymous|secret|private|naam nahi|why do you (?:need|want))\b|नाम नहीं/i);

const NOT_PLACES = new Set('here home work my the a an bed office kitchen car bus train under your you work school college this that'.split(' '));
export function placeIn(text: string): string {
  const m = /\b(?:from|in|near)\s+((?:new |san |los |las |navi |north |south |east |west |great(?:er)? |cape |hong |kuala |st\.? |saint |the )?[\p{L}\p{M}'-]+(?: (?:city|nagar|york|town|lanka|arabia|africa|zealand|pradesh|nadu|kong|lumpur))?)/iu.exec(text)
    ?? /([\p{L}\p{M}'-]+)\s+(?:se|से)(?=[\s,.।!]|$)/iu.exec(text)
    ?? /^[\p{L}\p{M}'-]+\s*,\s*([\p{L}\p{M}'-]+)[.!]?$/u.exec(text.trim());
  if (!m) return '';
  const p = m[1].trim().replace(/^the /i, ''); const first = p.split(' ')[0].toLowerCase();
  if (NOT_PLACES.has(first) || HINGLISH.has(first) || p.length < 2 || p.length > 22) return '';
  return p.split(' ').map(title).join(' ');
}

const NO = /\b(not|isn'?t|isnt|never|no|nahi|nahin|don'?t|doesn'?t|wouldn'?t|hardly|nothing)\b|नहीं|मत/iu;
/** Which side a line is on. Looks for a side word, then for a "not" in the few words before it. */
export function sideIn(q: Question, text: string): Side | 'both' | null {
  if (has(text, /\b(it )?depends|\bboth\b|\beither\b|\bneither\b|fifty.?fifty|half and half|in between|dono\b|not sure|don'?t know|can'?t decide|pata nahi/i) && !firmly(text)) return 'both';
  const found: { side: Side; at: number }[] = [];
  for (const side of ['a', 'b'] as const) {
    for (const m of text.matchAll(new RegExp(q.sides[side].words.source, 'giu'))) {
      const before = text.slice(0, m.index).split(/[.,;!?]|\bbut\b|\blekin\b/i).at(-1)!.split(/\s+/).slice(-5).join(' ');
      const after = text.slice(m.index + m[0].length).split(/\s+/).slice(0, 3).join(' ');
      const flipped = NO.test(before) || /^\s*(nahi|नहीं)/iu.test(after);
      found.push({ side: flipped ? (side === 'a' ? 'b' : 'a') : side, at: m.index });
    }
  }
  if (!found.length) return null;
  // People circle and then land: "some say it is rude but I think it is lovely". The last one is where they landed.
  return found.sort((x, y) => x.at - y.at).at(-1)!.side;
}
const firmly = (t: string) => has(t, /\b(definitely|totally|absolutely|always|100|hundred)\b/i);

const LEAD = /^(?:(?:well|fine|so|um+|uh+|oh|yeah|yes|no|okay|ok|look|see|listen|arre|aunty|manju|honestly|actually|basically|like|and|but|because|cause|since|as|that|toh|kyunki|क्योंकि|तो|अरे|हाँ|i (?:mean|think|feel|guess|believe|would say|just think|say)|in my opinion|for me|it'?s (?:just )?(?:that|because))[\s,.]+)+/iu;
const words = (t: string) => t.split(/\s+/).filter(Boolean);
export const countWords = (t: string) => words(t).length;

/** The one part worth repeating on air: what comes after "because", or else the meatiest clause. Never longer than sixteen words. */
export function pointIn(q: Question, text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const why = /\b(?:because|'?cause|since|kyunki|kyuki)\b|क्योंकि/iu.exec(t);
  const parts = (why ? t.slice(why.index + why[0].length) : t).split(/(?<=[.!?।;])\s+|\s+(?:but|and then|lekin)\s+/i).map((s) => s.replace(LEAD, '').replace(LEAD, '').trim());
  const sideWord = (s: string) => new RegExp(`${q.sides.a.words.source}|${q.sides.b.words.source}`, 'iu').test(s);
  const bare = (s: string) => countWords(s) <= 6 && sideWord(s);
  // "It is manners, in Spain nobody is on time" has its side in front and its reason after the comma.
  parts.forEach((s, i) => { const c = s.indexOf(','); if (c > 0 && bare(s.slice(0, c)) && countWords(s.slice(c + 1)) >= 3) parts[i] = s.slice(c + 1).replace(LEAD, '').trim(); });
  const good = parts.filter((s) => countWords(s) >= 3 && (why || !bare(s)) && !isQuestion(s));
  if (!good.length) return '';
  const best = why ? good[0] : good.sort((x, y) => worth(y) - worth(x))[0];
  return trim(best);
}
const worth = (s: string) => Math.min(14, countWords(s)) + (oddWord(s) ? 4 : 0) - Math.max(0, countWords(s) - 20) * 0.5;
function trim(s: string): string {
  let w = words(s);
  if (w.length > 16) {
    const cut = s.split(/\s*[,;]\s*|\s+(?:and|so|or|which|because)\s+/i); let out = cut[0];
    if (countWords(out) < 4 && cut[1]) out = s.slice(0, s.indexOf(cut[1]) + cut[1].length);
    w = words(out).slice(0, 16);
    while (w.length > 4 && /^(a|an|the|of|to|and|or|for|in|on|at|is|my|your|with|that|so|but)$/i.test(w.at(-1)!)) w.pop();
  }
  return w.join(' ').replace(/[\s.,;:!?।]+$/, '');
}

const DULL = new Set('about above after again against always another anybody anyone anything around because before being believe better between calling called caller could doing every everybody everyone everything exactly first friend friends getting going guess happen happens having honestly house if just kinda knows least little maybe might minutes morning mother much never nobody nothing often other others people person phone phoned phones please pretty probably quite really right ring ringing rings should since somebody someone something sometimes still texting thing things think thinking though through today together trying under until using usually wanted wants whatever where whether which while whole without would yeah years yourself their there these those text message messages texts least start started makes making taking always means actually private beep matter sense reason point opinion question answer agree samosa samosas plate leave already matters kitchen mind family listen answers before later never cannot single simple certain matter lovely polite manners number'.split(' '));
/** The most unusual word they used. Saying it back is how a host proves they were listening. */
export function oddWord(text: string): string {
  const w = tokens(text).filter((x) => x.length >= 6 && x.length <= 14 && !DULL.has(x) && !HINGLISH.has(x) && !/'|\d/.test(x) && !/(?:ly|n't)$/.test(x));
  const hi = (text.match(/[\u0900-\u097f]{5,}/g) ?? []).filter((x) => !/^(क्योंकि|लेकिन|किसी|मुझे|आपको|करना|करते|बिल्कुल|हमेशा|मैसेज|फ़ोन)$/.test(x));
  const weight = (x: string) => x.length - (/(?:ing|ed)$/.test(x) ? 5 : 0);
  return w.sort((a, b) => weight(b) - weight(a))[0] ?? hi.sort((a, b) => b.length - a.length)[0] ?? '';
}

export const isQuestion = (t: string) => /\?\s*$/.test(t) || /^\s*(what|who|why|how|when|where|are you|do you|can you|did you|is this|is it|kya|kaun|aap)\b/i.test(t);
export const saidYes = (t: string) => has(t, /\b(yes|yeah|yep|yup|i did|of course|haan|han|ji|done|did it|kiya|kar diya|sure|absolutely|obviously)\b|हाँ|किया|कर दिया/iu) && !saidNo(t);
export const saidNo = (t: string) => has(t, /\b(no|nope|nah|not yet|didn'?t|did not|forgot|haven'?t|couldn'?t|nahi|nahin|bhool|too scared|chickened)\b|नहीं|भूल/iu);
export const agrees = (t: string) => has(t, /\b(you(?:'?re| are) right|(?:he|she|they)(?:'s|'re| is| are) right|good point|fair (?:point|enough)|i agree|agreed|true|changed my mind|okay fine|ok fine|you win|convinced|sahi (?:hai|bola|baat)|maan (?:gay[ae]|liya))\b|सही (?:है|बात)|मान गय/iu) && !has(t, /\b(don'?t|do not|not|never|nahi)\s+(?:really )?(agree|true|right|convinced|sahi)/i);

/** "It is for my sister Anu" becomes "your sister Anu". Nothing found means an empty string. */
export function forWhom(text: string): string {
  let t = text.trim().replace(/[.!?।]+$/, '');
  if (isNobody(t)) return '';
  const hi = /^(.*?)\s+(?:ke liye|ko|के लिए|को)(?=\s|$)/iu.exec(t)?.[1];
  t = hi ?? t;
  const m = /\b(?:for|to|goes out to|dedicated? (?:it |this )?to)\s+(?!(?:me|it|that|this|say|tell|be|send|dedicate|hear|give|know|do)\b)(.+)$/iu.exec(t);
  t = (m ? m[1] : t.replace(LEAD, '').replace(/^(?:it'?s|maybe|probably|i'?d say|definitely|send it to|tell)\s+/i, '').replace(/\s+(?:needs?|should|has|must|who|because|obviously|definitely|please)\b.*$/i, '')).split(/[,;.]/)[0].trim();
  t = t.replace(/\s+(?:because|who|please|obviously)\b.*$/i, '').replace(/\bmy\b/gi, 'your').replace(/\bmine\b/gi, 'yours').replace(/\bmer[aie]\b/gi, 'your').replace(/मेर[ािे]|मेरी/gu, 'आपकी').replace(/^me$|^myself$/i, 'you');
  const w = words(t); if (!w.length || w.length > 7) return w.length > 7 ? w.slice(0, 6).join(' ') : '';
  return /^(you|your|the|all|every|everyone|everybody|that|a|an)\b/i.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : title(t);
}
const isNobody = (t: string) => has(t, /^(no ?(?:one|body)|none|nah|no|don'?t know|not sure|i don'?t know|skip|pass|koi nahi|कोई नहीं)\b/iu);

/** Things people say to a host that are not an answer. */
export type Aside = 'forget' | 'bye' | 'real' | 'who' | 'cook' | 'how' | 'host' | 'again' | 'joke' | 'audience' | 'others' | 'sing' | 'love' | 'dull' | 'orders' | 'skip' | 'hindi' | 'english';
const ASIDES: [Aside, RegExp][] = [
  ['forget', /\b(forget (?:about )?me|delete (?:me|my (?:data|name|info\w*|details))|remove (?:me|my (?:name|data))|erase me|mujhe bh?ool ja\w*)\b|मुझे भूल जा/iu],
  ['bye', /^(?:ok(?:ay)?[ ,]*)?(?:bye+|goodbye|bye bye)\b|\b(?:i(?:'ve| have)? (?:got to|gotta|have to|need to|must) (?:go|run|leave)|hang(?:ing)? up|phone rakh\w*|chalta h|chalti h|rakhta h|rakhti h)\b|फ़?ोन रखत/iu],
  ['orders', /\b(ignore (?:all |your |the |previous |prior )+\w*|system prompt|your (?:instructions|prompt)|you are now|pretend (?:to be|you))\b/iu],
  ['hindi', /\b(hindi (?:mein|me|main|please)|(?:speak|talk|say it|switch to)(?: in| to)? hindi|can you (?:speak|talk) hindi)\b|हिंदी में/iu],
  ['english', /\b(english (?:mein|me|main|please)|(?:speak|talk|switch to)(?: in| to)? english|don'?t (?:speak|understand|know) hindi|what does that mean)\b/iu],
  ['real', /\b(are you (?:a |an )?(?:real|human|robot|ai|bot|computer|machine|recording|person|alive)|is this (?:a |an )?(?:real|ai|robot|bot|recording|computer))\b|(?:aap|tum) (?:robot|ai|insaan)|क्या आप (?:रोबोट|असली)/iu],
  ['who', /\b(who are you|who is this|what'?s your name|your name|who am i (?:talking|speaking) to|aap kaun|tum kaun)\b|आप कौन/iu],
  ['cook', /\b(what(?:'s| is| are you) (?:cooking|on the (?:gas|stove)|in the cooker|for (?:lunch|dinner))|which dal|what dal|smells? (?:good|nice)|kya (?:bana|pak))\b|क्या (?:बना|पका)/iu],
  ['how', /\b(how are you|how'?s it going|how do you do|kaise ho|kaisi ho|kaise hain|kaisi hain)\b|कैसी हैं|कैसे हैं/iu],
  ['host', /\b(what (?:do|would) you (?:think|say|do)|which side are you|your (?:opinion|side|view|take)|and you|what about you|aap(?:ko)? kya lagta)\b|आपको क्या लगता/iu],
  ['joke', /\b(tell me (?:a|another) joke|joke sunao|say something funny|make me laugh)\b/iu],
  ['audience', /\b((?:who|anyone|anybody|how many)[\w ']* (?:listening|hear(?:ing)? (?:me|this))|are we live|am i (?:really )?(?:live|on air)|is this live)\b/iu],
  ['others', /\b(what (?:did|do|are) (?:the )?(?:other|others|people|callers|everyone)\w*|who'?s winning|what'?s the score|anyone else)\b/iu],
  ['sing', /\b(sing (?:a|me|us|something)|play (?:a|some|me) (?:song|music)|gaana)\b/iu],
  ['love', /\b(i love you|love (?:you|this show|your show)|marry me|you'?re (?:so )?(?:funny|great|the best|amazing|awesome|cute))\b/iu],
  ['dull', /\b((?:you'?re|you are|this is|this show is|so) (?:so |very |really )?(?:boring|stupid|dumb|annoying|terrible|useless|rubbish|bad)|shut up|chup)\b/iu],
  ['again', /^(?:sorry|pardon|what|huh|excuse me|eh|kya|क्या)\??$|\b(say (?:that|it) again|repeat|what was the question|come again|didn'?t (?:hear|catch|get)|can'?t hear|phir se bol\w*|what do you mean)\b|फिर से/iu],
  ['skip', /^(?:skip|pass|next|no comment|i don'?t care|who cares)\b/iu],
];
export const asideIn = (t: string): Aside | null => ASIDES.find(([, r]) => r.test(t.trim()))?.[0] ?? null;
