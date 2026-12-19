import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import type { ToListener } from '../src/air.ts';
import { Memory } from '../src/memory.ts';
import { QUESTIONS } from '../src/questions.ts';
import { makeServer } from '../src/server.ts';
import { Station } from '../src/station.ts';

const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function studio(t: TestContext, dir: string | null = null) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_800_000_000_000 });
  const memory = new Memory({ dir, questions: QUESTIONS }), s = new Station({ memory, question: QUESTIONS[0] }), got: ToListener[] = []; t.after(() => s.stop()); s.join((e) => got.push(structuredClone(e)));
  const pass = async (ms: number) => { for (let i = 0; i < ms; i += 250) { t.mock.timers.tick(250); await settle(); } };
  const ring = (who: string) => { const sent: any[] = [], live: any[] = [], line = s.ring({ via: 'browser', who, send: (m) => sent.push(m), live: (e) => live.push(e) }); return { live, line, text: () => sent.map((m) => m.token ?? '').join(' '), say: async (v: string) => { line.receive({ type: 'prompt', voicePrompt: v, last: true }); await settle(); } }; };
  const whole = async (who: string, ...words: string[]) => { const c = ring(who); for (const w of words) await c.say(w); await pass(180_000); return { ...c, id: c.live.find((e) => e.type === 'on-air').call as string }; };
  return { memory, s, got, pass, ring, whole };
}
const MEERA = ['Meera from Pune', 'rude because it feels like a burglary', 'Revathi is too kind', 'my mother'], TOM = ['Tom from Goa', 'kind because it is lovely to hear a voice', 'Burglars do not ring first', 'my brother'];

test('a past call holds what listeners heard, word for word, and who it was for', async (t) => {
  const { memory, got, whole } = studio(t), { id } = await whole('a', ...MEERA), past = memory.call(id)!;
  const heard = got.flatMap((e) => (e.type === 'seg' && e.seg.call === id && e.seg.sound !== 'sting' ? [e.seg.text || e.seg.sound] : []));
  assert.deepEqual(past.lines.map((l) => l.text || l.sound), heard); assert.ok(past.lines.length > 8); assert.equal(past.lines.filter((l) => l.sound === 'whistle').length, 3);
  assert.equal(past.call.name, 'Meera'); assert.equal(past.call.place, 'Pune'); assert.equal(past.call.side, 'a'); assert.equal(past.call.done, true); assert.match(past.call.forWhom, /mother/); assert.ok(past.call.seconds > 20);
  assert.deepEqual(memory.calls().map((c) => c.id), [id]); assert.equal(got.filter((e) => e.type === 'call').length, 1);
});
test('nothing can be played back before it has gone out on the show', async (t) => {
  const { memory, got, ring, pass } = studio(t), c = ring('a'); await c.say('Meera from Pune'); const id = c.live.find((e) => e.type === 'on-air').call; await pass(2000);
  assert.equal(memory.call(id), null); for (let i = 0; i < 60 && !memory.call(id); i++) await pass(1000);
  assert.ok(got.some((e) => e.type === 'seg' && e.seg.text === 'Meera from Pune')); assert.equal(memory.call(id)?.call.done, false); assert.deepEqual(memory.calls(), []);
});
test('a call that was taken off the air, or where nobody spoke, is not kept', async (t) => {
  const { memory, whole } = studio(t); const a = await whole('a', 'Meera from Pune', 'honestly I want to die'); assert.equal(memory.call(a.id), null);
  const b = await whole('b', 'Lee', 'you are a retard'); assert.equal(memory.call(b.id), null); assert.deepEqual(memory.calls(), []);
});
test('forget me removes the calls too, and the lines in other calls that name or quote them', async (t) => {
  const { memory, s, whole } = studio(t), a = await whole('a', ...MEERA), b = await whole('b', ...TOM);
  assert.ok(memory.call(b.id)!.lines.some((l) => /Meera/.test(l.text)), 'the second caller should have been given the first one to argue with');
  s.forget(memory.key('browser-nobody')); assert.ok(memory.call(a.id)); s.forget(memory.key('a'));
  assert.equal(memory.call(a.id), null); const left = memory.call(b.id)!; assert.ok(!/Meera|burglary/.test(JSON.stringify(left))); assert.ok(left.lines.some((l) => /taken out/.test(l.text))); assert.equal(left.call.name, 'Tom'); assert.ok(left.lines.some((l) => l.who === 'caller' && /Tom/.test(l.text)));
});
test('forgetting somebody whose call is still going out stops it there', async (t) => {
  const { memory, s, got, ring, pass } = studio(t), c = ring('a'); for (const w of MEERA) await c.say(w); await pass(6000); s.forget(memory.key('a')); const n = got.length; await pass(120_000);
  assert.ok(!/burglary/.test(JSON.stringify(got.slice(n)))); assert.deepEqual(memory.calls(), []);
});
test('calls survive a restart, and forgotten words are gone from the file itself', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'archive-')), { memory, whole } = studio(t, dir), { id } = await whole('a', ...MEERA);
  const again = new Memory({ dir, questions: QUESTIONS }); assert.equal(again.call(id)?.call.name, 'Meera'); assert.match(readFileSync(join(dir, 'show.db'), 'latin1'), /burglary/);
  again.forget(memory.key('a')); assert.ok(!/burglary|Meera/.test(readFileSync(join(dir, 'show.db'), 'latin1')));
});
test('calls leave after the number of days in the config', async (t) => { const { memory, whole } = studio(t), { id } = await whole('a', ...MEERA); t.mock.timers.setTime(Date.now() + 31 * 86_400_000); assert.deepEqual(memory.calls(), []); assert.equal(memory.call(id), null); });
test('the old JSON file moves in once, with its votes, and is not left lying about', () => {
  const dir = mkdtempSync(join(tmpdir(), 'archive-')), m = new Memory({ dir, secret: 's', questions: QUESTIONS }), key = m.key('x')!; m.close();
  const now = Date.now(), file = join(dir, 'show.json'); writeFileSync(file, JSON.stringify({ callers: { [key]: { name: 'Asha', place: 'Agra', calls: 2, lastAt: now, homework: { do: 'sleep', hindi: 'सो जाओ' }, homeworkDone: 1, tongue: 'hi', takes: { ring: 't1' } } }, takes: [{ id: 't1', q: 'ring', at: now, name: 'Asha', place: 'Agra', side: 'b', point: 'it is kind', forWhom: 'Ma', via: 'phone', aired: true }] }));
  const n = new Memory({ dir, secret: 's', questions: QUESTIONS }); assert.deepEqual([n.known(key)?.calls, n.known(key)?.homework?.hindi, n.takeOf(key, 'ring')?.point, n.tally('ring').b], [2, 'सो जाओ', 'it is kind', 4]); assert.equal(existsSync(file), false);
});
test('the pages and the data behind them', async () => {
  const memory = new Memory({ dir: null, questions: QUESTIONS }), st = new Station({ memory, question: QUESTIONS[0] }), srv = makeServer({ memory, station: st }); srv.listen(0, '127.0.0.1'); await once(srv, 'listening'); const at = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const key = memory.key('a'); memory.callStarts('abcdef12-345', key, 'ring', 'browser', null); memory.heard({ id: 1, who: 'caller', text: 'It is "><script>x</script>', lang: 'en-IN', ms: 900, name: '<b>Lee', place: '', call: 'abcdef12-345' }); memory.callOver('abcdef12-345');
  const list = await (await fetch(`${at}/api/calls`)).json() as any[]; assert.equal(list.length, 1); assert.equal(list[0].ask, QUESTIONS[0].ask); assert.ok(!('caller' in list[0]) && !JSON.stringify(list).includes(key!));
  const page = await fetch(`${at}/calls/abcdef12-345`), html = await page.text(); assert.equal(page.status, 200); assert.ok(html.includes('&#60;b&#62;Lee on ') && !html.includes('<b>Lee'));
  assert.equal((await fetch(`${at}/calls`)).status, 200); assert.equal((await fetch(`${at}/calls/nothing-here`)).status, 404); assert.equal((await fetch(`${at}/api/calls/nothing-here`)).status, 404); assert.equal((await fetch(`${at}/api/calls?limit=abc&before=-1`)).status, 200);
  st.stop(); srv.closeAllConnections(); srv.close();
});
