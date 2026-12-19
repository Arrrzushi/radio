// @ts-check
/**
 * The voice, drawn. Each word becomes a bead on the phone line and the letters decide its shape:
 * an open "aa" swells, an "ee" stays narrow, a "t" nearly closes it. Nothing here is a random equaliser.
 * If you can see a bead, somebody said that word.
 */
const OPEN = { a: 1, o: 0.92, e: 0.8, u: 0.74, i: 0.6, y: 0.62, m: 0.5, n: 0.5, l: 0.56, r: 0.54, w: 0.6, h: 0.58, s: 0.4, f: 0.38, v: 0.44, t: 0.28, k: 0.3, p: 0.28, b: 0.36, d: 0.34, g: 0.4 };
const MATRA = { 'ा': 1, 'ो': 0.92, 'ौ': 0.98, 'े': 0.8, 'ै': 0.88, 'ू': 0.72, 'ु': 0.64, 'ी': 0.62, 'ि': 0.56, 'ं': 0.5 };
const letters = new Intl.Segmenter('hi', { granularity: 'grapheme' });
const ease = (x) => x * x * (3 - 2 * x), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function openness(g) {
  if (/[\u0900-\u097f]/.test(g)) { for (const c of g) if (c in MATRA) return MATRA[c]; return /[अआऑओऔ]/.test(g) ? 1 : /्$/.test(g) ? 0.3 : 0.66; }
  return OPEN[g.toLowerCase().normalize('NFD')[0]] ?? (/\d/.test(g) ? 0.6 : 0.15);
}

export class Ribbon {
  /** @param {HTMLCanvasElement} canvas @param {() => number} nowAt where along the width the voice comes out, 0 to 1 */
  constructor(canvas, nowAt) {
    this.c = canvas; this.g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')); this.nowAt = nowAt;
    /** @type {any[]} */ this.beads = []; this.end = 0; this.cam = 0; this.raf = 0; this.last = 0; this.level = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.colors = { host: '#1b1a18', caller: '#c4181e', text: '#ffffff', callerText: '#ffffff', line: '#1b1a18', sound: '#1b1a18' };
    new ResizeObserver(() => this.size()).observe(canvas); this.size();
    document.fonts?.ready.then(() => { for (const b of this.beads) this.measure(b); this.lay(); this.wake(); });
  }
  size() {
    const r = this.c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return;
    this.w = r.width; this.h = r.height; this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d); this.g.setTransform(d, 0, 0, d, 0, 0);
    const size = clamp(this.h * 0.36, 38, 92); if (size !== this.font) { this.font = size; for (const b of this.beads) this.measure(b); this.lay(); }
    this.wake();
  }
  paint(colors) { Object.assign(this.colors, colors); this.wake(); }

  /** @param {'host'|'caller'} who @param {string} text @param {number} ms @param {number} [wait] milliseconds from now */
  say(who, text, ms, wait = 0) { const b = { who, text, hi: /[\u0900-\u097f]/.test(text), born: performance.now() + wait, ms: Math.max(120, ms), gap: this.beads.at(-1)?.who === who ? 0.2 : 0.62 }; this.measure(b); this.add(b); }
  /** A sound is drawn too: short even pulses with no word inside. @param {number[]} pulses heights, 0 to 1 */
  noise(pulses, ms) { pulses.forEach((p, i) => { const b = { who: 'sound', text: '', born: performance.now() + (ms * i) / pulses.length, ms: ms / pulses.length, gap: i ? 0.05 : 0.5, width: this.font * 0.34, height: p }; this.measure(b); this.add(b); }); }
  add(b) { b.x = this.end + b.gap * this.font; this.end = b.x + b.w; this.beads.push(b); if (this.beads.length > 90) this.beads.splice(0, 30); this.wake(); }
  lay() { let x = this.beads[0]?.x ?? 0; for (const b of this.beads) { b.x = x + b.gap * this.font; x = b.x + b.w; } this.end = x; this.cam = x; }
  face(b) { this.g.font = `${b.hi ? 600 : 650} ${this.font * (b.hi ? 0.86 : 1)}px Anek, sans-serif`; return b; }
  measure(b) {
    if (b.who === 'sound') { b.w = this.font * 0.34; b.pts = [[0, 0.1], [b.w / 2, 0.2 + b.height * 1.15], [b.w, 0.1]]; return; }
    this.face(b); const pad = this.font * 0.36; b.pad = pad; b.w = this.g.measureText(b.text).width + pad * 2;
    const g = [...letters.segment(b.text)].map((s) => s.segment); let before = ''; b.pts = [[0, 0.09]];
    for (const ch of g) { const a = this.g.measureText(before).width, z = this.g.measureText(before + ch).width; before += ch; if (z - a < 1) continue; b.pts.push([pad + (a + z) / 2, (b.hi ? 0.76 : 0.56) + (b.hi ? 0.34 : 0.5) * openness(ch), 0.94 + ((ch.codePointAt(0) ?? 0) % 7) * 0.02]); }
    b.pts.push([b.w, 0.09]);
  }
  /** Half the height of a bead at x, before it has been opened by the voice. */
  shape(b, x) { const p = b.pts; let i = 1; while (i < p.length - 1 && p[i][0] < x) i++; const [x0, y0] = p[i - 1], [x1, y1] = p[i]; return y0 + (y1 - y0) * ease(clamp((x - x0) / (x1 - x0 || 1), 0, 1)); }

  wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t)); } }
  frame(t) {
    this.raf = 0; const g = this.g, w = this.w, h = this.h, f = this.font, mid = h * 0.52, dt = Math.min(64, t - this.last); this.last = t; if (!w) return;
    const now = performance.now(), newest = this.beads.at(-1);
    let front = this.end; for (const b of this.beads) if (now < b.born + b.ms) { front = b.x + b.w * clamp((now - b.born) / b.ms, 0, 1); break; }
    const target = front; this.cam = this.still ? target : this.cam + (target - this.cam) * (1 - Math.exp(-dt / 95));
    const shift = w * this.nowAt() - this.cam, talking = !!newest && now < newest.born + newest.ms + 120;
    this.level += ((talking ? 1 : 0) - this.level) * (1 - Math.exp(-dt / 130));
    g.clearRect(0, 0, w, h);
    // the phone line itself
    g.lineCap = 'round'; g.lineWidth = Math.max(2.5, f * 0.05); g.strokeStyle = this.colors.line; g.beginPath(); g.moveTo(-10, mid); g.lineTo(w + 10, mid); g.stroke();
    for (const b of this.beads) {
      const left = b.x + shift; if (left > w + 20 || left + b.w < -20 || now < b.born) continue;
      const p = clamp((now - b.born) / b.ms, 0, 1), done = now - b.born - b.ms, edge = b.w * 0.45 + f * 0.3, at = -edge + (b.w + edge * 2) * (this.still ? 1 : p);
      // loud while it is being said, then it settles and stays readable
      const loud = p < 1 ? 1.06 + 0.06 * Math.sin(now / 38) * (this.still ? 0 : 1) : 1 + 0.06 * Math.exp(-done / 160);
      const size = f * 0.82 * (done > 0 ? 1 - 0.1 * ease(clamp(done / 900, 0, 1)) : 1);
      const half = (x) => Math.min(h * 0.5 - 2, this.shape(b, x) * size * loud) * (b.who === 'sound' ? Math.max(0.12, Math.sin(Math.PI * clamp(p * 1.2, 0, 1)) || 0, p > 0.4 ? 0.78 : 0) : Math.max(0.08, ease(clamp((at - x) / edge, 0, 1))));
      g.beginPath(); const step = 4; g.moveTo(left, mid);
      for (let x = 0; x <= b.w; x += step) g.lineTo(left + x, mid - half(x)); g.lineTo(left + b.w, mid);
      for (let x = b.w; x >= 0; x -= step) g.lineTo(left + x, mid + half(x) * 0.94); g.closePath();
      g.fillStyle = b.who === 'caller' ? this.colors.caller : b.who === 'sound' ? this.colors.sound : this.colors.host; g.fill();
      if (b.text) { const seen = this.still || p >= 1 && done > 250 ? b.w : clamp(at - edge * 0.55 + (done > 0 ? done * 0.6 : 0), 0, b.w); g.save(); g.clip(); g.beginPath(); g.rect(left, 0, seen, h); g.clip(); this.face(b); g.textBaseline = 'alphabetic'; g.fillStyle = b.who === 'caller' ? this.colors.callerText : this.colors.text; g.fillText(b.text, left + b.pad, mid + f * 0.25); g.restore(); }
    }
    if (talking || this.level > 0.01 || Math.abs(target - this.cam) > 0.4) this.raf = requestAnimationFrame((x) => this.frame(x));
  }
}
