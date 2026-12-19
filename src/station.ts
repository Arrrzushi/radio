import { randomUUID } from 'node:crypto';
import { SHOW } from '../show.config.ts';
import { Air, publicTake, speakMs, type Segment, type ToListener } from './air.ts';
import { Call, type Live } from './call.ts';
import { HOLD, NOBODY, remark, type Guest, type Show } from './host.ts';
import type { Known, Memory, Take } from './memory.ts';
import type { Mind } from './mind.ts';
import { E, H, INVITES, KITCHEN, questionOfTheDay, type Line, type Question, type Side } from './questions.ts';
import type { FromTwilio, ToTwilio } from './twilio.ts';

export type ToCaller = Live | { type: 'hold'; place: number } | { type: 'on-air'; call: string };
/** Somebody who has rung. The server owns the wire, the station decides when it is their turn. */
export type Ringing = { via: 'phone' | 'browser'; who?: string; send: (m: ToTwilio) => void; live?: (e: ToCaller) => void; whistleUrl?: string | null };
export type StationOptions = { memory: Memory; mind?: Mind | null; delayMs?: number; phone?: string | null; maxWaiting?: number; maxHoldMs?: number; quietMs?: number; limitMs?: number; question?: Question };

class Seat {
  readonly id = randomUUID().slice(0, 13);
  readonly key: string | null;
  readonly since = Date.now();
  call: Call | null = null; gone = false; place = 0;
  readonly r: Ringing;
  constructor(r: Ringing, key: string | null) { this.r = r; this.key = key; }
}

export class Station {
  readonly air: Air;
  private o: StationOptions;
  private listeners = new Set<(e: ToListener) => void>();
  private waiting: Seat[] = [];
  private live: Seat | null = null;
  private calls = 0;
  private beat = 0;
  private lastQuestion: string;
  private checker: NodeJS.Timeout;

  constructor(o: StationOptions) {
    this.o = o; this.lastQuestion = this.question.id; this.beat = 0;
    this.air = new Air({ delayMs: o.delayMs ?? SHOW.delaySeconds * 1000, tell: (e) => this.tell(e), aired: (t) => this.aired(t) });
    this.air.fill = () => this.fill();
    this.checker = setInterval(() => this.check(), 1000); this.checker.unref();
  }

  get question(): Question { return this.o.question ?? questionOfTheDay(SHOW.questions, SHOW.timeZone); }
  get busy() { return !!this.live; }
  get listening() { return this.listeners.size; }

  /* ---------------------------------------- listeners ---------------------------------------- */

  join(tell: (e: ToListener) => void): () => void {
    this.listeners.add(tell);
    tell(this.hello()); for (const r of this.air.recent.slice(-3, -1)) if (r.seg.who !== 'sound') tell({ type: 'seg', seg: r.seg, late: r.seg.ms });
    const now = this.air.current(); if (now) tell({ type: 'seg', seg: now.seg, late: now.late });
    this.line(); this.air.pump();
    return () => { this.listeners.delete(tell); this.line(); };
  }
  private hello(): ToListener {
    const q = this.question, m = this.o.memory;
    return { type: 'hello', show: { name: SHOW.name, host: SHOW.host, zone: SHOW.timeZone, keepDays: SHOW.keepDays }, question: { id: q.id, ask: q.ask, a: q.sides.a.sign, b: q.sides.b.sign }, phone: this.o.phone ?? null, delay: this.air.delayMs, tally: m.tally(q.id), takes: m.takes(q.id).slice(0, 60).map(publicTake) };
  }
  /** The archive is written from what listeners are sent, so it can never hold a line that did not go out. */
  private record(e: ToListener) {
    const m = this.o.memory;
    if (e.type === 'trim') m.trimmed(e.id, e.text, e.ms); else if (e.type === 'cut') m.dropCall(e.call);
    else if (e.type === 'seg' && e.seg.call) { if (e.seg.sound !== 'sting') return m.heard(e.seg); const call = m.callOver(e.seg.call); if (call) this.tell({ type: 'call', call }); }
  }
  private tell(e: ToListener) {
    this.record(e);
    for (const f of this.listeners) f(e);
    // People on hold by phone hear the show instead of hold music. A browser on hold is already listening.
    if (e.type === 'seg' && e.seg.text) for (const s of this.waiting) if (s.r.via === 'phone') s.r.send({ type: 'text', token: e.seg.who === 'caller' ? `${e.seg.name} says: ${e.seg.text}` : e.seg.text, last: true, lang: e.seg.lang, interruptible: false, preemptible: true });
  }
  private line() { this.tell({ type: 'line', busy: this.busy, via: this.live?.r.via ?? null, waiting: this.waiting.length, listeners: this.listeners.size }); }
  private aired(t: Take) { const done = this.o.memory.air(t.id); if (done) this.tell({ type: 'take', take: publicTake(done), tally: this.o.memory.tally(t.q) }); }

  /* ---------------------------------------- the phone ---------------------------------------- */

  ring(r: Ringing): { receive: (m: FromTwilio) => void; hangUp: () => void } {
    const s = new Seat(r, this.o.memory.key(r.who));
    if (this.waiting.length >= (this.o.maxWaiting ?? 8)) { s.gone = true; this.turnAway(s, HOLD.full); }
    else if (this.canStart() && !this.waiting.length) this.begin(s);
    else { this.waiting.push(s); this.places(); s.r.send({ type: 'text', token: HOLD.first(s.place, this.question).text, last: true, lang: 'en-IN', interruptible: false, preemptible: false }); }
    return {
      receive: (m) => {
        if (s.call) { s.call.receive(m).catch((e) => console.error('[call]', e)); return; }
        if (!s.gone && m.type === 'prompt' && m.last !== false) {
          if (/forget me|delete me/i.test(m.voicePrompt)) this.forget(s.key);
          s.r.send({ type: 'text', token: HOLD.patient.text, last: true, lang: 'en-IN', interruptible: false, preemptible: true });
        }
      },
      hangUp: () => {
        if (s.gone) return; s.gone = true;
        if (s.call) { s.call.close(); return; }
        this.waiting = this.waiting.filter((x) => x !== s); this.places(); this.line();
      },
    };
  }
  /** The next person waits until the public broadcast has nearly caught up with the last call. */
  private canStart() { return !this.live && this.air.behindMs <= (this.busyTail ? this.air.delayMs : Infinity); }
  private busyTail = false;

  private begin(s: Seat) {
    this.live = s; const turn = this.calls++; this.busyTail = true; s.place = 0;
    const q = this.question, m = this.o.memory, known: Known | null = m.known(s.key), before = m.takeOf(s.key, q.id);
    // Short enough to fit inside the delay, so the broadcast does not start the call already behind.
    this.air.clearIdle(); this.air.sound('ring', undefined);
    this.air.host(turn % 2 ? E('Somebody is ringing!') : H('Phone बज रहा है!', 'The phone is ringing!'));
    const show = (): Show => ({ question: q, takes: m.takes(q.id), tally: m.tally(q.id, true), listeners: this.listeners.size, via: s.r.via, turn });
    m.callStarts(s.id, s.key, q.id, s.r.via, before); s.r.live?.({ type: 'on-air', call: s.id });
    const call = new Call({
      send: s.r.send, live: s.r.live, show, known, before, mind: this.o.mind, whistleUrl: s.r.whistleUrl, quietMs: this.o.quietMs, limitMs: this.o.limitMs,
      onAir: { host: (l) => this.air.host(l, s.id), caller: (p) => { this.air.caller(p, s.id); }, sound: (x) => { this.air.sound(x, s.id); }, trim: (id, t) => this.air.trim(id, t), dump: () => this.dump(s) },
      keep: (g) => this.keep(s, q, g, before),
      forget: () => { this.air.dump(s.id); this.forget(s.key); },
      onEnd: (g) => this.finish(s, g),
    });
    s.call = call; this.line(); call.start();
    if (before?.answer) m.heardAnswer(before.id);
  }

  private keep(s: Seat, q: Question, g: Guest, before: Take | null): Take {
    const m = this.o.memory, name = g.name || NOBODY;
    const take = m.save(s.key, { q: q.id, name, place: g.place, side: g.side!, point: g.point, forWhom: g.forWhom, via: s.r.via }, { homework: g.homework, tongue: g.tongue, didHomework: g.didHomework });
    // Whoever they argued with will hear it the next time they ring. The last call is where the show gets its gossip.
    if (g.rival && g.rival.via !== 'example' && g.rebuttal) m.answer(g.rival.id, { name, place: g.place, point: g.rebuttal }, s.key);
    m.callTook(s.id, take, g.rival && g.rival.via !== 'example' ? g.rival.id : null);
    if (before && before.id !== take.id) this.tell({ type: 'forget', ids: [before.id], tally: m.tally(q.id) });
    this.air.take(take, s.id); return take;
  }

  /** Something said must not go out. The listeners get music and one honest sentence, and no details. */
  private dump(s: Seat) { this.air.dump(s.id); this.air.sound('music'); this.air.host(E('We have gone to some music for a moment. The line will be open again soon.')); }

  private finish(s: Seat, g: Guest) {
    if (this.live !== s) return; this.live = null; s.gone = true;
    if (g.ending !== 'safety') this.air.sound('sting', s.id); else this.o.memory.dropCall(s.id);
    this.beat = 2; this.line(); this.check(); this.air.pump();
  }

  private turnAway(s: Seat, l: Line) { s.r.send({ type: 'text', token: l.text, last: true, lang: l.lang, interruptible: false }); setTimeout(() => s.r.send({ type: 'end', handoffData: JSON.stringify({ ending: 'full' }) }), speakMs(l.text) + 800); }
  private places() {
    this.waiting.forEach((s, i) => {
      if (s.place === i + 1) return; const moved = s.place > 0; s.place = i + 1; s.r.live?.({ type: 'hold', place: s.place });
      if (moved) s.r.send({ type: 'text', token: HOLD.moved(s.place).text, last: true, lang: 'en-IN', interruptible: false, preemptible: false });
    });
    this.line();
  }

  private check() {
    if (!this.live) {
      if (this.air.behindMs <= this.air.delayMs) this.busyTail = false;
      if (this.waiting.length && this.canStart()) { const next = this.waiting.shift()!; this.begin(next); this.places(); }
      else if (this.question.id !== this.lastQuestion) { this.lastQuestion = this.question.id; this.tell(this.hello()); }
    }
    for (const s of [...this.waiting]) if (Date.now() - s.since > (this.o.maxHoldMs ?? 8 * 60_000)) { this.waiting = this.waiting.filter((x) => x !== s); s.gone = true; this.turnAway(s, HOLD.tooLong); this.places(); }
  }

  forget(key: string | null): number {
    for (const id of this.o.memory.stillOn(key)) this.air.dump(id); // what they said is still on its way out
    const ids = this.o.memory.forget(key); this.tell({ type: 'forget', ids, tally: this.o.memory.tally(this.question.id) }); return ids.length;
  }

  /* ---------------------------------------- between calls ---------------------------------------- */

  /** A running order that never ends: who she is, an earlier caller, her opinion of them, the score, the kitchen, and the phone line. */
  private fill() {
    this.busyTail = false; // Nothing from the last call is left to air.
    if (this.live || !this.listeners.size || this.waiting.length) return;
    const n = this.beat++, q = this.question, m = this.o.memory, takes = m.takes(q.id), tally = m.tally(q.id), host = (l: Line) => this.air.host(l, undefined, true), round = Math.floor(n / 6);
    switch (n % 6) {
      case 0: if (n) this.air.sound('jingle', undefined, true);
        host(E(n ? `You are listening to ${SHOW.name}. I am ${SHOW.host}, an AI in a kitchen, and I need your opinion.` : `This is ${SHOW.name}! I am ${SHOW.host}, I am an AI, and I am in the kitchen because that is where the router is.`));
        host(q.say[0]); return;
      case 1: case 3: return this.recap(q, takes, tally, n % 6 === 1 ? round * 2 : round * 2 + 1);
      case 2: host(this.score(q, tally)); host(INVITES[round % INVITES.length]); return;
      case 4: host(round % 2 ? KITCHEN[(round * 3) % KITCHEN.length] : q.idle[(round / 2) % q.idle.length]); return;
      default: host(KITCHEN[(round * 3 + 1) % KITCHEN.length]); this.air.sound('sting', undefined, true); host(INVITES[(round + 1) % INVITES.length]);
    }
  }
  private recap(q: Question, takes: Take[], tally: Record<Side, number>, i: number): void {
    if (!takes.length) return;
    const t = takes[i % takes.length], ex = t.via === 'example', show: Show = { question: q, takes, tally, listeners: this.listeners.size, via: 'browser', turn: i }, where = t.place ? ` from ${t.place}` : '';
    if (!t.point) return this.recap(q, takes.filter((x) => x.point), tally, i);
    this.air.host(E(ex ? `One of our example callers, ${t.name}${where}, says this.` : t.forWhom ? `Earlier, ${t.name}${where} rang, and wanted ${t.forWhom} to hear this.` : `Earlier, ${t.name}${where} rang me. This is what they said.`), undefined, true);
    this.air.caller({ name: t.name, place: t.place, text: `${t.point.charAt(0).toUpperCase()}${t.point.slice(1)}.`, lang: /[\u0900-\u097f]/.test(t.point) ? 'hi-IN' : 'en-IN', from: ex ? 'example' : 'earlier' }, undefined, true);
    this.air.host(ex ? q.examples.find((e) => e.name === t.name)!.quip : remark(show, t.point), undefined, true);
  }
  private score(q: Question, n: Record<Side, number>): Line {
    const { a, b } = q.sides;
    if (n.a === n.b) return E(`The score is ${n.a} all. One phone call decides it. I am only saying.`);
    const [up, down, x, y] = n.a > n.b ? [a, b, n.a, n.b] : [b, a, n.b, n.a];
    return E(`The score. ${up.said.charAt(0).toUpperCase()}${up.said.slice(1)} is ahead, ${x} to ${y}. If you are for ${down.said}, your people need you.`);
  }

  stop() { clearInterval(this.checker); this.air.stop(); this.live?.call?.close(); this.live = null; this.waiting = []; }
}
export type { Segment };
