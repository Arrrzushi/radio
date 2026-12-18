// @ts-check
/** Everything that is not a voice. A kitchen orchestra: steel plates, a spoon, a cooker and a simmer, all made here from arithmetic. */
export class Sound {
  constructor() { /** @type {AudioContext|null} */ this.ctx = null; this.on = false; }
  start() {
    if (!this.ctx) {
      const A = window.AudioContext ?? /** @type {any} */ (window).webkitAudioContext; if (!A) return;
      const c = this.ctx = new A(); this.out = c.createGain(); this.out.gain.value = 0.55;
      const squash = c.createDynamicsCompressor(); this.out.connect(squash).connect(c.destination);
      const n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.hiss = buf;
    }
    this.on = true; void this.ctx.resume(); this.simmer(true);
  }
  stop() { this.on = false; this.simmer(false); if (this.ctx) this.out.gain.cancelScheduledValues(0); void this.ctx?.suspend(); }
  get t() { return this.ctx.currentTime + 0.02; }
  env(at, peak, ms) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000); g.connect(this.out); return g; }
  noise(at, ms, type, freq, q, peak) { const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(); s.buffer = this.hiss; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; s.connect(f).connect(this.env(at, peak, ms)); s.start(at, Math.random()); s.stop(at + ms / 1000 + 0.05); return f; }
  /** A steel plate: a few tones that do not quite agree with each other. */
  plate(at, note, peak = 0.16, ms = 900) { for (const [r, p] of [[1, 1], [2.76, 0.45], [5.4, 0.22], [8.93, 0.1]]) { const o = this.ctx.createOscillator(); o.frequency.value = note * r; o.connect(this.env(at, peak * p, ms / Math.sqrt(r))); o.start(at); o.stop(at + ms / 1000 + 0.05); } }
  bass(at, note, ms = 260) { const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(note * 1.5, at); o.frequency.exponentialRampToValueAtTime(note, at + 0.05); o.connect(this.env(at, 0.42, ms)); o.start(at); o.stop(at + ms / 1000 + 0.05); }
  spoon(at, peak = 0.1) { this.noise(at, 45, 'bandpass', 5200, 5, peak); }

  /** @param {'ring'|'jingle'|'whistle'|'sting'|'music'} kind */
  play(kind) { if (this.on && this.ctx) this[kind](); }
  jingle() { this.tune(0.152, [0, 2, 4, 7, 4, 7, 9, 7, 12, 9, 7, 4, 7, 4, 2, 0], 1); }
  music() { this.tune(0.21, [0, 4, 7, 9, 7, 4, 2, 4, 0, 4, 7, 12, 9, 7, 4, 2, 0, 2, 4, 7, 4, 2, 0, 0], 1); }
  tune(beat, steps, bars) {
    const t = this.t, key = 523.25;
    for (let b = 0; b < bars; b++) steps.forEach((s, i) => { const at = t + (b * steps.length + i) * beat + (i % 2 ? beat * 0.16 : 0); if (i % 4 !== 3) this.plate(at, key * 2 ** (s / 12), 0.13, 620); if (i % 4 === 0) this.bass(at, 98 * 2 ** ((i % 8 ? 7 : 0) / 12)); if (i % 2) this.spoon(at, 0.09); });
    const end = t + bars * steps.length * beat; this.bass(end, 98, 600); for (const s of [0, 4, 7, 12]) this.plate(end + s * 0.006, key * 2 ** (s / 12), 0.14, 1700); this.hiss1(end + beat * 2, 0.5);
  }
  sting() { const t = this.t; [0, 7, 12].forEach((s, i) => this.plate(t + i * 0.1, 659.25 * 2 ** (s / 12), 0.15, 800)); this.spoon(t + 0.36); }
  ring() { const t = this.t; for (const burst of [0, 0.42, 1.3, 1.72]) for (let i = 0; i < 7; i++) this.plate(t + burst + i * 0.042, i % 2 ? 1480 : 1245, 0.06, 130); }
  whistle() { this.hiss1(this.t, 1.35); }
  hiss1(t, s) {
    const f = this.noise(t, s * 1000, 'bandpass', 3400, 0.8, 0.0002); const g = this.ctx.createGain(), n = this.ctx.createBufferSource(); n.buffer = this.hiss; n.loop = true;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2, t + 0.12); g.gain.setValueAtTime(0.2, t + s * 0.65); g.gain.linearRampToValueAtTime(0.0001, t + s); f.frequency.value = 3600; const b = this.ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 3300; b.Q.value = 0.7; n.connect(b).connect(g).connect(this.out); n.start(t); n.stop(t + s + 0.05);
    const o = this.ctx.createOscillator(), w = this.ctx.createOscillator(), wg = this.ctx.createGain(), og = this.ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.linearRampToValueAtTime(2050, t + 0.16); o.frequency.setValueAtTime(2050, t + s * 0.65); o.frequency.linearRampToValueAtTime(1350, t + s); w.frequency.value = 27; wg.gain.value = 38; w.connect(wg).connect(o.frequency);
    og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.13, t + 0.12); og.gain.setValueAtTime(0.13, t + s * 0.65); og.gain.linearRampToValueAtTime(0.0001, t + s); o.connect(og).connect(this.out); for (const x of [o, w]) { x.start(t); x.stop(t + s + 0.05); }
  }
  /** Dal, very quietly, under everything. */
  simmer(on) {
    clearInterval(this.bubbles); if (!on || !this.ctx) return;
    this.bubbles = setInterval(() => { if (document.hidden || Math.random() < 0.35) return; const t = this.t, o = this.ctx.createOscillator(), f = 170 + Math.random() * 200; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + 0.07); o.connect(this.env(t, 0.018 + Math.random() * 0.02, 85)); o.start(t); o.stop(t + 0.12); }, 210);
  }
}
