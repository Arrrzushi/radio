/**
 * The broadcast. One list of things to say, in the order they happened, each with the moment it goes out.
 *
 * Calls reach the public a few seconds late. Until that moment a line exists only in this process, so three things are possible
 * that would not be otherwise: a line can be dropped before anybody hears it, a host line that the caller interrupted is cut to
 * the words the caller really heard, and every listener gets everything in the same order.
 */
import type { PastCall, PublicTake, Take } from './memory.ts';
import { Memory } from './memory.ts';
import type { Lang, Line } from './questions.ts';

export type Sound = 'ring' | 'jingle' | 'whistle' | 'sting' | 'music';
export type Segment = {
  id: number; who: 'host' | 'caller' | 'sound'; text: string; lang: Lang; en?: string; ms: number;
  name?: string; place?: string; sound?: Sound;
  /** Set on recaps: whose words these are, so an example is never passed off as a caller. */
  from?: 'example' | 'earlier';
  /** Above 1 when the broadcast has fallen behind the call and is talking a little faster to catch up. */
  pace?: number;
  call?: string;
};
export type ToListener =
  | { type: 'seg'; seg: Segment; late?: number }
  | { type: 'trim'; id: number; text: string; ms: number }
  | { type: 'cut'; call: string }
  | { type: 'take'; take: PublicTake; tally: { a: number; b: number } }
  | { type: 'forget'; ids: string[]; tally: { a: number; b: number } }
  /** A call has finished going out and can be played back. */
  | { type: 'call'; call: PastCall }
  | { type: 'line'; busy: boolean; via: 'phone' | 'browser' | null; waiting: number; listeners: number }
  | { type: 'hello'; [k: string]: unknown };

/** About how long a line takes to say at the pace the site uses. Browser voices differ, so listeners catch up in the gaps. */
export const speakMs = (text: string) => 350 + text.length * 70;
const GAP = 260;
/** Up to a third faster, the later the more. Under a second behind nobody notices, so nothing changes. */
const hurry = (behind: number) => (behind < 1000 ? 1 : Math.min(1.35, 1 + behind / 12_000));
const SOUND_MS: Record<Sound, number> = { ring: 2300, jingle: 5200, whistle: 1500, sting: 1400, music: 7000 };

/** `soonest` is when it was said plus the delay. Nothing may go out before that, however many gaps open up in front of it. */
type Item = { at: number; soonest: number; seg?: Segment; take?: Take; call?: string; idle?: boolean };

export class Air {
  readonly delayMs: number;
  readonly recent: { seg: Segment; at: number }[] = [];
  private coming: Item[] = [];
  private tail = 0;
  private id = 0;
  private timer: NodeJS.Timeout | null = null;
  private tell: (e: ToListener) => void;
  private aired: (t: Take) => void;
  /** Called when nothing is lined up, to put something on between calls. */
  fill: () => void = () => {};

  constructor(o: { delayMs: number; tell: (e: ToListener) => void; aired: (t: Take) => void }) { this.delayMs = o.delayMs; this.tell = o.tell; this.aired = o.aired; }

  /** How far the broadcast is behind what is happening in the studio. */
  get behindMs() { return Math.max(0, this.tail - Date.now()); }

  host(line: Line, call?: string, idle = false): number { return this.put({ who: 'host', ...line, ms: speakMs(line.text) }, call, idle); }
  caller(p: { name: string; place: string; text: string; lang: Lang; from?: Segment['from']; en?: string }, call?: string, idle = false): number { return this.put({ who: 'caller', ...p, ms: speakMs(p.text) }, call, idle); }
  sound(sound: Sound, call?: string, idle = false): number { return this.put({ who: 'sound', sound, text: '', lang: 'en-IN', ms: SOUND_MS[sound] }, call, idle); }
  /** The score moves when the sign-off is heard, not before. */
  take(take: Take, call: string) { const soonest = Date.now() + this.delayMs; this.coming.push({ at: Math.max(this.tail, soonest), soonest, take, call }); this.pump(); }

  private put(s: Omit<Segment, 'id'>, call: string | undefined, idle: boolean): number {
    const seg: Segment = { id: ++this.id, ...s, ...(call ? { call } : {}) };
    const soonest = Date.now() + (call ? this.delayMs : 0), at = Math.max(soonest, this.tail + GAP);
    if (call && seg.who !== 'sound') { const pace = hurry(at - soonest); if (pace > 1) { seg.pace = pace; seg.ms = Math.round(seg.ms / pace); } }
    this.tail = at + seg.ms; this.coming.push({ at, soonest, seg, call, idle }); this.pump(); return seg.id;
  }

  /** The caller talked over the host. Nobody should hear more of that line than the caller did. */
  trim(id: number, text: string) {
    const i = this.coming.findIndex((x) => x.seg?.id === id);
    if (i >= 0) {
      const item = this.coming[i], seg = item.seg!;
      if (!text) this.coming.splice(i, 1); else { seg.text = text; seg.ms = Math.round(speakMs(text) / (seg.pace ?? 1)); delete seg.en; }
      this.settle(); return;
    }
    const out = this.recent.find((r) => r.seg.id === id); if (!out) return;
    out.seg.text = text; out.seg.ms = Math.round(speakMs(text) / (out.seg.pace ?? 1)); delete out.seg.en; this.tell({ type: 'trim', id, text, ms: Math.round(speakMs(text)) }); this.settle();
  }

  /** Drop everything from this call that is still in the delay, and stop it wherever it is being spoken. */
  dump(call: string) {
    this.coming = this.coming.filter((x) => x.call !== call);
    for (let i = this.recent.length - 1; i >= 0; i--) if (this.recent[i].seg.call === call) this.recent.splice(i, 1);
    this.tell({ type: 'cut', call }); this.tail = Date.now(); this.settle();
  }

  /** The phone is ringing: stop the chat between calls where it is. */
  clearIdle() {
    this.coming = this.coming.filter((x) => !x.idle);
    const now = this.recent.at(-1);
    if (now && !now.seg.call && now.seg.who !== 'sound' && now.at + now.seg.ms > Date.now() + 900) {
      const t = now.seg.text, cut = t.indexOf(' ', Math.round((t.length * (Date.now() - now.at + 500)) / now.seg.ms));
      if (cut > 0) this.trim(now.seg.id, `${t.slice(0, cut).replace(/[\s,.;:!?।]+$/, '')}…`);
    }
    this.settle();
  }

  /** Close the gaps after something was cut. */
  private settle() {
    const last = this.recent.at(-1); let tail = last ? last.at + last.seg.ms : 0;
    for (const x of this.coming) { x.at = Math.max(x.soonest, tail + (x.seg ? GAP : 0)); if (x.seg) tail = x.at + x.seg.ms; }
    this.tail = tail; this.pump();
  }

  current(): { seg: Segment; late: number } | null { const r = this.recent.at(-1); return r && Date.now() < r.at + r.seg.ms ? { seg: r.seg, late: Date.now() - r.at } : null; }

  pump() {
    if (this.timer) clearTimeout(this.timer); this.timer = null;
    if (!this.coming.length && !this.filling) { this.filling = true; this.fill(); this.filling = false; }
    const next = this.coming[0]; if (!next || this.filling) return;
    this.timer = setTimeout(() => this.go(), Math.max(0, next.at - Date.now()));
  }
  private go() {
    while (this.coming.length && this.coming[0].at <= Date.now()) {
      const x = this.coming.shift()!;
      if (x.take) this.aired(x.take);
      if (x.seg) { this.recent.push({ seg: x.seg, at: Date.now() }); if (this.recent.length > 12) this.recent.shift(); this.tell({ type: 'seg', seg: x.seg }); }
    }
    this.pump();
  }
  private filling = false;
  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; this.coming = []; this.fill = () => {}; }
}

export const publicTake = (t: Take): PublicTake => Memory.show(t);
