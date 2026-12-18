import { createHmac } from 'node:crypto';
import { WebSocket } from 'ws';

const ALLOWED: Record<string, string[]> = { text: ['type', 'token', 'last', 'lang', 'interruptible', 'preemptible'], play: ['type', 'source', 'loop', 'interruptible', 'preemptible'], end: ['type', 'handoffData'] };
const LANGS = ['en-IN', 'hi-IN'];
export type Said = { text: string; lang?: string };

/** Stands in for Conversation Relay. It refuses any field, type or language the real service documents as an error. */
export class FakeTwilio {
  said: Said[] = [];
  played: string[] = [];
  problems: string[] = [];
  ended: string | null = null;
  closed = false;
  ws!: WebSocket;
  session = `VX${Math.random().toString(36).slice(2)}`;
  private now: Said = { text: '' };
  private waiting: (() => void)[] = [];
  async dial(port: number, o: { token?: string; host?: string; path?: string; from?: string; again?: boolean } = {}) {
    const sig = o.token ? createHmac('sha1', o.token).update(`wss://${o.host}/relay`).digest('base64') : '';
    this.ws = new WebSocket(`ws://127.0.0.1:${port}${o.path ?? '/relay'}`, { headers: sig ? { 'x-twilio-signature': sig } : {} });
    this.ws.on('close', () => { this.closed = true; this.wake(); });
    this.ws.on('message', (d) => this.take(JSON.parse(String(d))));
    await new Promise<void>((ok, no) => { this.ws.once('open', () => ok()); this.ws.once('error', no); });
    this.closed = false;
    this.ws.send(JSON.stringify({ type: 'setup', sessionId: this.session, accountSid: 'AC1', parentCallSid: '', callSid: 'CA1', from: o.from ?? '+910000000001', to: '+18005550101', forwardedFrom: '', callType: 'PSTN', callerName: '', direction: 'inbound', callStatus: 'RINGING', connectionType: o.again ? 'reconnect' : 'initial', ...(o.again ? { reconnectAttempt: 1 } : {}), customParameters: {} }));
    return this;
  }
  private take(m: Record<string, unknown>) {
    const fields = ALLOWED[m.type as string];
    if (!fields) this.problems.push(`64107 unknown type ${String(m.type)}`);
    else for (const k of Object.keys(m)) if (!fields.includes(k)) this.problems.push(`64107 unexpected field ${k}`);
    for (const k of ['interruptible', 'preemptible']) if (k in m && typeof m[k] !== 'boolean') this.problems.push(`64101 ${k}`);
    if (m.type === 'text') {
      if (typeof m.token !== 'string') this.problems.push('token must be text');
      if (m.lang && !LANGS.includes(m.lang as string)) this.problems.push(`64106 ${String(m.lang)} is not set up`);
      this.now.text += m.token as string; this.now.lang ??= m.lang as string;
      if (m.last) { this.said.push(this.now); this.now = { text: '' }; this.wake(); }
    }
    if (m.type === 'play') { if (!/^https:\/\/\S+$/.test(String(m.source))) this.problems.push('play needs a full address'); this.played.push(String(m.source)); }
    if (m.type === 'end') { if (m.handoffData !== undefined && typeof m.handoffData !== 'string') this.problems.push('handoffData must be a string'); this.ended = (m.handoffData as string) ?? ''; this.wake(); }
  }
  private wake() { this.waiting.splice(0).forEach((f) => f()); }
  async until(ok: () => boolean, what = 'that', ms = 3000) { const end = Date.now() + ms; while (!ok()) { const left = end - Date.now(); if (left <= 0) throw new Error(`waited too long for ${what}`); await new Promise<void>((r) => { const t = setTimeout(r, Math.min(left, 25)); this.waiting.push(() => { clearTimeout(t); r(); }); }); } }
  /** Says one thing and returns everything the host said back, once it has gone quiet. */
  async say(voicePrompt: string): Promise<string> {
    const n = this.said.length; this.ws.send(JSON.stringify({ type: 'prompt', voicePrompt, lang: 'en', last: true }));
    await this.until(() => this.said.length > n, `an answer to "${voicePrompt}"`);
    let m = -1; while (m !== this.said.length) { m = this.said.length; await new Promise((r) => setTimeout(r, 15)); }
    return this.said.slice(n).map((s) => s.text).join(' ');
  }
  cutIn(utteranceUntilInterrupt: string, durationUntilInterruptMs = 500) { this.ws.send(JSON.stringify({ type: 'interrupt', utteranceUntilInterrupt, durationUntilInterruptMs })); }
}
