#!/usr/bin/env node
// Generates PWA / Apple touch icons (PNG) with a tiny SDF rasterizer + ffmpeg.
const { spawnSync } = require('child_process'); const path = require('path'); const fs = require('fs');
const out = path.join(__dirname, '..', 'icons'); fs.mkdirSync(out, { recursive: true });
function draw(N, pad = 0) {
  const buf = Buffer.alloc(N * N * 3); const bg = [14, 15, 17], lime = [198, 244, 50], white = [244, 244, 239];
  const seg = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t); };
  const k = (N - 2 * pad) / 100, o = pad; const P = (x, y) => [o + x * k, o + y * k];
  const shapes = [
    { c: lime, r: 7.5 * k, segs: [[P(27, 26), P(27, 74)], [P(53, 26), P(53, 74)], [P(27, 50), P(53, 50)]] },
    { c: white, r: 5.5 * k, segs: [[P(64, 74), P(78, 26)]] },
  ];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let col = bg.slice(); const px = x + 0.5, py = y + 0.5;
    for (const s of shapes) { let d = Infinity; for (const [a, b] of s.segs) d = Math.min(d, seg(px, py, a, b) - s.r); const cov = Math.max(0, Math.min(1, 0.5 - d)); for (let i = 0; i < 3; i++) col[i] += (s.c[i] - col[i]) * cov; }
    const i = (y * N + x) * 3; buf[i] = col[0]; buf[i + 1] = col[1]; buf[i + 2] = col[2];
  }
  return buf;
}
for (const [name, N, pad] of [['icon-192.png', 192, 10], ['icon-512.png', 512, 26], ['apple-touch-icon.png', 180, 10], ['maskable-512.png', 512, 90]]) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${N}x${N}`, '-i', '-', '-frames:v', '1', path.join(out, name)], { input: draw(N, pad) });
  if (r.status) throw new Error(r.stderr.toString()); console.log(name);
}
