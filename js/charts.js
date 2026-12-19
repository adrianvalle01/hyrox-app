// Tiny dependency-free SVG charts (line + bar), themed via CSS variables.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function scale(d0, d1, r0, r1) { const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0); return (v) => r0 + (v - d0) * k; }
function niceRange(min, max, pad = 0.1) { const mid = (min + max) / 2, span = Math.max(max - min, Math.abs(mid) * 0.03, 0.5); min = Math.min(min, mid - span / 2); max = Math.max(max, mid + span / 2); const p = (max - min) * pad; return [min - p, max + p]; }

/**
 * series: [{ label, points: [{x: label, y: number|null}], color? }], opts: {fmt, target, invert, height}
 * x positions are categorical (shared across series).
 */
export function lineChart(series, opts = {}) {
  const W = 360, H = opts.height || 180, L = 38, R = 10, T = 14, B = 26;
  const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))];
  const ys = series.flatMap((s) => s.points.map((p) => p.y)).filter((v) => v != null && isFinite(v));
  if (opts.target != null) ys.push(opts.target);
  if (!ys.length || !xs.length) return empty(opts.empty);
  let [y0, y1] = niceRange(Math.min(...ys), Math.max(...ys));
  const sx = scale(0, Math.max(1, xs.length - 1), L, W - R), sy = opts.invert ? scale(y0, y1, T, H - B) : scale(y0, y1, H - B, T);
  const fmt = opts.fmt || ((v) => (Math.round(v * 10) / 10).toString());
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = y0 + ((y1 - y0) * i) / 3, y = sy(v); g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 6}" y="${y + 4}" class="axis" text-anchor="end">${esc(fmt(v))}</text>`; }
  const step = Math.ceil(xs.length / 6);
  xs.forEach((x, i) => { if (i % step === 0 || i === xs.length - 1) g += `<text x="${sx(i)}" y="${H - 8}" class="axis" text-anchor="middle">${esc(x)}</text>`; });
  if (opts.target != null) g += `<line x1="${L}" x2="${W - R}" y1="${sy(opts.target)}" y2="${sy(opts.target)}" class="target"/><text x="${W - R}" y="${sy(opts.target) - 5}" class="axis target-label" text-anchor="end">${esc(opts.targetLabel || 'target')}</text>`;
  series.forEach((s, si) => {
    const pts = s.points.map((p) => [xs.indexOf(p.x), p.y]).filter((p) => p[1] != null && isFinite(p[1]));
    const cls = `s${si}`;
    if (pts.length > 1) g += `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join('')}" class="line ${cls}"/>`;
    pts.forEach((p) => { g += `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="3.5" class="dot ${cls}"><title>${esc(s.label)} · ${esc(xs[p[0]])}: ${esc(fmt(p[1]))}</title></circle>`; });
  });
  const legend = series.length > 1 ? `<div class="legend">${series.map((s, i) => `<span><i class="sw s${i}"></i>${esc(s.label)}</span>`).join('')}</div>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(opts.aria || 'chart')}">${g}</svg>${legend}`;
}

export function barChart(bars, opts = {}) {
  const W = 360, H = opts.height || 170, L = 34, R = 8, T = 14, B = 26;
  if (!bars.length) return empty(opts.empty);
  const raw = Math.max(opts.max || 0, ...bars.map((b) => b.y || 0), 1);
  const mag = 10 ** Math.floor(Math.log10(raw)); const max = opts.max || [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw);
  const bw = (W - L - R) / bars.length, sy = scale(0, max, H - B, T);
  const fmt = opts.fmt || ((v) => (Math.round(v * 10) / 10).toString());
  let g = '';
  for (let i = 0; i <= 2; i++) { const v = (max * i) / 2, y = sy(v); g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 5}" y="${y + 4}" class="axis" text-anchor="end">${esc(fmt(v))}</text>`; }
  bars.forEach((b, i) => {
    const x = L + i * bw + bw * 0.18, w = bw * 0.64, y = sy(b.y || 0);
    if (b.y > 0) g += `<rect x="${x}" y="${y}" width="${w}" height="${Math.max(1.5, H - B - y)}" rx="3" class="bar ${b.cls || ''}"><title>${esc(b.x)}: ${esc(fmt(b.y || 0))}</title></rect>`;
    else g += `<rect x="${x}" y="${H - B - 2}" width="${w}" height="2" rx="1" class="bar dim"/>`;
    if (bars.length <= 17) g += `<text x="${x + w / 2}" y="${H - 8}" class="axis" text-anchor="middle">${esc(b.x)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(opts.aria || 'chart')}">${g}</svg>`;
}
function empty(msg) { return `<div class="chart-empty">${esc(msg || 'No data recorded yet')}</div>`; }
