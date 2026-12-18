/** The cooker whistle for the phone line, made from arithmetic. 8 kHz, mono, 16 bit, which is what a phone can carry. */
export function whistleWav(seconds = 1.5, rate = 8000): Buffer {
  const n = Math.round(seconds * rate), out = Buffer.alloc(44 + n * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(n * 2, 40);
  let phase = 0, smooth = 0, seed = 1234567;
  for (let i = 0; i < n; i++) {
    const t = i / rate, open = Math.min(1, t / 0.12) * Math.min(1, (seconds - t) / 0.45);
    seed = (seed * 1103515245 + 12345) & 0x7fffffff; const noise = seed / 0x3fffffff - 1; smooth += 0.55 * (noise - smooth);
    phase += (2 * Math.PI * (1650 + 260 * open + 22 * Math.sin(t * 61))) / rate;
    const v = open * (0.3 * Math.sin(phase) + 0.07 * Math.sin(phase * 2.01) + 0.4 * (noise - smooth));
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 26000), 44 + i * 2);
  }
  return out;
}
