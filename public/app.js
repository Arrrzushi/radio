// @ts-check
import { Ribbon } from './ribbon.js';
import { Sound } from './sound.js';
import { tape, whom } from './tape.js';
import { Voice, wordsOf } from './voice.js';

const $ = (id) => /** @type {any} */ (document.getElementById(id)), body = document.body;
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const sound = new Sound();
const ribbon = new Ribbon($('voice'), () => 1); // the canvas ends at the loudspeaker
const COLORS = { listening: { host: '#1b1a18', caller: '#c4181e', text: '#fff', callerText: '#fff', line: '#1b1a18', sound: '#1b1a18' }, air: { host: '#ffffff', caller: '#1b1a18', text: '#1b1a18', callerText: '#fff', line: '#ffffff', sound: '#ffffff' } };
const PULSES = { whistle: [0.2, 0.45, 0.75, 0.9, 1, 0.95, 1, 0.9, 1, 0.95, 0.8, 0.5, 0.25], ring: [0.9, 0.5, 0.9, 0.5, 0.9, 0.05, 0.05, 0.9, 0.5, 0.9, 0.5, 0.9], sting: [0.4, 0.6, 0.9, 0.3], jingle: [0.5, 0.3, 0.6, 0.2, 0.7, 0.3, 0.9, 0.2, 1, 0.5, 0.7, 0.2, 0.6, 0.3, 0.8, 0.4], music: [0.5, 0.3, 0.7, 0.2, 0.6, 0.3, 0.5, 0.2, 0.8, 0.3, 0.7, 0.2, 1, 0.3, 0.6, 0.2, 0.5, 0.3, 0.7, 0.4] };
const HINT = 'Pick a side to call. You can talk or type, with no account.';
let show = { name: '', host: 'The host', keepDays: 30 }, question = null, tally = { a: 0, b: 0 }, takes = [], phase = 'listening', myTake = null, listeners = 0;

/* ---------------------------------------- what is being said ---------------------------------------- */

const voice = new Voice({
  start(l) {
    $('source').dataset.who = l.who === 'caller' ? 'caller' : 'host';
    if (l.who === 'sound') { $('source').dataset.sound = l.sound; sound.play(l.sound); ribbon.noise(PULSES[l.sound] ?? PULSES.sting, l.ms); if (l.sound === 'whistle' && phase === 'air') blow(); return; }
    delete $('source').dataset.sound; caption(l); if (phase === 'air' && l.who === 'host') hostTalking(true);
  },
  word(l, w, ms) { if (!l.mine) ribbon.say(l.who, w.text, ms); progress(w.end); },
  end() { delete $('source').dataset.sound; },
  idle() { if (phase !== 'air') return; hostTalking(false); if (call?.ending || call?.over) finish(); else $('text').focus({ preventScroll: true }); },
});
function caption(l) {
  const mine = l.mine; $('caption').dataset.who = l.who; $('whoname').textContent = l.who === 'host' ? show.host : mine ? 'You' : l.place ? `${l.name} from ${l.place}` : l.name ?? 'Caller';
  $('whotag').textContent = l.from === 'example' ? 'Example caller, written by us' : l.from === 'earlier' ? 'Called earlier' : l.who === 'host' ? 'The host, an AI' : !mine ? 'On air now' : '';
  const done = el('span'), todo = el('span', l.text, 'todo'); $('line').replaceChildren(done, todo); $('line').lang = l.lang === 'hi-IN' ? 'hi' : 'en'; $('gloss').textContent = l.en ?? '';
}
function progress(end) { const [a, b] = $('line').children; if (!b) return; const t = a.textContent + b.textContent; a.textContent = t.slice(0, end); b.textContent = t.slice(end); }

/* ---------------------------------------- the two sides ---------------------------------------- */

function score() {
  const n = tally.a + tally.b || 1, share = Math.min(0.68, Math.max(0.32, tally.a / n)), made = takes.length > 0 && takes.every((t) => t.via === 'example');
  document.querySelector('.score')?.setAttribute('style', `--share: ${(share * 100).toFixed(1)}%`); $('examples').hidden = !made;
  for (const s of ['a', 'b']) { for (const e of document.querySelectorAll(`[data-sign=${s}]`)) e.textContent = question[s]; $(`count-${s}`).textContent = `${tally[s]} ${made ? 'example' : 'caller'}${tally[s] === 1 ? '' : 's'}`; }
}
function row(t, fresh) {
  const li = el('li', '', fresh ? 'new' : ''); const by = el('p', '', 'by'); by.append(el('b', t.place ? `${t.name} from ${t.place}` : t.name));
  if (t.forWhom) by.append(`, for ${whom(t.forWhom)}`);
  if (t.via === 'example') by.append(' ', el('span', takes.every((x) => x.via === 'example') ? '' : '(example caller)')); else by.append(`. Called ${when(t.at)}${t.switched ? ' and changed sides' : ''}.`);
  li.append(el('p', t.point ? `“${t.point.charAt(0).toUpperCase()}${t.point.slice(1)}.”` : 'No reason given. Very sure about it.', 'quote'), by);
  if (t.answer) li.append(el('p', `${t.answer.place ? `${t.answer.name} from ${t.answer.place}` : t.answer.name} answered: “${t.answer.point}”`, 'reply')); return li;
}
const when = (at) => { const d = new Date(at), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `today at ${t}` : `${d.toLocaleDateString([], { weekday: 'long' })} at ${t}`; };
function lists(fresh) { for (const s of ['a', 'b']) { const all = takes.filter((t) => t.side === s), shown = all.slice(0, 4); $(`takes-${s}`).replaceChildren(...shown.map((t) => row(t, t.id === fresh)), ...(all.length > shown.length ? [el('li', `And ${all.length - shown.length} more before them.`, 'more')] : [])); } }
let movedTimer = 0;
function moved(t) { $('moved').textContent = t.id === myTake ? 'Your call moved the score' : `${t.name} just moved the score`; $('moved').classList.add('on'); clearTimeout(movedTimer); movedTimer = window.setTimeout(() => $('moved').classList.remove('on'), 5000); }

/* ---------------------------------------- listening ---------------------------------------- */

let air, retry = 500;
const address = (path) => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`;
function tuneIn() {
  air = new WebSocket(address('/listen'));
  air.onmessage = ({ data }) => { const m = JSON.parse(data); retry = 500; ({ hello, seg, trim, cut, take, forget, line, call: past }[m.type] ?? (() => {}))(m); };
  air.onclose = () => { if (phase !== 'air') { voice.stop(); offAir(); } setTimeout(tuneIn, retry); retry = Math.min(8000, retry * 1.7); };
}
function offAir() { $('whoname').textContent = 'No signal'; $('whotag').textContent = ''; $('line').textContent = 'The connection to the studio dropped. Trying again on its own.'; $('gloss').textContent = ''; }
function hello(m) {
  show = m.show; question = m.question; tally = m.tally; takes = m.takes; $('question').textContent = question.ask; $('whoname').textContent = show.host;
  for (const e of document.querySelectorAll('.delay')) e.textContent = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][Math.round(m.delay / 1000)] ?? String(Math.round(m.delay / 1000));
  if (m.phone) { $('dial').hidden = false; $('number').textContent = m.phone; $('number').href = `tel:${m.phone.replace(/[^\d+]/g, '')}`; }
  score(); lists(); past();
}
/** The newest calls, to play back. */
async function past() { const r = await fetch('/api/calls?limit=3').then((x) => x.json()).catch(() => []); $('past').hidden = !r.length; $('tapes').replaceChildren(...r.map(tape)); }
/** While this page is the one on air it hears the studio directly, so the delayed show is left alone. */
const away = () => phase === 'air';
function seg({ seg: s, late }) { if (away()) return; if (late >= s.ms) { for (const w of wordsOf(s.text).slice(-6)) ribbon.say(s.who, w.text, 1); return; } voice.say({ ...s, late }); }
function trim(m) { if (!away()) voice.trim(m.id, m.text); }
function cut(m) { if (!away()) voice.drop(m.call); }
function take(m) { tally = m.tally; takes = [m.take, ...takes.filter((t) => t.id !== m.take.id)]; score(); lists(m.take.id); moved(m.take); }
function forget(m) { tally = m.tally; takes = takes.filter((t) => !m.ids.includes(t.id)); score(); lists(); past(); }
function line(m) { listeners = m.listeners; $('ears').hidden = m.listeners <= 1; $('ears').textContent = `${m.listeners} people listening`; if (phase === 'listening') $('hint').textContent = m.busy ? `Somebody is on air. Call and you are ${m.waiting ? `number ${m.waiting + 1} in the line` : 'next'}.` : HINT; if (phase === 'air') airHint(); }

function setSound(on) {
  if (on) sound.start(); else sound.stop(); voice.sound = on; $('sound').setAttribute('aria-pressed', String(on)); $('sound').textContent = on ? 'Sound is on' : 'Turn the sound on';
  // Pick up the line that is on from the word it has reached, in the new way.
  const was = voice.line, rest = voice.queue, now = voice.stop(); if (was && was.who !== 'sound' && now) { const done = now.said.length / was.text.length; if (done < 0.9) voice.say({ ...was, late: was.ms * done, n: undefined, real: undefined, cut: undefined }); } for (const l of rest) voice.say(l);
}

/* ---------------------------------------- on air ---------------------------------------- */

const HUM = /^(m+h*m*|hmm+|uh ?huh|haan( ji)?|ji|yeah|ok|okay|achha|accha|acha|right|go on)[.,! ]*$/i;
const EXAMPLE = { name: 'Meera from Pune', homework: 'Yes, I did it', side: 'I think it is…', why: 'Because…', argue: 'Tell them they are wrong', dedicate: 'My mother', over: '' };
/** @type {any} */ let call = null; let ear = null, drawn = 0, blown = 0;
const visitor = () => { try { return (localStorage.callInVisitor ??= crypto.randomUUID()); } catch { return undefined; } };
const send = (m) => call?.ws.readyState === 1 && call.ws.send(JSON.stringify(m));
function go(p) { phase = p; body.dataset.phase = p; ribbon.paint(p === 'air' ? COLORS.air : COLORS.listening); document.querySelector('meta[name=theme-color]')?.setAttribute('content', p === 'air' ? '#c4181e' : '#e3e2da'); ribbon.size(); }
const airHint = () => { if (call?.over) return; $('saylabel').textContent = ear ? 'Talk, or type here' : 'Type what you want to say'; };

const lock = (/** @type {boolean} */ on) => { for (const x of ['ring', 'pick-a', 'pick-b']) $(x).disabled = on; };
function ring(withMic) {
  $('ask').close(); setSound(true); blown = 0; drawn = 0; myTake = null; $('whistles').textContent = 'The call ends at the cooker’s third whistle';
  const c = call = { ws: new WebSocket(address('/studio')), text: '', caps: [], lang: 'en-IN', mic: withMic, ending: null, over: null, sentOn: false };
  lock(true); $('hint').textContent = 'Calling the show.';
  c.ws.onopen = () => send({ type: 'setup', sessionId: 'browser', callSid: 'browser', customParameters: { visitor: visitor() } });
  c.ws.onmessage = ({ data }) => { if (call !== c) return; const m = JSON.parse(data); ({ text: hear, play: () => voice.say({ who: 'sound', sound: 'whistle', text: '', ms: 1500 }), end: () => { c.ending = true; if (!voice.busy) finish(); }, live }[m.type] ?? (() => {}))(m); };
  c.ws.onclose = () => { if (call !== c) return; lock(false); if (phase === 'air' && !c.over) { c.over = { ending: 'dropped', take: null, homework: null }; voice.stop(); finish(); } else if (phase === 'hold') { call = null; go('listening'); } else if (phase === 'air') { c.ending = true; if (!voice.busy) finish(); } else if (phase === 'listening') { call = null; $('hint').textContent = 'The studio did not pick up. Try once more.'; } };
}
function live({ event: e }) {
  if (e.type === 'hold') { if (phase !== 'hold') { go('hold'); scrollTo({ top: 0, behavior: 'instant' }); } $('place').textContent = e.place === 1 ? 'You are next in the line' : `You are number ${e.place} in the line`; }
  if (e.type === 'on-air') { call.id = e.call; voice.stop(); go('air'); lock(false); $('onair').textContent = 'You are on air'; $('whotag').textContent = ''; $('text').value = ''; for (const x of $('say').querySelectorAll('.field *, #mic')) x.disabled = false; scrollTo({ top: 0, behavior: 'instant' }); if (call.mic) listen(true); airHint(); }
  if (e.type === 'caption') call.caps.push(e);
  if (e.type === 'step') {
    $('text').placeholder = e.step === 'side' && question ? `${question[picked ?? 'a']}, because…` : EXAMPLE[e.step] ?? '';
    if (e.step === 'side' && picked && !ear && !$('text').value) { $('text').value = `${question[picked]}, because `; $('text').setSelectionRange(999, 999); } // the side was already picked on the front page
  }
  if (e.type === 'over') { call.over = e; if (e.take) myTake = e.take.id; listen(false); for (const x of $('say').querySelectorAll('.field *, #mic')) x.disabled = true; $('saylabel').textContent = 'Stay for the goodbye'; }
}
/** Words from the studio. The same text messages a phone call gets. */
function hear(m) {
  if (phase === 'hold') { return; } if (phase !== 'air') { if (m.last && !call.over) { $('hint').textContent = m.token; lock(false); call = null; } return; }
  if (!call.text && m.lang) call.lang = m.lang; call.text += m.token; if (!m.last) return;
  const text = call.text.trim(), caps = call.caps.splice(0); call.text = ''; if (!text) return;
  let before = ''; const whole = caps.length && caps.map((c) => c.text).join(' ').replace(/\s+/g, ' ').includes(text.replace(/\s+/g, ' '));
  if (!whole) { voice.say({ who: 'host', text, lang: call.lang, ms: 350 + text.length * 70, before }); return; }
  for (const c of caps) { if (!text.includes(c.text)) { call.caps.push(c); continue; } voice.say({ who: 'host', text: c.text, lang: c.lang, en: c.en, ms: 350 + c.text.length * 70, before }); before += `${c.text} `; }
}
function hostTalking(on) { if (!call || call.sentOn === on) return; call.sentOn = on; send({ type: 'info', name: 'agentSpeaking', value: on ? 'on' : 'off' }); }
function cutIn() { const now = voice.stop(); if (now && now.line.who === 'host' && !call.over) send({ type: 'interrupt', utteranceUntilInterrupt: `${now.line.before ?? ''}${now.said}`.trim(), durationUntilInterruptMs: now.ms }); call.sentOn = false; }
function blow() { $('whistles').textContent = ++blown >= 3 ? 'Third whistle, time is up' : `${blown} of 3 whistles`; }

function drawMine(text) { const w = wordsOf(text); if (w.length < drawn) drawn = w.length; w.slice(drawn).forEach((x, i) => ribbon.say('caller', x.text, 150 + x.text.length * 26, i * 120)); drawn = w.length; $('source').dataset.who = 'caller'; caption({ who: 'caller', mine: true, text, lang: /[\u0900-\u097f]/.test(text) ? 'hi-IN' : 'en-IN' }); progress(text.length); }
function tell(said) { const text = said.replace(/[,.]?\s*because[\s.…]*$/i, '') || said; if (!call || call.over || phase !== 'air') return; cutIn(); drawMine(text); drawn = 0; call.said = true; send({ type: 'prompt', voicePrompt: text, lang: 'en', last: true }); }

const Ear = /** @type {any} */ (window).SpeechRecognition ?? /** @type {any} */ (window).webkitSpeechRecognition;
const bare = (s) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** Without headphones the microphone hears the host too. Drop anything that is mostly the host's own words. */
const isHost = (t) => {
  if (!voice.line) return false; const hers = bare(voice.line.text), w = bare(t); if (!w.length) return false;
  // "This is Meera" shares two small words with "this is the show", so short phrases must match exactly.
  return ` ${hers.join(' ')} `.includes(` ${w.join(' ')} `) || (w.length > 4 && w.filter((x) => hers.includes(x)).length / w.length > 0.7);
};
function listen(on, why = 'Microphone off') {
  if (!on || !Ear) { const e = ear; ear = null; e?.stop(); $('mic').setAttribute('aria-pressed', 'false'); $('mic').textContent = on ? 'No speech recognition here' : why; airHint(); return; }
  ear = new Ear(); ear.continuous = true; ear.interimResults = true; ear.lang = 'en-IN'; let started = false;
  ear.onresult = (e) => {
    const r = e.results[e.results.length - 1], t = r[0].transcript.trim(); if (!t || isHost(t) || phase !== 'air' || call?.over) return;
    if (!r.isFinal) { if (!started) { started = true; send({ type: 'prompt', voicePrompt: t, lang: 'en', last: false }); } if (voice.busy) { if (bare(t).length < 2 || HUM.test(t)) return; cutIn(); } drawMine(t); return; }
    started = false; if (voice.busy && HUM.test(t)) return; tell(t);
  };
  ear.onend = () => { if (ear) setTimeout(() => { try { ear?.start(); } catch { /* already running */ } }, 150); };
  ear.onerror = (e) => { if (/not-allowed|service-not-allowed|audio-capture|network/.test(e.error)) { listen(false, e.error === 'network' ? 'Speech recognition is not reachable' : 'Microphone is blocked'); $('text').focus(); } };
  ear.start(); $('mic').setAttribute('aria-pressed', 'true'); $('mic').textContent = 'Microphone is listening'; airHint();
}
const VERDICT = {
  'signed-off': (o) => `You moved ${question[o.take?.side ?? 'a'].toLowerCase().replace(/^it’s /, '')} up by one`, left: () => 'You left before picking a side', quiet: () => 'It went quiet, so the line was closed', rude: () => 'The host hung up on you',
  forgot: () => 'Forgotten. Nothing about you is kept', safety: () => 'Please call somebody now', time: () => 'Out of time', dropped: () => 'The line dropped', hung: () => 'You hung up',
};
function finish() {
  if (!call || phase !== 'air') return; const o = call.over ?? { ending: 'hung', take: null, homework: null }, c = call; call = null; c.ws.close(); listen(false); go('after');
  $('verdict').textContent = o.ending === 'signed-off' && takes.some((t) => t.id === o.take?.id) ? 'Your call is on the board' : VERDICT[o.ending]?.(o) ?? VERDICT.hung();
  $('homework').textContent = o.homework ? `Your homework: ${o.homework}. Call again when it is done, ${show.host} will ask.` : o.ending === 'forgot' ? 'You can call again as somebody new.' : 'Call again whenever you like.';
  $('mycall').hidden = !c.id || !c.said || ['safety', 'forgot', 'rude'].includes(o.ending); $('mycall').href = `/calls/${c.id}`;
  if (o.ending === 'safety') {
    // The numbers come first, big enough to tap, with nothing above them to scroll past.
    $('line').textContent = ''; $('gloss').textContent = ''; $('whoname').textContent = ''; const to = (n) => { const a = el('a', n); /** @type {any} */ (a).href = `tel:${n}`; return a; };
    $('homework').replaceChildren('In India, Tele MANAS ', to('14416'), '. In the United States ', to('988'), '. In danger right now ', to('112'), ' or ', to('911'), '. What you said was not broadcast and nothing was kept.');
  }
  $('verdict').tabIndex = -1; $('verdict').focus({ preventScroll: true });
}

/* ---------------------------------------- buttons ---------------------------------------- */

$('sound').onclick = () => setSound(!voice.sound);
/** @type {'a'|'b'|null} */ let picked = null;
function ask(/** @type {'a'|'b'|null} */ side) { picked = side; $('picked').hidden = !side; $('picked').textContent = side ? `You picked “${question?.[side] ?? ''}”. ${show.host} will ask you why.` : ''; if (!Ear) { $('bymic').hidden = true; $('micnote').textContent = 'This browser cannot turn speech into text, so you will be typing. In Chrome or Safari you can talk.'; } $('ask').showModal(); }
$('ring').onclick = () => ask(null); $('pick-a').onclick = () => ask('a'); $('pick-b').onclick = () => ask('b');
$('bymic').onclick = () => ring(true); $('bytype').onclick = () => ring(false); $('notnow').onclick = () => $('ask').close();
$('ask').onclick = (e) => { if (e.target === $('ask')) $('ask').close(); };
$('say').onsubmit = (e) => { e.preventDefault(); const v = $('text').value.trim(); if (v) { $('text').value = ''; tell(v); } };
$('mic').onclick = () => listen(!ear);
$('hang').onclick = () => { voice.stop(); if (call && !call.over) call.over = { ending: 'hung', take: null, homework: null }; finish(); };
$('leave').onclick = () => { const c = call; call = null; c?.ws.close(); lock(false); go('listening'); };
$('back').onclick = () => { go('listening'); lock(false); $('pick-a').focus({ preventScroll: true }); };
$('forget').onclick = async () => { let id; try { id = localStorage.callInVisitor; } catch { /* storage is off */ } if (!id) { $('forgot').textContent = 'There is nothing to forget. You have not called from this browser.'; return; } const r = await fetch('/forget', { method: 'POST', body: new URLSearchParams({ visitor: id }) }).catch(() => null); if (r?.ok) { localStorage.removeItem('callInVisitor'); $('forgot').textContent = 'Done. Your name, your opinion and your calls are gone.'; } else $('forgot').textContent = 'That did not go through. Try again.'; };
window.speechSynthesis?.getVoices(); if (window.speechSynthesis) speechSynthesis.cancel();
go('listening'); tuneIn();
