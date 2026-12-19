import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { SHOW } from '../show.config.ts';
import { Memory, type PastCall } from './memory.ts';
import { claudeMind } from './mind.ts';
import { QUESTIONS } from './questions.ts';
import { whistleWav } from './sound.ts';
import { Station } from './station.ts';
import { signed, twiml, type FromTwilio, type ToTwilio } from './twilio.ts';

const ROOT = join(import.meta.dirname, '..');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const FONTS: Record<string, string> = {
  'anek-latin.woff2': '@fontsource-variable/anek-latin/files/anek-latin-latin-wdth-normal.woff2',
  'anek-latin-ext.woff2': '@fontsource-variable/anek-latin/files/anek-latin-latin-ext-wdth-normal.woff2',
  'anek-devanagari.woff2': '@fontsource-variable/anek-devanagari/files/anek-devanagari-devanagari-wght-normal.woff2',
};
const WHISTLE = whistleWav();
/** Close codes after which Conversation Relay opens a new socket and carries on with the same call. */
const WILL_RECONNECT = new Set([1001, 1006, 1011, 1012, 1013]);

export type Config = { station: Station; memory: Memory; token?: string; publicUrl?: string; voice?: string; maxSockets?: number; reconnectMs?: number };

export function makeServer(c: Config): Server {
  const host = c.publicUrl?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const hints = [SHOW.host, 'forget me', ...Object.values(c.station.question.sides).map((s) => s.said)].join(', ');
  const phoneCalls = new Map<string, { ws: WebSocket; missed: object[]; hangUp: () => void; receive: (m: FromTwilio) => void; timer: NodeJS.Timeout | null }>();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const reply = (code: number, body: string | Buffer, type = 'text/plain; charset=utf-8', more: Record<string, string> = {}) => {
      res.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'self'; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'", ...more }); res.end(body);
    };
    const json = (x: unknown, code = 200) => reply(code, JSON.stringify(x), 'application/json', { 'cache-control': 'no-store' });
    try {
      if (req.method === 'POST' && (url.pathname === '/voice' || url.pathname === '/ended')) {
        const fields = await form(req);
        if (!host || !c.token) return reply(503, 'Set PUBLIC_URL and TWILIO_AUTH_TOKEN to take real calls.');
        if (!signed(c.token, `https://${host}${url.pathname}`, req.headers['x-twilio-signature'] as string, fields)) return reply(403, 'Not signed by Twilio.');
        if (url.pathname === '/voice') return reply(200, twiml({ host, voice: c.voice, hints }), 'text/xml');
        end(fields.SessionId);
        return reply(200, '<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>', 'text/xml');
      }
      if (req.method === 'POST' && url.pathname === '/forget') {
        if (!sameOrigin(req)) return reply(403, 'Not from this page.');
        const { visitor } = await form(req); if (!visitor || visitor.length > 64) return reply(400, 'Nothing to forget.');
        c.station.forget(c.memory.key(`browser:${visitor}`)); return reply(200, 'Forgotten.');
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, 'Not allowed');
      if (url.pathname === '/health') return reply(200, 'ok');
      if (url.pathname === '/sound/whistle.wav') return reply(200, WHISTLE, 'audio/wav', { 'cache-control': 'public, max-age=86400' });
      if (url.pathname === '/api/calls') { const n = (k: string) => { const v = Number(url.searchParams.get(k)); return Number.isFinite(v) && v > 0 ? v : undefined; }; return json(c.memory.calls({ limit: n('limit'), before: n('before') }).map(asked)); }
      const one = /^\/(api\/)?calls\/([\w-]{8,40})$/.exec(url.pathname), past = one ? c.memory.call(one[2]) : null;
      if (one?.[1]) return past ? json({ ...past, call: asked(past.call) }) : json({ gone: true }, 404);
      if (one || url.pathname === '/calls') {
        const p = past?.call, who = p ? `${p.name}${p.place ? ` from ${p.place}` : ''}` : '';
        return reply(one && !past ? 404 : 200, page(await readFile(join(ROOT, 'public/calls.html'), 'utf8'), { TITLE: p ? `${who} on ${SHOW.name}` : one ? `This call is gone. ${SHOW.name}` : `Past calls. ${SHOW.name}`, ABOUT: p ? `${asked(p).ask} ${p.point ? `${who} says: ${p.point}.` : `${who} called the show.`}` : 'Every call from the last month, to play back or send to somebody.' }), TYPES['.html'], { 'cache-control': 'no-cache' });
      }
      const font = url.pathname.startsWith('/fonts/') ? FONTS[url.pathname.slice(7)] : null;
      const file = font ? join(ROOT, 'node_modules', font) : join(ROOT, 'public', normalize(url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ''));
      if (!font && !file.startsWith(join(ROOT, 'public'))) return reply(404, 'Nothing here.');
      if (!font && file.endsWith('index.html')) return reply(200, page(await readFile(file, 'utf8')), TYPES['.html'], { 'cache-control': 'no-cache' });
      return reply(200, await readFile(file), TYPES[extname(file)] ?? 'application/octet-stream', font ? { 'cache-control': 'public, max-age=604800' } : { 'cache-control': 'no-cache' });
    } catch (e) { const gone = ['ENOENT', 'EISDIR'].includes((e as NodeJS.ErrnoException).code ?? '') || e instanceof URIError; if (!gone) console.error('[http]', e); reply(gone ? 404 : 500, gone ? 'Nothing here.' : 'Something broke.'); }
  });

  const safe = (x: string) => x.replace(/[<>&"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
  const asked = (p: PastCall) => { const q = c.memory.questions.find((x) => x.id === p.q); return { ...p, ask: q?.ask ?? '', sign: q && p.side ? q.sides[p.side].sign : '' }; };
  const page = (html: string, more: Record<string, string> = {}) => { const q = c.station.question, fill: Record<string, string> = { ...more, SHOW: SHOW.name, HOST: SHOW.host, QUESTION: q.ask, A: q.sides.a.sign, B: q.sides.b.sign, DAYS: String(SHOW.keepDays) }; return html.replace(/\{\{(\w+)\}\}/g, (_, k: string) => safe(fill[k] ?? '')); };

  const wss = new WebSocketServer({ noServer: true, maxPayload: 32_768 });
  server.on('upgrade', (req, socket, head) => {
    const path = (req.url ?? '').split('?')[0];
    socket.on('error', () => socket.destroy());
    const refuse = (why: string) => { socket.end(`HTTP/1.1 ${why}\r\nConnection: close\r\n\r\n`); };
    if (!['/relay', '/studio', '/listen'].includes(path)) return refuse('404 Not Found');
    if (path === '/relay') { if (!(host && c.token && signed(c.token, `wss://${host}/relay`, req.headers['x-twilio-signature'] as string))) return refuse('403 Forbidden'); }
    else if (!sameOrigin(req)) return refuse('403 Forbidden');
    if (wss.clients.size >= (c.maxSockets ?? 500)) return refuse('503 Service Unavailable');
    wss.handleUpgrade(req, socket, head, (ws) => { ws.on('error', () => ws.terminate()); alive.add(ws); ws.on('pong', () => alive.add(ws)); if (path === '/listen') listen(ws); else if (path === '/studio') browser(ws); else phone(ws); });
  });
  const alive = new WeakSet<WebSocket>();
  // A laptop that was shut never says goodbye. Without this it would be counted as a listener for ever.
  const beat = setInterval(() => { for (const ws of wss.clients) { if (!alive.has(ws)) { ws.terminate(); continue; } alive.delete(ws); ws.ping(); } }, 25_000); beat.unref();
  server.on('close', () => { clearInterval(beat); for (const p of phoneCalls.values()) if (p.timer) clearTimeout(p.timer); });

  const write = (ws: WebSocket, m: object) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
  const read = (raw: unknown): FromTwilio | null => { try { const m = JSON.parse(String(raw)); return m && typeof m.type === 'string' ? m : null; } catch { return null; } };

  function listen(ws: WebSocket) { const leave = c.station.join((e) => write(ws, e)); ws.on('close', leave); }

  /** The same messages as the phone, from a web page. The page also gets the captions and its place in the line. */
  function browser(ws: WebSocket) {
    let line: ReturnType<Station['ring']> | null = null;
    ws.on('message', (raw) => {
      const m = read(raw); if (!m) return;
      if (m.type === 'prompt' && typeof m.voicePrompt !== 'string') return;
      if (m.type !== 'setup') { line?.receive(m); return; }
      if (line) return; const visitor = m.customParameters?.visitor;
      line = c.station.ring({ via: 'browser', who: typeof visitor === 'string' && visitor ? `browser:${visitor.slice(0, 64)}` : undefined, send: (x) => write(ws, x), live: (event) => write(ws, { type: 'live', event }), whistleUrl: '/sound/whistle.wav' });
    });
    ws.on('close', () => line?.hangUp());
  }

  function phone(ws: WebSocket) {
    let id = '';
    ws.on('message', (raw) => {
      const m = read(raw); if (!m) return;
      if (m.type !== 'setup') { phoneCalls.get(id)?.receive(m); return; }
      if (id) return; id = m.sessionId;
      const old = phoneCalls.get(id);
      if (old) { // The socket dropped and Twilio has brought the same caller back.
        if (old.timer) clearTimeout(old.timer); old.timer = null; old.ws = ws; for (const x of old.missed.splice(0)) write(ws, x); return;
      }
      const call = { ws, missed: [] as object[], timer: null as NodeJS.Timeout | null, hangUp: () => {}, receive: (_: FromTwilio) => {} };
      phoneCalls.set(id, call);
      Object.assign(call, c.station.ring({ via: 'phone', who: m.from, whistleUrl: `https://${host}/sound/whistle.wav`, send: (x: ToTwilio) => { if (call.ws.readyState === call.ws.OPEN) write(call.ws, x); else if (call.missed.length < 40) call.missed.push(x); } }));
    });
    ws.on('close', (code) => {
      const call = phoneCalls.get(id); if (!call || call.ws !== ws) return;
      if (WILL_RECONNECT.has(code)) call.timer = setTimeout(() => end(id), c.reconnectMs ?? 9000); else end(id);
    });
  }
  function end(id: string | undefined) { const call = id ? phoneCalls.get(id) : null; if (!call || !id) return; if (call.timer) clearTimeout(call.timer); phoneCalls.delete(id); call.hangUp(); }
  return server;
}

const sameOrigin = (req: IncomingMessage) => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };

async function form(req: IncomingMessage): Promise<Record<string, string>> {
  let body = '';
  for await (const part of req) { body += part; if (body.length > 64_000) throw new Error('too big'); }
  return Object.fromEntries(new URLSearchParams(body));
}

if (import.meta.main) {
  try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* no file is fine */ }
  const e = process.env, port = Number(e.PORT || 8787), claude = e.HOST_BRAIN === 'claude';
  const question = QUESTIONS.find((q) => q.id === e.QUESTION);
  const memory = new Memory({ dir: e.DATA_DIR || undefined, secret: e.STATION_KEY || undefined, keepDays: SHOW.keepDays, questions: QUESTIONS });
  const station = new Station({ memory, phone: e.PHONE_NUMBER || null, question, mind: claude ? claudeMind(e.CLAUDE_MODEL || 'claude-opus-5-5') : null });
  const server = makeServer({ station, memory, token: e.TWILIO_AUTH_TOKEN || undefined, publicUrl: e.PUBLIC_URL || undefined, voice: e.VOICE_ID || undefined });
  server.listen(port, e.HOST || '127.0.0.1', () => console.log(`${SHOW.name} is on at http://localhost:${port}  (${claude ? `Claude plays ${SHOW.host}` : 'written host, no keys needed'})`));
  const stop = () => { station.stop(); server.closeAllConnections(); server.close(() => { memory.close(); process.exit(0); }); setTimeout(() => process.exit(0), 500).unref(); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
