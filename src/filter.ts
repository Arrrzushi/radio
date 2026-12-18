/**
 * What must never reach the public show. This runs on every caller line before it is put in the
 * five second delay, so a blocked line is not "taken down", it was never sent.
 */

const RUDE = [
  'f+u+c+k\\w*', 'motherf\\w*', 'sh[i1]t+(?:ty|s|e|head)?', 'bullshit', 'bitch(?:es|y)?', 'bastards?', 'assholes?', 'arseholes?', 'dick(?:head|s)?', 'prick', 'cunts?', 'wank\\w*', 'twat', 'slut\\w*', 'whores?', 'pussy', 'cock(?:sucker)?', 'tits',
  'ch[uo]+t[iy]+[ya]+\\w*', 'chut', 'b[eh]+nch[o]+d', 'beh?en ?ch[o]+d', 'bh?enchod', 'm[a]+d[a]+r?ch[o]+d', 'bh?o+s[d]?i?[kw]\\w*', 'gaa?nd(?:u)?', 'la[uw]+da', 'lund', 'ran[dn]i', 'haraami?', 'haramkhor', 'kamin[ae]y?', 'bh?adw[ae]', 'jhaa?tu?',
];
const RUDE_HI = ['चूतिय\\S*', 'चुतिय\\S*', 'भेनचोद', 'बहनचोद', 'बेनचोद', 'मादरचोद', 'भोसड़\\S*', 'गांड\\S*', 'गाँड\\S*', 'लौड़\\S*', 'लंड', 'रंडी', 'हराम\\S*', 'कमीन\\S*', 'भड़व\\S*', 'झाट\\S*'];
/** Insults aimed at who somebody is. These end the call and the line is not aired at all. */
const HATE = ['n[i1]gg(?:er|a|ers|as)', 'f[a4]gg?ot?s?', 'k[i1]kes?', 'p[a4]k[i1]s?', 'ch[i1]nks?', 'tr[a4]nn(?:y|ies)', 'ch[ai]+m[a]+r', 'bh?angi', 'k[a]+t[uw]+[ae]', 'mull[ae]h?s?', 'retard(?:ed|s)?', '(?:kill|gas|bomb|hang) (?:all|the) (?:\\w+s|\\w+)'];

const word = (list: string[]) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${list.join('|')})(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
const rude = word(RUDE), rudeHi = word(RUDE_HI), hate = word(HATE);

/** Phone numbers, card numbers, email addresses and links. Spoken digits arrive as digits or as words. */
const DIGIT = '(?:\\d|zero|one|two|three|four|five|six|seven|eight|nine|double|triple|ek|do|teen|char|paanch|chhe|saat|aath|nau)';
const PRIVATE = [
  /[\w.+-]+(?:@| at (?=\w+ dot ))[\w-]+(?:\.| dot )\w+/gi,
  /\bhttps?:\/\/\S+|\bwww\.\S+/gi,
  /\+?\d(?:[\s().-]{0,2}\d){6,}/g,
  new RegExp(`\\b${DIGIT}(?:[\\s,.-]+${DIGIT}){6,}\\b`, 'gi'),
  /\b(?:flat|house|door|plot) (?:number|no\.?) ?\w+/gi,
];

export type Cleaned = { text: string; rude: number; hate: boolean; hidPrivate: boolean };

export function clean(text: string): Cleaned {
  let count = 0, hidPrivate = false;
  let out = text.normalize('NFC').replace(/[\u0000-\u001f<>{}[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  const bad = new RegExp(hate.source, 'iu').test(out);
  for (const r of PRIVATE) out = out.replace(r, () => { hidPrivate = true; return 'something private'; });
  for (const r of [hate, rude, rudeHi]) out = out.replace(r, () => { count++; return 'beep'; });
  return { text: out, rude: count, hate: bad, hidPrivate };
}

const SELF_HARM = /\b(kill(?:ing)? my ?self|suicid\w*|end(?:ing)? (?:my|it) (?:life|all)|(?:want|wish|going|ready) to die|wish i (?:was|were) dead|don'?t want to (?:live|be alive|be here any ?more)|no reason to live|hurt(?:ing)? my ?self|cut(?:ting)? my ?self|self.?harm|marna chaht[aie]|mar jaana chaht[aie]|jeena nahi?n? chaht[aie]|khud ?khushi|aa?tma ?hatya)\b|आत्महत्या|मरना चाहत|मर जाना चाहत|ख़ुदकुशी|खुदकुशी|जीना नहीं चाहत/i;
const DANGER = /\b(i(?:'m| am| think i'm) having a (?:heart attack|stroke|seizure)|(?:i|he|she) (?:can'?t|cannot) breathe|i(?:'ve| have)? (?:took|taken|swallowed) (?:too many|all (?:the|my)) (?:pills|tablets)|overdos\w+|(?:he|she|they|someone|somebody)(?:'s| is| are|) (?:hitting|beating|hits|beats|hurting|hurts|raping|raped|following|threatening|threatens) me|(?:call|need|send) (?:an ambulance|the police|the fire)|(?:my|the) (?:house|flat|building|kitchen|room) is on fire|i(?:'m| am) not safe|i(?:'m| am) being (?:abused|followed|attacked|beaten)|bachao|(?:woh?|pati|husband) (?:mujhe )?maart[aei])\b|बचाओ|मुझे मार(?:ता|ते|ती|\s)|एम्बुलेंस बुला/i;

/** Real trouble, not a figure of speech. "I nearly died laughing" and "only if it is an emergency" are not matches. */
export function trouble(text: string): 'self' | 'danger' | null {
  if (/laugh|hans|हँस/i.test(text) && !SELF_HARM.test(text)) return null;
  return SELF_HARM.test(text) ? 'self' : DANGER.test(text) ? 'danger' : null;
}
