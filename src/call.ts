import { clean, trouble } from './filter.ts';
import { barred, gone, newGuest, NOBODY, opening, reply, rudeWords, safety, silence, timeUp, type Ending, type Guest, type Out, type Reply, type Show } from './host.ts';
import type { Known, Take } from './memory.ts';
import type { Mind, Said } from './mind.ts';
import { H, type Line } from './questions.ts';
import { speakMs, type Sound } from './air.ts';
import type { FromTwilio, ToTwilio } from './twilio.ts';

/** What the page of the person on the phone is told, besides the words. */
export type Live = { type: 'caption'; text: string; lang: string; en?: string } | { type: 'step'; step: Guest['step']; whistles: number; name: string; side: Guest['side']; firstWordMs: number | null } | { type: 'over'; ending: Ending; take: { id: string; side: 'a' | 'b'; point: string; forWhom: string } | null; homework: string | null };

/** The call says things here and the broadcast decides when anybody else hears them. */
export type OnAir = {
  host: (l: Line) => number;
  caller: (p: { name: string; place: string; text: string; lang: 'en-IN' | 'hi-IN' }) => void;
  sound: (s: Sound) => void;
  trim: (id: number, text: string) => void;
  dump: () => void;
};
export type CallOptions = {
  send: (m: ToTwilio) => void;
  live?: (e: Live) => void;
  onAir: OnAir;
  known: Known | null; before: Take | null;
  show: () => Show;
  mind?: Mind | null;
  /** Saves the take. Called once, when the sign-off has been said. */
  keep: (g: Guest) => Take;
  forget: () => void;
  onEnd: (g: Guest) => void;
  whistleUrl?: string | null;
  quietMs?: number; limitMs?: number;
};

/** One message to the phone can hold several caption lines. Each keeps its place, so an interruption can be traced to the word. */
type Part = { text: string; id: number; from: number };
type Chunk = { text: string; parts: Part[]; ends: number; entry: Said };
const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** One person on air, from the first hello to the goodbye. It speaks Conversation Relay and nothing else, so the phone, the browser and the tests all drive this same code. */
export class Call {
  guest: Guest;
  readonly talk: Said[] = [];
  private o: CallOptions;
  private chunks: Chunk[] = [];
  private making: AbortController | null = null;
  private quietTimer: NodeJS.Timeout | null = null;
  private endTimer: NodeJS.Timeout | null = null;
  private limit: NodeJS.Timeout | null = null;
  private speakingTill = 0;
  private hostSpeaking = false;
  private callerSpeaking = false;
  private over = false;
  /** Set while a model is still talking, so stopping it early also closes that reply on the phone line. */
  private streaming: ((heard: string | null) => void) | null = null;
  private kept: Take | null = null;
  firstWordMs: number | null = null;

  constructor(o: CallOptions) { this.o = o; this.guest = newGuest(o.known, o.before); }

  start() {
    this.limit = setTimeout(() => { if (!this.over && !this.guest.ending) void this.perform(timeUp(this.guest, this.o.show()), true); }, this.o.limitMs ?? 5 * 60_000);
    void this.perform(opening(this.guest, this.o.show()), true);
  }

  async receive(m: FromTwilio): Promise<void> {
    if (this.over) return;
    switch (m.type) {
      case 'prompt':
        if (m.last === false) { this.callerSpeaking = true; this.hold(); return; }
        this.callerSpeaking = false;
        if (!m.voicePrompt.trim()) { this.waitForCaller(); return; }
        return this.heard(m.voicePrompt.trim().slice(0, 2000));
      case 'interrupt': this.interrupted(m.utteranceUntilInterrupt ?? ''); return;
      case 'info':
        if (m.name === 'agentSpeaking') { this.hostSpeaking = m.value === 'on'; if (this.hostSpeaking) this.hold(); else { this.speakingTill = Date.now(); this.waitForCaller(); } }
        if (m.name === 'clientSpeaking' && m.value === 'on') this.hold();
        return;
      case 'error': console.warn('[twilio]', m.description); return;
      default: return;
    }
  }

  private async heard(raw: string) {
    const t0 = Date.now(); this.stopMaking(null); this.hold();
    const s = this.o.show(), bad = trouble(raw), c = clean(raw), lang = /[\u0900-\u097f]/.test(raw) ? 'hi-IN' as const : 'en-IN' as const;
    // Both checks happen before this line exists anywhere but here.
    if (bad) { this.o.onAir.dump(); this.talk.length = 0; return this.perform(safety(this.guest, bad), true, t0); }
    if (this.guest.ending) return;
    if (c.hate) { this.o.onAir.dump(); return this.perform(barred(this.guest), true, t0); }
    let r: Reply;
    if (c.rude) {
      const rest = c.text.replace(/\bbeep\b/g, ' ').replace(/\s+([.,!?])/g, '$1').replace(/\s+/g, ' ').trim();
      r = rudeWords(this.guest, s);
      if (!r.guest.ending && rest.split(' ').length > 3) { const next = reply(r.guest, rest, s); r = { ...next, out: [H('अरे! भाषा! Website ने सिर्फ़ beep सुना।', 'Hey! Language! The website only heard a beep.'), ...next.out] }; }
    } else r = reply(this.guest, c.text, s);
    this.talk.push({ who: 'caller', text: c.text });
    const n = r.guest.name;
    if (!r.forget) this.o.onAir.caller({ name: n && n !== NOBODY ? n : 'Caller', place: r.guest.place, text: c.text, lang });
    return this.perform(r, !!r.forget || r.guest.ending === 'rude', t0);
  }

  /** Say a reply. `written` forces the written lines, for anything that must be word for word. */
  private async perform(r: Reply, written = false, t0 = Date.now()) {
    this.stopMaking(null); const run = new AbortController(); this.making = run;
    this.guest = r.guest; this.chunks = this.chunks.filter((c) => c.ends > Date.now()); this.speakingTill = Math.max(this.speakingTill, Date.now());
    if (r.forget) this.o.forget();
    const first = () => { this.firstWordMs = Date.now() - t0; };
    if (this.o.mind && !written) {
      try { if (await this.improvise(r, run.signal, first)) return this.after(r); if (run.signal.aborted) return; }
      catch (e) { if (run.signal.aborted) return; console.warn('[host] using the written lines:', e instanceof Error ? e.message : e); }
    }
    first(); this.say(r.out, r.guest.ending !== null); this.after(r);
  }

  private stopMaking(heard: string | null) { this.making?.abort(); this.making = null; this.streaming?.(heard); this.streaming = null; }

  /** Helpline numbers are for the caller alone, so a safety message is spoken to them and never put on the show. */
  private say(out: Out[], final: boolean) {
    let group: Line[] = [];
    const flush = () => {
      if (!group.length) return;
      const parts: Part[] = []; let text = '';
      for (const l of group) { parts.push({ text: l.text, id: this.guest.ending === 'safety' ? 0 : this.o.onAir.host(l), from: text.length }); text += `${text ? ' ' : ''}${l.text}`; parts.at(-1)!.from = text.length - l.text.length; this.o.live?.({ type: 'caption', text: l.text, lang: l.lang, en: l.en }); }
      this.o.send({ type: 'text', token: text, last: true, lang: group[0].lang, interruptible: !final });
      this.track(text, parts); group = [];
    };
    for (const o of out) {
      if (o === 'whistle') { flush(); this.whistle(); continue; }
      if (group.length && group[0].lang !== o.lang) flush();
      group.push(o);
    }
    flush();
  }
  private whistle() { this.o.onAir.sound('whistle'); if (this.o.whistleUrl) { this.o.send({ type: 'play', source: this.o.whistleUrl, loop: 1, interruptible: false, preemptible: false }); this.speakingTill += 1500; } }
  private track(text: string, parts: Part[]) {
    const entry: Said = { who: 'host', text }; this.talk.push(entry);
    this.speakingTill = Math.max(Date.now(), this.speakingTill) + speakMs(text); this.chunks.push({ text, parts, ends: this.speakingTill, entry });
  }

  /** Let the model say it. True means it did. False means nothing came and the written lines should go out. */
  private async improvise(r: Reply, signal: AbortSignal, first: () => void): Promise<boolean> {
    const lang = r.guest.tongue === 'hi' ? 'hi-IN' as const : 'en-IN' as const; let said = '';
    const finish = (heard: string | null) => {
      this.o.send({ type: 'text', token: '', last: true });
      const { text } = clean((heard === null ? said : `${heard.trim()}…`).replace(/[*_#]/g, '')); if (!text || text === '…') return;
      const id = this.o.onAir.host({ text, lang }); this.track(heard ?? said, [{ text, id, from: 0 }]); this.o.live?.({ type: 'caption', text, lang });
    };
    try {
      for await (const token of this.o.mind!(r.guest, r, this.o.show(), this.talk, signal)) {
        if (signal.aborted) return false;
        if (!said) { first(); this.streaming = finish; if (r.out.includes('whistle')) this.whistle(); }
        said += token; this.o.send({ type: 'text', token, last: false, lang, interruptible: r.guest.ending === null });
      }
    } catch (e) { if (signal.aborted || !said) throw e; }
    if (signal.aborted || !said) return false;
    this.streaming = null; finish(null); return true;
  }

  private after(r: Reply) {
    const g = this.guest;
    if (r.take && !this.kept) this.kept = this.o.keep(g);
    this.o.live?.({ type: 'step', step: g.step, whistles: g.whistles, name: g.name, side: g.side, firstWordMs: this.firstWordMs });
    if (!g.ending) { this.waitForCaller(); return; }
    this.hold();
    if (g.ending === 'safety') { this.talk.length = 0; this.chunks = []; }
    this.o.live?.({ type: 'over', ending: g.ending, take: this.kept ? { id: this.kept.id, side: this.kept.side, point: this.kept.point, forWhom: this.kept.forWhom } : null, homework: this.kept ? g.homework?.do ?? null : null });
    // A little longer than the guess, so a slow voice is not cut off in the middle of goodbye.
    this.endTimer = setTimeout(() => { this.o.send({ type: 'end', handoffData: JSON.stringify({ ending: g.ending }) }); this.close(); }, (this.speakingTill - Date.now()) * 1.12 + 1200);
  }

  /** The caller spoke over the host. Keep only what they heard, here and on the broadcast, and never refer to the rest. */
  private interrupted(heardText: string) {
    if (this.guest.ending) return;
    const live = this.chunks; this.chunks = [];
    this.stopMaking(heardText); this.hold(); this.speakingTill = Date.now(); this.hostSpeaking = false;
    const want = norm(heardText);
    // Match the words first. Timing is only a guess about when a voice got somewhere, the words are what was heard.
    let at = want ? live.findIndex((c) => norm(c.text).startsWith(want)) : 0;
    if (at < 0) at = live.findIndex((c) => norm(c.text).includes(want));
    live.forEach((c, i) => {
      if (at >= 0 && i < at) return;
      const stop = i === at && want ? cutAt(c.text, want) : 0, kept = c.text.slice(0, stop).trim();
      for (const p of c.parts) {
        const n = stop - p.from;
        if (n >= p.text.length) continue;
        this.o.onAir.trim(p.id, n > 0 ? `${p.text.slice(0, n).trim().replace(/[\s,.;:!?।]+$/, '')}…` : '');
      }
      if (kept) c.entry.text = kept; else { const k = this.talk.indexOf(c.entry); if (k >= 0) this.talk.splice(k, 1); }
    });
  }

  private hold() { if (this.quietTimer) clearTimeout(this.quietTimer); this.quietTimer = null; }
  /** Twilio sends nothing at all when a caller is quiet, so the show keeps its own clock. */
  private waitForCaller() {
    this.hold(); if (this.over || this.guest.ending || this.hostSpeaking || this.callerSpeaking) return;
    this.quietTimer = setTimeout(() => { void this.perform(silence(this.guest, this.o.show()), true); }, Math.max(0, this.speakingTill - Date.now()) + (this.o.quietMs ?? 9000));
  }

  /** The line is gone, for whatever reason. */
  close() {
    if (this.over) return; this.over = true; this.stopMaking(''); this.hold();
    for (const t of [this.endTimer, this.limit]) if (t) clearTimeout(t);
    if (!this.guest.ending) {
      for (const l of gone(this.guest)) this.o.onAir.host(l);
      // They chose a side and gave a reason before they dropped. That is a real call, so it counts.
      if (this.guest.side && this.guest.point && this.guest.step !== 'side') this.o.keep(this.guest);
    }
    this.o.onEnd(this.guest);
  }
}

/** Where in the line the heard words end, ignoring punctuation and capitals that the phone service may change. */
function cutAt(text: string, want: string): number {
  const start = Math.max(0, norm(text).indexOf(want)), target = start + want.length; let n = 0, space = true;
  for (let i = 0; i < text.length; i++) {
    const ok = /[\p{L}\p{M}\p{N}]/u.test(text[i]);
    if (ok) { if (space && n > 0) n++; n++; space = false; if (n >= target) return i + 1; } else space = true;
  }
  return text.length;
}
