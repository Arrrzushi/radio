import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Segment } from './air.ts';
import type { Question, Side } from './questions.ts';

/** One caller's contribution to one question. */
export type Take = {
  id: string; q: string; at: number; name: string; place: string; side: Side; point: string; forWhom: string;
  via: 'phone' | 'browser' | 'example';
  /** Somebody from the other side who took this point on. */
  answer?: { name: string; place: string; point: string };
  switched?: boolean;
  /** False until the sign-off has actually gone out on the show. */
  aired: boolean;
};
export type PublicTake = Omit<Take, 'aired'>;
/** What the host knows when the same person rings again. */
export type Known = { name: string; place: string; calls: number; lastAt: number; homework: { do: string; hindi: string } | null; homeworkDone: number; tongue: 'en' | 'hi'; takes: Record<string, string> };
/** A call anybody can play back. It holds what went out on the show and nothing else. */
export type PastCall = { id: string; q: string; at: number; via: 'phone' | 'browser'; name: string; place: string; side: Side | null; point: string; forWhom: string; seconds: number; done: boolean };
export type PastLine = Pick<Segment, 'who' | 'text' | 'lang' | 'ms' | 'en' | 'name' | 'place' | 'sound'>;

type Row = Record<string, string | number | null>;
const TAKEN_OUT = 'This line was taken out, because somebody in it asked to be forgotten.';
const SCHEMA = `
create table if not exists callers (
  key text primary key, name text not null, place text not null, calls integer not null, last_at integer not null,
  homework_do text, homework_hindi text, homework_done integer not null, tongue text not null
) strict;
create table if not exists takes (
  id text primary key, caller text references callers(key) on delete cascade, q text not null, at integer not null, name text not null, place text not null,
  side text not null check (side in ('a', 'b')), point text not null, for_whom text not null, via text not null, switched integer not null default 0, aired integer not null default 0,
  answer_name text, answer_place text, answer_point text, answer_by text
) strict;
create unique index if not exists one_vote_each on takes (caller, q) where caller is not null;
create index if not exists takes_by_question on takes (q, at);
create table if not exists calls (
  id text primary key, caller text, q text not null, via text not null, at integer not null, over integer not null default 0, take text,
  name text not null default '', place text not null default '', side text, point text not null default '', for_whom text not null default ''
) strict;
create index if not exists calls_by_time on calls (at);
create table if not exists lines (
  call text not null references calls(id) on delete cascade, n integer not null, who text not null, text text not null, lang text not null, ms integer not null,
  en text, name text, place text, sound text, primary key (call, n)
) strict;
-- Whose words the host read out in somebody else's call, so that forgetting one person reaches those calls too.
create table if not exists mentions (call text not null references calls(id) on delete cascade, caller text not null, name text not null, point text not null) strict;
create index if not exists mentions_by_caller on mentions (caller);
`;

/**
 * Everything the show remembers, in one SQLite file. A caller is a keyed hash, never a phone number. The key lives in its
 * own file (or in STATION_KEY), so the saved data on its own cannot be matched back to a list of numbers.
 */
export class Memory {
  private db: DatabaseSync;
  private secret: string;
  private keepMs: number;
  private examples: Take[];
  readonly questions: Question[];

  constructor(o: { dir?: string | null; secret?: string; keepDays?: number; questions: Question[] }) {
    const dir = o.dir === undefined ? join(import.meta.dirname, '../data') : o.dir, path = dir ? join(dir, 'show.db') : ':memory:';
    this.questions = o.questions; this.keepMs = (o.keepDays ?? 30) * 86_400_000;
    this.secret = o.secret || (dir ? keyFile(join(dir, 'station.key')) : randomBytes(32).toString('hex'));
    if (dir) { mkdirSync(dir, { recursive: true }); writeFileSync(path, '', { flag: 'a', mode: 0o600 }); chmodSync(path, 0o600); }
    this.db = new DatabaseSync(path);
    // secure_delete writes over what was removed, so "forget me" is true of the file as well.
    this.db.exec('pragma foreign_keys = on; pragma secure_delete = on; pragma busy_timeout = 3000;'); this.db.exec(SCHEMA);
    if (dir) this.bringOver(join(dir, 'show.json'));
    this.examples = o.questions.flatMap((q) => q.examples.map((e, i) => ({ id: `example-${q.id}-${i}`, q: q.id, at: 0, name: e.name, place: e.place, side: e.side, point: e.point, forWhom: e.forWhom, via: 'example' as const, aired: true })));
    // Anything that never made it to air before a restart was never public, so it goes.
    this.run('delete from takes where aired = 0'); this.run("delete from calls where not exists (select 1 from lines where call = id and who = 'caller')"); this.run('update calls set over = 1');
    this.tidy();
  }
  close() { this.db.close(); }
  private run(sql: string, ...v: SQLInputValue[]) { return Number(this.db.prepare(sql).run(...v).changes); }
  private one(sql: string, ...v: SQLInputValue[]) { return this.db.prepare(sql).get(...v) as Row | undefined; }
  private all(sql: string, ...v: SQLInputValue[]) { return this.db.prepare(sql).all(...v) as Row[]; }
  private together<T>(f: () => T): T { this.db.exec('begin immediate'); try { const r = f(); this.db.exec('commit'); return r; } catch (e) { this.db.exec('rollback'); throw e; } }

  key(who: string | undefined): string | null {
    const id = who?.trim(); if (!id || /^(anonymous|unknown|restricted|unavailable|\+?266696687|\+?86282452253|\+?2562533)$/i.test(id)) return null;
    return createHmac('sha256', this.secret).update(id).digest('hex').slice(0, 32);
  }
  known(key: string | null): Known | null {
    this.tidy(); const c = key ? this.one('select * from callers where key = ?', key) : null; if (!c) return null;
    const takes = Object.fromEntries(this.all('select q, id from takes where caller = ?', key).map((t) => [t.q, t.id])) as Record<string, string>;
    return { name: String(c.name), place: String(c.place), calls: Number(c.calls), lastAt: Number(c.last_at), homework: c.homework_do ? { do: String(c.homework_do), hindi: String(c.homework_hindi) } : null, homeworkDone: Number(c.homework_done), tongue: c.tongue as Known['tongue'], takes };
  }
  takeOf(key: string | null, q: string): Take | null { const t = key ? this.one('select * from takes where caller = ? and q = ?', key, q) : null; return t ? take(t) : null; }

  /** Adds or replaces: one caller has one vote on one question. */
  save(key: string | null, t: Omit<Take, 'id' | 'at' | 'aired'>, about: { homework: Known['homework']; tongue: 'en' | 'hi'; didHomework: boolean }): Take {
    const old = this.takeOf(key, t.q), id = randomUUID().slice(0, 12), now = Date.now();
    this.together(() => {
      if (old) this.run('delete from takes where id = ?', old.id);
      if (key) this.run(`insert into callers values (?, ?, ?, 1, ?, ?, ?, ?, ?) on conflict (key) do update set name = excluded.name, place = excluded.place, calls = calls + 1, last_at = excluded.last_at,
        homework_do = excluded.homework_do, homework_hindi = excluded.homework_hindi, homework_done = homework_done + excluded.homework_done, tongue = excluded.tongue`,
      key, t.name, t.place, now, about.homework?.do ?? null, about.homework?.hindi ?? null, about.didHomework ? 1 : 0, about.tongue);
      this.run('insert into takes (id, caller, q, at, name, place, side, point, for_whom, via, switched) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, key, t.q, now, t.name, t.place, t.side, t.point, t.forWhom, t.via, old && old.side !== t.side ? 1 : 0);
    });
    return take(this.one('select * from takes where id = ?', id)!);
  }
  /** The sign-off has been heard, so from now on the opinion is public, on the board and on the page of the call. */
  air(id: string): Take | null {
    this.run('update takes set aired = 1 where id = ?', id); const t = this.one('select * from takes where id = ?', id); if (!t) return null;
    this.run('update calls set name = ?, place = ?, side = ?, point = ?, for_whom = ? where take = ?', t.name, t.place, t.side, t.point, t.for_whom, id); return take(t);
  }
  /** The other side heard this point and had something to say. Their first name and words, nothing else. */
  answer(takeId: string, by: NonNullable<Take['answer']>, key: string | null = null) { this.run('update takes set answer_name = ?, answer_place = ?, answer_point = ?, answer_by = ? where id = ?', by.name, by.place, by.point, key, takeId); }
  heardAnswer(takeId: string) { this.run('update takes set answer_name = null, answer_place = null, answer_point = null, answer_by = null where id = ?', takeId); }

  /* ---------------------------------------- calls to play back ---------------------------------------- */

  callStarts(id: string, key: string | null, q: string, via: 'phone' | 'browser', before: Take | null) {
    this.run('insert into calls (id, caller, q, via, at) values (?, ?, ?, ?, ?)', id, key, q, via, Date.now());
    // The host is about to read them somebody's answer.
    if (before?.answer) this.run('insert into mentions select ?, answer_by, answer_name, answer_point from takes where id = ? and answer_by is not null', id, before.id);
  }
  callTook(id: string, t: Take, rival: string | null) {
    this.run('update calls set take = ? where id = ?', t.id, id);
    if (rival) this.run('insert into mentions select c.id, t.caller, t.name, t.point from calls c, takes t where c.id = ? and t.id = ? and t.caller is not null', id, rival);
  }
  /** Called at the moment a line goes out to listeners, never earlier. A call that was dropped or forgotten has no row, and then nothing is written. */
  heard(s: Segment) {
    if (s.call) this.run(`insert into lines select id, ?, ?, ?, ?, ?, ?, ?, ?, ? from calls where id = ? and over = 0 on conflict do nothing`, s.id, s.who, s.text, s.lang, Math.round(s.ms * (s.pace ?? 1)), s.en ?? null, s.name ?? null, s.place ?? null, s.sound ?? null, s.call);
  }
  /** The caller cut in, so the line is as short here as it was for them. */
  trimmed(n: number, text: string, ms: number) { this.run('update lines set text = ?, ms = ?, en = null where n = ? and call in (select id from calls where over = 0)', text, ms, n); }
  dropCall(id: string) { this.run('delete from calls where id = ?', id); }
  /** The last of it has gone out. Returns the call if there was a caller in it. */
  callOver(id: string): PastCall | null { this.run('update calls set over = 1 where id = ?', id); const c = this.call(id); if (!c) this.dropCall(id); return c?.call ?? null; }
  /** Calls of this caller that listeners are still hearing. */
  stillOn(key: string | null): string[] { return key ? this.all('select id from calls where caller = ? and over = 0', key).map((c) => String(c.id)) : []; }

  calls(o: { limit?: number; before?: number; q?: string } = {}): PastCall[] {
    this.tidy(); return this.all(`${PAST} and c.over = 1 and c.at < ? and (? is null or c.q = ?) order by c.at desc limit ?`, o.before ?? Number.MAX_SAFE_INTEGER, o.q ?? null, o.q ?? null, Math.min(50, Math.max(1, o.limit ?? 20))).map(past);
  }
  call(id: string): { call: PastCall; lines: PastLine[] } | null {
    const c = this.one(`${PAST} and c.id = ?`, id); if (!c) return null;
    return { call: past(c), lines: this.all('select who, text, lang, ms, en, name, place, sound from lines where call = ? order by n', id).map((l) => Object.fromEntries(Object.entries(l).filter(([, v]) => v !== null)) as unknown as PastLine) };
  }

  /** Takes a caller out completely: every opinion, every call, every reply, and every line in other people's calls that names or quotes them. */
  forget(key: string | null): string[] {
    if (!key) return [];
    return this.together(() => {
      const ids = this.all('select id from takes where caller = ?', key).map((t) => String(t.id)), who = this.one('select name, place from callers where key = ?', key);
      const said = new Map<string, Set<string>>();
      for (const m of this.all('select * from mentions where caller = ?', key)) { const s = said.get(String(m.call)) ?? new Set<string>(); for (const x of [m.name, m.point]) if (String(x).length > 1) s.add(String(x).toLowerCase()); said.set(String(m.call), s); }
      for (const [call, words] of said) for (const l of this.all('select n, text, en from lines where call = ?', call)) if ([...words].some((w) => `${l.text} ${l.en ?? ''}`.toLowerCase().includes(w))) this.run("update lines set text = ?, en = null, lang = 'en-IN' where call = ? and n = ?", TAKEN_OUT, call, l.n);
      this.run('delete from mentions where caller = ?', key); this.run('delete from calls where caller = ?', key);
      this.run('update takes set answer_name = null, answer_place = null, answer_point = null, answer_by = null where answer_by = ? or (answer_by is null and answer_name = ? and answer_place = ?)', key, who?.name ?? null, who?.place ?? null);
      this.run('delete from callers where key = ?', key); return ids;
    });
  }

  /** Real callers first, newest first, then the examples that ship with the show. */
  takes(q: string): Take[] { return [...this.all('select * from takes where q = ? and aired = 1 order by at desc', q).map(take), ...this.examples.filter((t) => t.q === q)]; }
  tally(q: string, withUnaired = false): Record<Side, number> {
    const n = { a: 0, b: 0 }; for (const r of this.all('select side, count(*) as n from takes where q = ? and (aired = 1 or ?) group by side', q, withUnaired ? 1 : 0)) n[r.side as Side] += Number(r.n);
    for (const t of this.examples) if (t.q === q) n[t.side]++; return n;
  }
  static show({ aired: _aired, ...t }: Take): PublicTake { return t; }

  private tidy() {
    const old = Date.now() - this.keepMs;
    this.run('delete from callers where last_at < ?', old); this.run('delete from takes where at < ?', old); this.run('delete from calls where at < ?', old);
  }
  /** Earlier versions kept a JSON file. Its contents move into the database once, and then the file goes, so nothing is left behind for "forget me" to miss. */
  private bringOver(path: string) {
    if (!existsSync(path)) return; let d: { callers: Record<string, Known>; takes: Take[] };
    try { d = JSON.parse(readFileSync(path, 'utf8')); if (!d.callers || !Array.isArray(d.takes)) return; } catch { return; }
    this.together(() => {
      for (const [k, c] of Object.entries(d.callers)) this.run('insert or ignore into callers values (?, ?, ?, ?, ?, ?, ?, ?, ?)', k, c.name, c.place, c.calls, c.lastAt, c.homework?.do ?? null, c.homework?.hindi ?? null, c.homeworkDone, c.tongue);
      for (const t of d.takes) this.run('insert or ignore into takes values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, null)', t.id, Object.entries(d.callers).find(([, c]) => Object.values(c.takes).includes(t.id))?.[0] ?? null, t.q, t.at, t.name, t.place, t.side, t.point, t.forWhom, t.via, t.switched ? 1 : 0, t.aired ? 1 : 0, t.answer?.name ?? null, t.answer?.place ?? null, t.answer?.point ?? null);
    });
    unlinkSync(path);
  }
}

/** A call counts once listeners have heard the caller say something. */
const PAST = `select c.*, (select sum(ms) from lines where call = c.id) as ms, (select name from lines where call = c.id and who = 'caller' order by n desc limit 1) as called, (select place from lines where call = c.id and who = 'caller' order by n desc limit 1) as town
  from calls c where exists (select 1 from lines where call = c.id and who = 'caller')`;
const past = (c: Row): PastCall => ({ id: String(c.id), q: String(c.q), at: Number(c.at), via: c.via as PastCall['via'], name: String(c.name || c.called || 'Caller'), place: String(c.place || c.town || ''), side: c.side as Side | null, point: String(c.point), forWhom: String(c.for_whom), seconds: Math.round(Number(c.ms) / 1000), done: c.over === 1 });
const take = (t: Row): Take => ({
  id: String(t.id), q: String(t.q), at: Number(t.at), name: String(t.name), place: String(t.place), side: t.side as Side, point: String(t.point), forWhom: String(t.for_whom), via: t.via as Take['via'],
  ...(t.answer_name !== null ? { answer: { name: String(t.answer_name), place: String(t.answer_place), point: String(t.answer_point) } } : {}), ...(t.switched ? { switched: true } : {}), aired: t.aired === 1,
});

function keyFile(path: string): string {
  try { const k = readFileSync(path, 'utf8').trim(); if (k.length >= 32) return k; } catch { /* make one */ }
  const k = randomBytes(32).toString('hex'); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, k, { mode: 0o600 }); return k;
}
