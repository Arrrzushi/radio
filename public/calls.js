// @ts-check
import { Ribbon } from './ribbon.js';
import { Sound } from './sound.js';
import { length, sentence, tape, when, whom } from './tape.js';
import { Voice } from './voice.js';

const $ = (id) => /** @type {any} */ (document.getElementById(id)), id = /^\/calls\/([\w-]+)$/.exec(location.pathname)?.[1], host = document.body.dataset.host ?? '';
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const get = (path) => fetch(path).then((r) => (r.status === 404 ? null : r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
const PULSES = [0.2, 0.45, 0.75, 0.9, 1, 0.95, 1, 0.9, 1, 0.95, 0.8, 0.5, 0.25];

/* ---------------------------------------- every call ---------------------------------------- */

let oldest = 0;
async function list() {
  $('list').hidden = false; $('all').setAttribute('aria-current', 'page');
  try {
    const r = await get(`/api/calls?limit=20${oldest ? `&before=${oldest}` : ''}`); if (!oldest) $('tapes').replaceChildren();
    $('tapes').append(...r.map(tape)); $('more').hidden = r.length < 20; if (r.length) oldest = r.at(-1).at;
    if (!oldest) $('about').replaceChildren('Nobody has called in the last month. ', Object.assign(el('a', 'Be the first to call'), { href: '/' }), '.');
  } catch { $('about').textContent = 'The calls did not load. Reload the page to try again.'; }
}

/* ---------------------------------------- one call ---------------------------------------- */

const sound = new Sound(); /** @type {any[]} */ let lines = []; /** @type {any} */ let ribbon = null, playing = false;
const voice = new Voice({
  start(l) { for (const x of $('script').querySelectorAll('.on')) x.classList.remove('on'); const li = $('script').children[l.row]; li?.classList.add('on'); li?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); if (l.who === 'sound') { sound.play(l.sound); ribbon.noise(PULSES, l.ms); } },
  word(l, w, ms) { ribbon.say(l.who, w.text, ms); },
  end() {}, idle() { if (playing) stop('Play it again'); },
});
function stop(label = 'Play the call') { playing = false; voice.stop(); sound.stop(); voice.sound = false; $('play').textContent = label; for (const x of $('script').querySelectorAll('.on')) x.classList.remove('on'); }
function play(from = 0) { stop(); playing = true; sound.start(); voice.sound = true; $('play').textContent = 'Stop'; lines.slice(from).forEach((l, i) => voice.say({ ...l, row: from + i })); }

function draw({ call: c, lines: all }) {
  lines = all; $('call').hidden = false; $('asked').textContent = c.ask; $('point').textContent = c.point ? `“${sentence(c.point)}”` : c.sign ? `${c.sign}.` : `${c.name} called the show.`;
  $('by').replaceChildren(el('b', c.place ? `${c.name} from ${c.place}` : c.name), `${c.forWhom ? `, for ${whom(c.forWhom)}` : ''}. ${c.sign ? `${c.sign}. ` : ''}Called ${when(c.at)}, ${length(c.seconds)}.${c.done ? '' : ' It is still going out.'}`);
  if (c.side) $('call').className = `side-${c.side}`;
  $('script').replaceChildren(...all.map((l, i) => {
    const li = el('li', '', l.who); if (l.who === 'sound') { li.append(el('p', l.sound === 'whistle' ? 'The cooker whistles' : 'Music', 'words')); return li; }
    const b = el('button', '', 'words'); b.append(el('b', l.who === 'host' ? host : l.name ?? 'Caller'), ' ', Object.assign(el('span', l.text), { lang: l.lang === 'hi-IN' ? 'hi' : 'en' })); if (l.en) b.append(' ', el('small', l.en)); /** @type {any} */ (b).type = 'button'; b.title = 'Play from here'; b.onclick = () => play(i); li.append(b); return li;
  }));
  ribbon ??= new Ribbon($('voice'), () => 1);
}
async function one() {
  try { const d = await get(`/api/calls/${id}`); if (!d) { if (lines.length) location.reload(); else if (tries++ < 8 && history.length > 1 && document.referrer.startsWith(`${location.origin}/`) && !document.referrer.includes('/calls')) { $('call').hidden = false; $('point').textContent = 'Your call has not gone out yet. A few seconds more.'; $('play').disabled = true; setTimeout(one, 2000); } else { $('call').hidden = true; $('gone').hidden = false; } return; } $('play').disabled = false; if (!playing && d.lines.length !== lines.length || d.call.done) draw(d); if (!d.call.done) setTimeout(one, 2500); }
  catch { $('call').hidden = false; $('point').textContent = 'The call did not load. Reload the page to try again.'; }
}
let tries = 0;
$('play').onclick = () => (playing ? stop() : play());
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('said').textContent = 'Link copied.'; } catch { $('said').textContent = location.href; } };
$('more').onclick = () => list(); addEventListener('pagehide', () => voice.stop()); window.speechSynthesis?.getVoices();
if (id) void one(); else void list();
