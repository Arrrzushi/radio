import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { Air, type ToListener } from '../src/air.ts';
import { Memory, type Take } from '../src/memory.ts';
import { E, QUESTIONS } from '../src/questions.ts';
import { Station } from '../src/station.ts';
import type { FromTwilio, ToTwilio } from '../src/twilio.ts';

const clock = (t: TestContext) => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_800_000_000_000 });
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

test('nothing from a call is sent before the delay, and then in the order it was said', (t) => {
  clock(t); const out: ToListener[] = []; const air = new Air({ delayMs: 5000, tell: (e) => out.push(e), aired: () => {} });
  air.host(E('Who is this?'), 'c'); air.caller({ name: 'Lee', place: '', text: 'It is Lee.', lang: 'en-IN' }, 'c'); air.host(E('Lee! Good.'), 'c');
  t.mock.timers.tick(4999); assert.equal(out.length, 0); t.mock.timers.tick(20_000);
  assert.deepEqual(out.map((e) => e.type === 'seg' && e.seg.text), ['Who is this?', 'It is Lee.', 'Lee! Good.']);
});
test('a dumped call never reaches anybody', (t) => {
  clock(t); const out: ToListener[] = []; const takes: Take[] = []; const air = new Air({ delayMs: 5000, tell: (e) => out.push(e), aired: (x) => takes.push(x) });
  air.caller({ name: 'Lee', place: '', text: 'a secret', lang: 'en-IN' }, 'c'); air.take({ id: 'x' } as Take, 'c'); t.mock.timers.tick(3000); air.dump('c'); t.mock.timers.tick(30_000);
  assert.ok(!JSON.stringify(out).includes('secret')); assert.equal(takes.length, 0);
});
test('listeners hear an interrupted line only as far as the caller did', (t) => {
  clock(t); const out: ToListener[] = []; const air = new Air({ delayMs: 5000, tell: (e) => out.push(e), aired: () => {} });
  const early = air.host(E('One two three four five six'), 'c'); t.mock.timers.tick(1000); air.trim(early, 'One two…'); t.mock.timers.tick(5000);
  assert.equal(out[0].type === 'seg' && out[0].seg.text, 'One two…');
  const later = air.host(E('A much longer line that has already started to go out to everybody when they cut in'), 'c'); t.mock.timers.tick(6000); air.trim(later, 'A much longer…');
  assert.deepEqual(out.at(-1), { type: 'trim', id: later, text: 'A much longer…', ms: 1330 });
});

function station(t: TestContext, o: object = {}) {
  clock(t); const memory = new Memory({ dir: null, questions: QUESTIONS }); const s = new Station({ memory, question: QUESTIONS[0], ...o }); t.after(() => s.stop());
  const listen = () => { const got: ToListener[] = []; const leave = s.join((e) => got.push(structuredClone(e))); return { got, leave, words: () => got.flatMap((e) => (e.type === 'seg' ? [`${e.seg.who}:${e.seg.text || e.seg.sound}`] : [])) }; };
  const ring = (who: string, via: 'phone' | 'browser' = 'browser') => {
    const sent: ToTwilio[] = [], live: any[] = []; const line = s.ring({ via, who, send: (m) => sent.push(m), live: (e) => live.push(e) });
    return { sent, live, hangUp: line.hangUp, receive: async (m: FromTwilio) => { line.receive(m); await settle(); }, say: async (v: string) => { line.receive({ type: 'prompt', voicePrompt: v, last: true }); await settle(); }, text: () => sent.map((m) => (m.type === 'text' ? m.token : '')).join(' ') };
  };
  const pass = async (ms: number) => { for (let i = 0; i < ms; i += 250) { t.mock.timers.tick(250); await settle(); } };
  return { s, memory, listen, ring, pass };
}

test('two listeners get the same show in the same order', async (t) => {
  const { listen, ring, pass } = station(t); const a = listen(), b = listen(); await pass(3000);
  const c = ring('x'); await pass(1000); await c.say('Meera from Pune'); await pass(4000); await c.say('rude because it feels like a burglary'); await pass(60_000);
  assert.ok(a.words().length > 8); assert.deepEqual(a.words(), b.words());
  const w = a.words(), i = w.indexOf('caller:Meera from Pune'), j = w.findIndex((x) => x.includes('What do you say to')); assert.ok(i > 0 && j > i);
});
test('somebody who joins late lands in the middle of the line that is on', async (t) => {
  const { listen, pass } = station(t); const a = listen(); await pass(2500); const b = listen(), on = b.got.filter((e) => e.type === 'seg').at(-1);
  assert.ok(on?.type === 'seg' && on.late! > 0); assert.equal(on.seg.text, a.words().at(-1)!.replace('host:', ''));
});
test('the show talks to itself between calls, and stops when nobody is there', async (t) => {
  const { listen, pass } = station(t); const a = listen(); await pass(150_000); const n = a.words().length; assert.ok(n > 14, String(n));
  const examples = a.got.filter((e) => e.type === 'seg' && e.seg.who === 'caller'); assert.ok(examples.length > 1 && examples.every((e) => e.type === 'seg' && e.seg.from === 'example'));
  a.leave(); await pass(60_000); assert.equal(a.words().length, n);
});
test('one caller at a time, the rest wait in order and are told their place', async (t) => {
  const { s, ring, pass } = station(t); const a = ring('a'), b = ring('b'), c = ring('c', 'phone'); await pass(500);
  assert.equal(a.live[0]?.type, 'on-air'); assert.deepEqual(b.live, [{ type: 'hold', place: 1 }]); assert.deepEqual(c.live, [{ type: 'hold', place: 2 }]); assert.match(c.text(), /You are number 2 in the line/);
  assert.equal(s.busy, true); a.hangUp(); await pass(30_000);
  assert.equal(b.live.at(-1)?.type === "hold", false); assert.ok(b.live.some((e) => e.type === 'on-air')); assert.match(c.text(), /You are next/);
  b.hangUp(); await pass(30_000); assert.match(c.text(), /you are on air/);
});
test('leaving the queue moves everybody up, and a full queue says so', async (t) => {
  const { ring, pass } = station(t, { maxWaiting: 2 }); ring('a'); const b = ring('b'), c = ring('c'), d = ring('d'); await pass(200);
  assert.match(d.text(), /ring again in five minutes/); b.hangUp(); await pass(200); assert.equal(c.live.at(-1).place, 1); await pass(20_000); assert.ok(d.sent.some((m) => m.type === 'end'));
});
test('people on hold by phone hear the show', async (t) => {
  const { ring, pass } = station(t); const a = ring('a'), b = ring('b', 'phone'); await pass(300); await a.say('Meera from Pune'); await pass(40_000); assert.match(b.text(), /Meera says: Meera from Pune/);
});
test('the score only moves once the sign-off has been heard', async (t) => {
  const { listen, ring, pass } = station(t); const l = listen(), c = ring('a');
  for (const x of ['Meera from Pune', 'rude because it feels like a burglary', 'Revathi is too kind', 'my mother']) { await pass(1500); await c.say(x); }
  assert.ok(!l.got.some((e) => e.type === 'take')); await pass(150_000);
  const at = l.got.findIndex((e) => e.type === 'take'), bye = l.got.findIndex((e) => e.type === 'seg' && /goes out to your mother/.test(e.seg.text)); assert.ok(bye > 0 && at > bye);
  const take = l.got[at]; assert.ok(take.type === 'take' && take.tally.a === 4 && take.take.name === 'Meera' && !('key' in take.take));
});
test('real distress: never broadcast, a real number is given, nothing is kept', async (t) => {
  const { memory, listen, ring, pass } = station(t); const l = listen(), c = ring('a');
  await c.say('Meera from Pune'); await pass(1000); await c.say('honestly I want to die'); await pass(90_000);
  assert.match(c.text(), /one four four one six/); const pub = JSON.stringify(l.got); assert.ok(!/want to die|one four four|Meera from Pune/.test(pub)); assert.match(pub, /some music for a moment/);
  assert.equal(memory.known(memory.key('a')), null); assert.ok(c.sent.some((m) => m.type === 'end'));
});
test('hate is never broadcast and ends the call; swearing is beeped, scolded, and then ends it', async (t) => {
  const { listen, ring, pass } = station(t); const l = listen(); let c = ring('a'); await c.say('Lee'); await c.say('you are a retard'); await pass(40_000); assert.ok(!JSON.stringify(l.got).includes('retard')); assert.ok(c.sent.some((m) => m.type === 'end'));
  c = ring('b'); await c.say('Ann'); await c.say('it is fucking rude because I was asleep'); assert.match(c.text(), /भाषा[\s\S]*What do you say to/); await c.say('this is shit'); assert.match(c.text(), /telling your mother/); await pass(60_000);
  const pub = JSON.stringify(l.got); assert.ok(!/fuck|shit/.test(pub)); assert.match(pub, /it is beep rude/);
});
test('a caller who vanishes in the middle is missed on air, and their side still counts', async (t) => {
  const { memory, listen, ring, pass } = station(t); const l = listen(), c = ring('a'); await c.say('Meera from Pune'); await c.say('rude because it feels like a burglary'); c.hangUp(); await pass(90_000);
  assert.match(l.words().join(' '), /Network, or guilt/); assert.equal(memory.tally('ring').a, 4);
  const d = ring('d'); await d.say('Lee'); d.hangUp(); await pass(60_000); assert.deepEqual(memory.tally('ring'), { a: 4, b: 3 });
});
test('a silent caller is nudged, then let go', async (t) => { const { ring, pass } = station(t, { quietMs: 4000 }); const c = ring('a'); await pass(90_000); assert.match(c.text(), /silence is very expensive|nodding/); assert.ok(c.sent.some((m) => m.type === 'end')); });
test('a call that never ends is ended, kindly', async (t) => { const { ring, pass } = station(t, { limitMs: 20_000, quietMs: 1e8 }); const c = ring('a'); await c.say('Lee'); await c.say('rude because I was asleep'); await pass(100_000); assert.match(c.text(), /I am the committee/); assert.ok(c.sent.some((m) => m.type === 'end')); });
test('forget me wipes the caller everywhere, and the page is told', async (t) => {
  const { memory, listen, ring, pass } = station(t); const l = listen(); let c = ring('a');
  for (const x of ['Meera from Pune', 'rude because it feels like a burglary', 'no', 'my mother']) await c.say(x);
  await pass(120_000); assert.ok(memory.known(memory.key('a'))); c = ring('a'); assert.match(c.text(), /Welcome back/); await c.say('please forget me'); await pass(30_000);
  assert.equal(memory.known(memory.key('a')), null); assert.ok(!memory.takes('ring').some((x) => x.name === 'Meera')); assert.ok(l.got.some((e) => e.type === 'forget' && e.ids.length === 1));
});

test('a broadcast that falls behind talks faster until it has caught up, and never goes out early', (t) => {
  clock(t); const out: { at: number; pace: number }[] = [], said: number[] = [], start = Date.now(), run = (ms: number) => { for (let i = 0; i < ms; i += 50) t.mock.timers.tick(50); };
  const air = new Air({ delayMs: 5000, tell: (e) => { if (e.type === 'seg' && e.seg.who === 'host') out.push({ at: Date.now() - start, pace: e.seg.pace ?? 1 }); }, aired: () => {} });
  // Ten lines said twice as fast as they can be read out, then a slow stretch.
  const line = 'This line takes about five seconds to read out loud to everybody here.';
  for (let i = 0; i < 16; i++) { said.push(Date.now() - start); air.host(E(line), 'c'); run(i < 10 ? 2600 : 6500); }
  run(60_000); air.stop();
  const behind = out.map((x, i) => x.at - said[i] - 5000);
  assert.equal(out.length, 16); assert.ok(behind.every((x) => x >= 0)); assert.ok(out.some((x) => x.pace > 1.2)); assert.ok(out.every((x) => x.pace <= 1.35));
  // At one steady pace the tenth line would be more than 25 seconds behind.
  assert.ok(Math.max(...behind) < 18_000, `worst ${Math.max(...behind)}`); assert.ok(behind[15] < behind[10], 'it should catch up');
});
