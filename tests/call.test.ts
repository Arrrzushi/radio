import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { SHOW } from '../show.config.ts';
import { Call, type CallOptions } from '../src/call.ts';
import { Memory } from '../src/memory.ts';
import { claudeMind, note } from '../src/mind.ts';
import { QUESTIONS } from '../src/questions.ts';
import { makeServer } from '../src/server.ts';
import { whistleWav } from '../src/sound.ts';
import { Station } from '../src/station.ts';
import { signed, twiml } from '../src/twilio.ts';
import { FakeTwilio } from './fake-twilio.ts';

const token = 'test-token', host = 'example.test', dir = mkdtempSync(join(tmpdir(), 'call-in-'));
const memory = new Memory({ dir, questions: QUESTIONS }), station = new Station({ memory, question: QUESTIONS[0], delayMs: 40 });
const server = makeServer({ token, publicUrl: `https://${host}`, memory, station, reconnectMs: 400 });
let port = 0;
before(async () => { server.listen(0, '127.0.0.1'); await once(server, 'listening'); port = (server.address() as AddressInfo).port; });
after(() => { station.stop(); server.closeAllConnections(); server.close(); });
/** A studio of its own, so a test does not wait for the public show to catch up with the call before it. */
async function studio(m: Memory) {
  const st = new Station({ memory: m, question: QUESTIONS[0] }), srv = makeServer({ token, publicUrl: `https://${host}`, memory: m, station: st, reconnectMs: 2000 });
  srv.listen(0, '127.0.0.1'); await once(srv, 'listening');
  return { st, port: (srv.address() as AddressInfo).port, free: async () => { while (st.busy) await new Promise((r) => setTimeout(r, 5)); }, close: () => { st.stop(); srv.closeAllConnections(); srv.close(); } };
}

test('a whole phone call, in messages the real service would accept', async () => {
  const s = await studio(memory), t = await new FakeTwilio().dial(s.port, { token, host, from: '+919999900001' }); await t.until(() => t.said.length >= 1);
  assert.match(t.said[0].text, /you are on air[\s\S]*an AI[\s\S]*never your number[\s\S]*Who is this/);
  assert.match(await t.say('Hello, this is Meera, calling from Pune'), /Pune/);
  assert.match(await t.say("I think it's rude, because it feels like a burglary"), /burglary|What do you say to/);
  assert.match(await t.say('Revathi has never met my boss'), /Second whistle/);
  assert.match(await t.say('my mother'), /goes out to your mother/);
  assert.deepEqual(t.problems, []); assert.equal(t.played.length, 3); assert.equal(t.played[0], `https://${host}/sound/whistle.wav`);
  t.ws.close(1000); await s.free(); s.close();
});
test('the second time they ring, the host knows them', async () => {
  const s = await studio(memory), t = await new FakeTwilio().dial(s.port, { token, host, from: '+919999900001' }); await t.until(() => t.said.length >= 1);
  assert.match(t.said.map((x) => x.text).join(' '), /Meera from Pune! I know this voice[\s\S]*burglary[\s\S]*homework/); t.ws.close(1000); await s.free(); s.close();
});
test('a dropped socket picks up the same call where it was', async () => {
  const s = await studio(new Memory({ dir: null, questions: QUESTIONS })), t = await new FakeTwilio().dial(s.port, { token, host }); await t.until(() => t.said.length >= 1); await t.say('Meera from Pune');
  t.ws.terminate(); await t.until(() => t.closed); assert.equal(s.st.busy, true); t.said = [];
  await t.dial(s.port, { token, host, again: true }); const answer = await t.say('rude because it feels like a burglary');
  assert.match(answer, /What do you say to/); assert.ok(!/Who is this/.test(answer)); t.ws.close(1000); await s.free(); s.close();
});
test('the number is never written down, only a keyed hash', () => {
  const files = readdirSync(dir), saved = readFileSync(join(dir, 'show.db'), 'latin1');
  assert.ok(files.includes('station.key')); assert.equal(statSync(join(dir, 'station.key')).mode & 0o077, 0); assert.equal(statSync(join(dir, 'show.db')).mode & 0o077, 0);
  assert.ok(!/99999|CA1|VX/.test(saved)); assert.match(saved, /Meera/);
  assert.notEqual(new Memory({ dir: null, secret: 'a', questions: [] }).key('+919999900001'), new Memory({ dir: null, secret: 'b', questions: [] }).key('+919999900001'));
  assert.equal(memory.key('anonymous'), null);
});
test('a saved show survives a restart', () => { const m = new Memory({ dir, questions: QUESTIONS }); assert.equal(m.known(m.key('+919999900001'))?.name, 'Meera'); });
test('callers are dropped after the number of days in the config', (t) => {
  const m = new Memory({ dir: null, questions: QUESTIONS, keepDays: 30 }), k = m.key('x'); m.save(k, { q: 'ring', name: 'Lee', place: '', side: 'a', point: '', forWhom: '', via: 'phone' }, { homework: null, tongue: 'en', didHomework: false });
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 31 * 86_400_000 }); assert.equal(m.known(k), null);
});

test('calls without a Twilio signature are refused, and so are other websites', async () => {
  await assert.rejects(new FakeTwilio().dial(port)); await assert.rejects(new FakeTwilio().dial(port, { token: 'wrong', host }));
  for (const path of ['/studio', '/listen']) { const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers: { origin: 'https://elsewhere.test' } }); await assert.rejects(new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); })); }
});
test('the voice webhook checks its signature and answers with the right TwiML', async () => {
  const fields = { CallSid: 'CA1', From: '+910000000001' }, sig = createHmac('sha1', token).update(`https://${host}/voice` + Object.entries(fields).sort().map(([k, v]) => k + v).join('')).digest('base64');
  const ask = (s: string) => fetch(`http://127.0.0.1:${port}/voice`, { method: 'POST', body: new URLSearchParams(fields), headers: { 'x-twilio-signature': s } });
  assert.equal((await ask('no')).status, 403); const ok = await ask(sig); assert.equal(ok.status, 200); const xml = await ok.text();
  assert.match(xml, /url="wss:\/\/example\.test\/relay"/); assert.match(xml, /applicationReconnect="true"/); assert.match(xml, /<Language code="hi-IN"/);
});
test('matches the worked example in the Twilio security docs', () => {
  const f = { CallSid: 'CA1234567890ABCDE', Caller: '+14158675310', Digits: '1234', From: '+14158675310', To: '+18005551212' }, url = 'https://mycompany.com/myapp.php?foo=1&bar=2';
  const want = createHmac('sha1', '12345').update(`${url}CallSidCA1234567890ABCDECaller+14158675310Digits1234From+14158675310To+18005551212`).digest('base64');
  assert.ok(signed('12345', url, want, f)); assert.ok(!signed('12345', url, want, { ...f, Digits: '1' }));
});
test('settings cannot break out of the XML', () => assert.ok(!twiml({ host, voice: '"><Say>', hints: '"/><Hangup/>' }).match(/<Say>|<Hangup/)));
test('cannot read files outside the public folder', async () => { for (const p of ['/..%2fpackage.json', '/%2e%2e/package.json', '/../.env', '/..%2f..%2fdata/show.db', '/..%2fdata%2fshow.db', '/%zz']) assert.equal((await fetch(`http://127.0.0.1:${port}${p}`)).status, 404, p); });
test('the whistle is a real sound file', async () => { const r = await fetch(`http://127.0.0.1:${port}/sound/whistle.wav`); assert.equal(r.headers.get('content-type'), 'audio/wav'); const b = Buffer.from(await r.arrayBuffer()); assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.length, whistleWav().length); let top = 0; for (let i = 44; i < b.length; i += 2) top = Math.max(top, Math.abs(b.readInt16LE(i))); assert.ok(top > 8000); });

/* One call with nothing around it, to look closely at interruptions and the model. */
const solos: Call[] = []; after(() => solos.forEach((c) => c.close()));
function solo(over: Partial<CallOptions> = {}) {
  const sent: any[] = [], aired = new Map<number, string>(); let n = 0; const m = new Memory({ dir: null, questions: QUESTIONS }), q = QUESTIONS[0];
  const call = new Call({ send: (x) => sent.push(x), onAir: { host: (l) => { aired.set(++n, l.text); return n; }, caller: (p) => { aired.set(++n, p.text); }, sound: () => {}, trim: (id, t) => { if (t) aired.set(id, t); else aired.delete(id); }, dump: () => aired.clear() }, known: null, before: null, show: () => ({ question: q, takes: m.takes(q.id), tally: m.tally(q.id), listeners: 0, via: 'phone', turn: 0 }), keep: (g) => m.save(null, { q: q.id, name: g.name, place: g.place, side: g.side!, point: g.point, forWhom: g.forWhom, via: 'phone' }, { homework: g.homework, tongue: g.tongue, didHomework: false }), forget: () => {}, onEnd: () => {}, ...over }); solos.push(call);
  return { call, sent, aired: () => [...aired.values()], text: () => sent.map((x) => x.token ?? '').join('') };
}
test('when the host is cut off, only the words that were heard are kept, on the call and on the show', async () => {
  const { call, aired } = solo(); call.start(); assert.equal(aired().length, 3);
  await call.receive({ type: 'interrupt', utteranceUntilInterrupt: 'hello hello you are on air i am manju i am an ai', durationUntilInterruptMs: 2600 });
  assert.equal(call.talk[0].text, `Hello hello, you are on air! I am ${SHOW.host}, I am an AI`); assert.deepEqual(aired(), [`Hello hello, you are on air! I am ${SHOW.host}, I am an AI…`]); call.close();
});
test('an interruption in the second sentence keeps the first one whole', async () => {
  const { call, aired } = solo(); call.start(); const first = aired()[0];
  await call.receive({ type: 'interrupt', utteranceUntilInterrupt: `${first} Our website hears`, durationUntilInterruptMs: 5200 }); assert.deepEqual(aired(), [first, 'Our website hears…']); call.close();
});
const fake = (f: (signal: AbortSignal) => AsyncGenerator<unknown>) => ({ beta: { messages: { stream: (_: unknown, o: { signal: AbortSignal }) => f(o.signal) } } }) as never;
const words = (...w: string[]) => w.map((text) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } }));
test('with a model, its words go out as they arrive and its cut-off line is trimmed', async () => {
  let go = () => {}; const { call, sent, aired } = solo({ mind: claudeMind('claude-opus-5-5', 500, fake(async function* (signal) { yield* words('Meera! ', 'What a '); await new Promise<void>((r) => { go = r; signal.addEventListener('abort', () => r()); }); yield* words('never heard'); })) });
  call.start(); sent.length = 0; const going = call.receive({ type: 'prompt', voicePrompt: 'Meera', last: true }); await new Promise((r) => setTimeout(r, 20));
  await call.receive({ type: 'interrupt', utteranceUntilInterrupt: 'Meera!', durationUntilInterruptMs: 300 }); go(); await going;
  assert.deepEqual(sent.map((x) => [x.token, x.last]), [['Meera! ', false], ['What a ', false], ['', true]]); assert.equal(call.talk.at(-1)!.text, 'Meera!'); assert.equal(aired().at(-1), 'Meera!…'); call.close();
});
test('if the model is slow, down or refuses, the written line goes out', async () => {
  const bad = [async function* (s: AbortSignal) { await new Promise((_r, no) => s.addEventListener('abort', () => no(new Error('aborted')))); yield 0; }, async function* () { throw new Error('529'); yield 0; }, async function* () { yield { type: 'message_delta', delta: { stop_reason: 'refusal' } }; }, async function* () { /* says nothing */ }];
  for (const f of bad) { const { call, text } = solo({ mind: claudeMind('claude-opus-5-5', 20, fake(f as never)) }); call.start(); await call.receive({ type: 'prompt', voicePrompt: 'Meera from Pune', last: true }); assert.match(text(), /Pune! Where the shops sleep/); call.close(); }
});
test('the model is never used for hello, safety or goodbye to your data, and its note carries the facts', async () => {
  let asked = 0; const { call, text } = solo({ mind: async function* () { asked++; yield 'x'; } }); call.start(); assert.equal(asked, 0);
  await call.receive({ type: 'prompt', voicePrompt: 'I want to kill myself', last: true }); assert.equal(asked, 0); assert.match(text(), /one four four one six/); assert.equal(call.talk.length, 0); call.close();
  assert.match(note({ guest: { tongue: 'hi' } as never, out: ['whistle', { text: 'abc', lang: 'hi-IN' }], about: 'test' }), /Devanagari[\s\S]*abc/);
});
