// @ts-check
/**
 * Says lines one after another and reports every word as it is spoken, so the drawing and the captions follow the voice.
 * With the sound off, or with no voice on this device, the words still arrive at speaking pace.
 */
const ES = () => window.speechSynthesis?.getVoices() ?? [];
const HOST = /tara|lekha|veena|neerja|heera|swara|kalpana|isha|aditi|raveena|google हिन्दी|samantha|serena|kate|karen|moira|zira|google uk english female|aria|jenny|sonia|female/i;
const CALLER = /rishi|aman|prabhat|ravi|hemant|madhur|daniel|google uk english male|alex|george|david|ryan|guy|arthur|oliver|fred|male/i;
const isMale = (v) => CALLER.test(v.name) && !/female/i.test(v.name);

/** @param {string} lang @param {'host'|'caller'} who */
export function pick(lang, who, all = ES()) {
  const is = (l) => all.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(l));
  const pools = lang === 'hi-IN' ? [is('hi')] : [is('en-in'), is('en-gb'), is('en-us'), is('en')];
  if (who === 'host') return pools.map((p) => p.find((v) => HOST.test(v.name) && !isMale(v))).find(Boolean) ?? pools.flat()[0] ?? null;
  const host = pick(lang, 'host', all); return pools.map((p) => p.find((v) => isMale(v) && v !== host)).find(Boolean) ?? pools.flat().find((v) => v !== host) ?? host;
}
/** Each caller keeps one pitch, so two callers in a row do not sound like the same person. */
const pitchOf = (name) => 0.82 + ([...(name ?? 'x')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 97, 7) / 97) * 0.4;
/** Time between words when there is no real voice to follow. */
export const wordsOf = (text) => [...text.matchAll(/\S+/g)].map((m) => ({ text: m[0], at: m.index, end: m.index + m[0].length }));

export class Voice {
  /** @param {{ word: (line: any, w: {text: string, at: number, end: number}, ms: number) => void, start: (line: any) => void, end: (line: any) => void, idle?: () => void }} on */
  constructor(on) { this.on = on; this.queue = []; this.line = null; this.sound = false; this.timers = new Set(); }
  get busy() { return !!this.line || this.queue.length > 0; }
  /** @param {any} line { who, text, lang, en, name, ms, late } */
  say(line) { this.queue.push(line); if (!this.line) this.next(); }
  after(ms, f) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); return t; }
  clear() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }

  next() {
    const line = this.queue.shift(); if (!line) { this.on.idle?.(); return; }
    this.line = line; line.words = wordsOf(line.text); line.n = 0; line.t0 = performance.now(); this.on.start(line);
    if (line.who === 'sound') { this.after(Math.max(0, line.ms - (line.late ?? 0)), () => this.done(line)); return; }
    let voice = this.sound ? pick(line.lang, line.who) : null, text = line.text, gloss = false;
    // No Hindi voice on this device: say the English instead of reading nothing.
    if (this.sound && !voice && line.en) { voice = pick('en-IN', line.who); text = line.en; gloss = true; }
    const skip = line.late ? Math.min(1, line.late / line.ms) : 0;
    if (skip) { const from = line.words.findIndex((w) => w.at >= line.text.length * skip); line.n = from < 0 ? line.words.length : from; for (const w of line.words.slice(Math.max(0, line.n - 5), line.n)) this.on.word(line, w, 1); if (!gloss) text = line.n < line.words.length ? line.text.slice(line.words[line.n].at) : ''; }
    line.base = skip && !gloss ? line.text.length - text.length : 0;
    if (!voice || !text.trim()) { this.pace(line, line.ms * (1 - skip)); return; }
    const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang;
    u.rate = (line.who === 'host' ? 1.1 : 1.04) * (line.pace ?? (this.queue.length > 2 ? 1.18 : 1)); u.pitch = line.who === 'host' ? 1.12 : voice === pick(line.lang, 'host') ? 0.66 : pitchOf(line.name);
    line.utter = u; let spoke = false;
    u.onstart = () => { if (this.line !== line) return; spoke = true; line.t0 = performance.now(); if (gloss) this.pace(line, line.ms, false); else this.after(700, () => { if (!line.real && this.line === line) this.pace(line, line.ms * (1 - skip), false); }); };
    u.onboundary = (e) => { if (this.line !== line || gloss || (e.name && e.name !== 'word')) return; if (!line.real) { line.real = true; this.clear(); this.after(line.ms * 3 + 6000, () => this.done(line)); } const at = line.base + e.charIndex; while (line.n < line.words.length && line.words[line.n].at <= at) this.word(line); };
    u.onend = () => this.done(line); u.onerror = () => { if (this.line === line && !spoke) this.pace(line, line.ms); else this.done(line); };
    speechSynthesis.speak(u);
    this.after(2500, () => { if (!spoke && this.line === line) { speechSynthesis.cancel(); line.utter = null; this.pace(line, line.ms); } });
    this.after(line.ms * 3 + 6000, () => this.done(line));
  }
  word(line) { const w = line.words[line.n++]; if (w) this.on.word(line, w, 90 + w.text.length * 48); }
  /** Walk through the words on a clock. `finish` is false while a real voice decides when the line ends. */
  pace(line, ms, finish = true) {
    const left = line.words.slice(line.n), total = left.reduce((n, w) => n + w.text.length + 1, 0) || 1; let sum = 0;
    for (const w of left) { this.after((ms * 0.96 * sum) / total, () => { if (this.line === line && !line.real) this.word(line); }); sum += w.text.length + 1 + (/[.,!?।]$/.test(w.text) ? 2 : 0); }
    if (finish) this.after(ms, () => this.done(line));
  }
  done(line) { if (this.line !== line) return; this.clear(); while (line.n < line.words.length && !line.cut) this.word(line); this.line = null; this.on.end(line); this.next(); }

  /** Stop now. Returns what had been said of the current line. */
  stop() {
    const line = this.line; this.queue = []; this.line = null; this.clear(); window.speechSynthesis?.cancel();
    if (!line || line.who === 'sound') return null; const last = line.words[line.n - 1]; return { line, said: last ? line.text.slice(0, last.end) : '', ms: Math.round(performance.now() - line.t0) };
  }
  /** A line was shortened because the caller cut in. Stop at the last word they heard. */
  trim(id, text) {
    const q = this.queue.find((l) => l.id === id); if (q) { q.text = text; q.ms = (350 + text.length * 70) / (q.pace ?? 1); delete q.en; return; }
    const line = this.line; if (!line || line.id !== id) return; const keep = wordsOf(text).length; line.cut = true; line.words = line.words.slice(0, keep);
    const check = () => { if (this.line !== line) return; if (line.n >= keep) { window.speechSynthesis?.cancel(); this.done(line); } else this.after(60, check); }; check();
  }
  /** Forget every line from one call, including the one being said. */
  drop(call) { this.queue = this.queue.filter((l) => l.call !== call); if (this.line?.call === call) { const q = this.queue; this.stop(); this.queue = q; this.next(); } }
}
