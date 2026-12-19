#!/usr/bin/env node
/*
 * Original exercise demonstration GIF generator (no dependencies besides ffmpeg).
 * Draws anti-aliased stick-figure animations into raw RGB frames and pipes them
 * to ffmpeg (palettegen/paletteuse) to produce small looping GIFs.
 *
 * These animations are original work created for this app.
 * Usage: node tools/anim.js [outDir] [onlyId]
 */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const W = 360, H = 300; let G = 252;
const C = {
  bg: [244, 244, 239], ground: [205, 205, 196], near: [28, 31, 35], far: [150, 156, 162],
  eq: [70, 76, 84], eqLight: [178, 182, 186], lime: [140, 190, 0], limeDark: [96, 130, 0], white: [255, 255, 255],
};
const L = { torso: 70, neck: 19, headR: 13, upper: 42, fore: 40, thigh: 52, shin: 52, foot: 15 };
const rad = (d) => (d * Math.PI) / 180;
const dir = (deg) => [Math.sin(rad(deg)), Math.cos(rad(deg))]; // 0 = down, +90 = forward (+x)
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s];
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- raster ---------- */
class Canvas {
  constructor() { this.buf = new Float32Array(W * H * 3); }
  clear(c) { for (let i = 0; i < W * H; i++) { this.buf[i * 3] = c[0]; this.buf[i * 3 + 1] = c[1]; this.buf[i * 3 + 2] = c[2]; } }
  px(x, y, c, a) {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    const i = (y * W + x) * 3; a = Math.min(1, a);
    this.buf[i] += (c[0] - this.buf[i]) * a; this.buf[i + 1] += (c[1] - this.buf[i + 1]) * a; this.buf[i + 2] += (c[2] - this.buf[i + 2]) * a;
  }
  sdf(x0, y0, x1, y1, f, c, alpha = 1) {
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, Math.ceil(x1)); x++) {
        const d = f(x + 0.5, y + 0.5); this.px(x, y, c, clamp(0.5 - d, 0, 1) * alpha);
      }
  }
  capsule(a, b, r, c, alpha = 1) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9;
    this.sdf(Math.min(a[0], b[0]) - r - 1, Math.min(a[1], b[1]) - r - 1, Math.max(a[0], b[0]) + r + 1, Math.max(a[1], b[1]) + r + 1, (x, y) => {
      const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l2, 0, 1);
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) - r;
    }, c, alpha);
  }
  circle(p, r, c, alpha = 1) { this.capsule(p, p, r, c, alpha); }
  ring(p, r, w, c) { this.sdf(p[0] - r - w, p[1] - r - w, p[0] + r + w, p[1] + r + w, (x, y) => Math.abs(Math.hypot(x - p[0], y - p[1]) - r) - w / 2, c); }
  rect(x, y, w, h, c, rr = 0, alpha = 1) {
    const cx = x + w / 2, cy = y + h / 2;
    this.sdf(x - 1, y - 1, x + w + 1, y + h + 1, (px, py) => {
      const qx = Math.abs(px - cx) - w / 2 + rr, qy = Math.abs(py - cy) - h / 2 + rr;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
    }, c, alpha);
  }
  line(a, b, w, c, alpha = 1) { this.capsule(a, b, w / 2, c, alpha); }
  ellipse(p, rx, ry, c, alpha = 1) {
    this.sdf(p[0] - rx - 1, p[1] - ry - 1, p[0] + rx + 1, p[1] + ry + 1, (x, y) => {
      const k = Math.hypot((x - p[0]) / rx, (y - p[1]) / ry); return (k - 1) * Math.min(rx, ry);
    }, c, alpha);
  }
  bytes() { const o = Buffer.alloc(W * H * 3); for (let i = 0; i < o.length; i++) o[i] = clamp(Math.round(this.buf[i]), 0, 255); return o; }
}

/* ---------- skeleton ---------- */
function ik(root, target, l1, l2, s) {
  let dx = target[0] - root[0], dy = target[1] - root[1];
  let d = Math.hypot(dx, dy); const maxd = l1 + l2 - 0.5;
  if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const base = Math.atan2(dy, dx) + s * a;
  const j = [root[0] + l1 * Math.cos(base), root[1] + l1 * Math.sin(base)];
  return [j, [root[0] + dx, root[1] + dy]];
}
const DEF = { hip: [160, 140], torso: 0, head: 0, armN: [0, 0], armF: [0, 0], legN: [0, 0], legF: [0, 0] };

function solve(pose) {
  const p = Object.assign({}, DEF, pose);
  const J = {};
  J.hip = p.hip.slice();
  J.neck = add(J.hip, [Math.sin(rad(p.torso)), -Math.cos(rad(p.torso))], L.torso);
  J.head = add(J.neck, [Math.sin(rad(p.torso + p.head)), -Math.cos(rad(p.torso + p.head))], L.neck);
  J.sh = add(J.neck, [Math.sin(rad(p.torso)), -Math.cos(rad(p.torso))], -5);
  for (const s of ['N', 'F']) {
    const lg = p['leg' + s];
    if (lg.ik) { const [k, a] = ik(J.hip, lg.ik, L.thigh, L.shin, lg.s || -1); J['knee' + s] = k; J['ankle' + s] = a; }
    else { J['knee' + s] = add(J.hip, dir(lg[0]), L.thigh); J['ankle' + s] = add(J['knee' + s], dir(lg[1]), L.shin); }
    const sh = Math.atan2(J['ankle' + s][0] - J['knee' + s][0], J['ankle' + s][1] - J['knee' + s][1]) * 180 / Math.PI;
    const fa = p['foot' + s] != null ? p['foot' + s] : sh + 90;
    J['toe' + s] = add(J['ankle' + s], dir(fa), L.foot);
    const am = p['arm' + s];
    if (!am.ik) { J['elbow' + s] = add(J.sh, dir(am[0]), L.upper); J['hand' + s] = add(J['elbow' + s], dir(am[1]), L.fore); }
  }
  // grounding / anchoring
  let sx = 0, sy = 0;
  if (p.contact) {
    const gy = p.gy != null ? p.gy : G;
    let maxY = -1e9;
    for (const k of p.contact) { const r = k.startsWith('hand') ? 4 : k.startsWith('toe') || k.startsWith('ankle') ? 4 : k === 'neck' ? 9 : 6; maxY = Math.max(maxY, J[k][1] + r); }
    sy = gy - maxY;
  }
  if (p.anchor) { const [k, x, y] = p.anchor; sx = x - J[k][0]; if (y != null) sy = y - J[k][1]; }
  for (const k in J) J[k] = [J[k][0] + sx, J[k][1] + sy];
  for (const s of ['N', 'F']) {
    const am = p['arm' + s];
    if (am.ik) { const [e, h] = ik(J.sh, am.ik, L.upper, L.fore, am.s || 1); J['elbow' + s] = e; J['hand' + s] = h; }
  }
  J._p = p; J._shift = [sx, sy];
  return J;
}

function drawFigure(cv, J, opt = {}) {
  const farC = opt.front ? C.near : C.far;
  const limb = (a, b, c, r = 6.2) => cv.capsule(a, b, r, c);
  // far side
  limb(J.sh, J.elbowF, farC); limb(J.elbowF, J.handF, farC, 5.6);
  limb(J.hip, J.kneeF, farC, 7); limb(J.kneeF, J.ankleF, farC, 6.2); limb(J.ankleF, J.toeF, farC, 4.2);
  if (opt.afterFar) opt.afterFar();
  // torso + head
  cv.capsule(J.hip, J.neck, 10, C.near);
  cv.capsule(J.neck, add(J.neck, [J.head[0] - J.neck[0], J.head[1] - J.neck[1]], 0.5), 5, C.near);
  cv.circle(J.head, L.headR, C.near);
  // near side
  limb(J.hip, J.kneeN, C.near, 7); limb(J.kneeN, J.ankleN, C.near, 6.2); limb(J.ankleN, J.toeN, C.near, 4.2);
  if (opt.beforeNearArm) opt.beforeNearArm();
  limb(J.sh, J.elbowN, C.near); limb(J.elbowN, J.handN, C.near, 5.6);
}

function interp(a, b, t) {
  const o = {};
  const keys = new Set([...Object.keys(DEF), ...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = a[k] !== undefined ? a[k] : DEF[k], vb = b[k] !== undefined ? b[k] : DEF[k];
    if (typeof va === 'number' && typeof vb === 'number') o[k] = lerp(va, vb, t);
    else if (Array.isArray(va) && Array.isArray(vb) && typeof va[0] === 'number') o[k] = va.map((v, i) => lerp(v, vb[i], t));
    else if (va && vb && va.ik && vb.ik) o[k] = { ik: [lerp(va.ik[0], vb.ik[0], t), lerp(va.ik[1], vb.ik[1], t)], s: va.s };
    else o[k] = t < 0.5 ? va : vb;
  }
  return o;
}
const sameContact = (a, b) => JSON.stringify([a.contact, a.gy, a.anchor]) === JSON.stringify([b.contact, b.gy, b.anchor]);

/** Keyframed pose at time t in [0,1). keys: [{t, ...pose}] */
function poseAt(keys, t, loop = true) {
  const ks = keys.slice();
  if (loop) ks.push(Object.assign({}, keys[0], { t: 1 }));
  let i = 0; while (i < ks.length - 2 && t >= ks[i + 1].t) i++;
  const a = ks[i], b = ks[i + 1];
  const u = b.t === a.t ? 0 : ease(clamp((t - a.t) / (b.t - a.t), 0, 1));
  // resolve hips of planted keys so interpolation is between real positions
  const ra = resolve(a), rb = resolve(b);
  const p = interp(ra, rb, u);
  if (sameContact(a, b)) { p.contact = a.contact; p.gy = a.gy; p.anchor = a.anchor; }
  else { delete p.contact; delete p.anchor; }
  return p;
}
const resolveCache = new WeakMap();
function resolve(k) {
  if (resolveCache.has(k)) return resolveCache.get(k);
  const r = Object.assign({}, k);
  if (k.contact || k.anchor) { const J = solve(k); const hip = Object.assign({}, DEF, k).hip; r.hip = [hip[0] + J._shift[0], hip[1] + J._shift[1]]; }
  delete r.contact; delete r.anchor; delete r.gy; delete r.t;
  resolveCache.set(k, r); return r;
}

/* ---------- scene helpers ---------- */
function ground(cv, scroll = 0, y = G) {
  cv.rect(0, y, W, H - y, [232, 232, 225]);
  cv.line([0, y], [W, y], 2, C.ground);
  if (scroll !== null) for (let x = -((scroll % 40) + 40) % 40; x < W + 40; x += 40) cv.line([x, y + 10], [x + 14, y + 10], 2, C.ground);
}
const kb = (cv, h) => { cv.ring([h[0], h[1] + 4], 6, 3, C.eq); cv.circle([h[0], h[1] + 15], 11, C.lime); cv.ring([h[0], h[1] + 15], 11, 2, C.limeDark); };
const ball = (cv, p, r = 13) => { cv.circle(p, r, C.lime); cv.ring(p, r, 2.2, C.limeDark); cv.line([p[0] - r * 0.7, p[1]], [p[0] + r * 0.7, p[1]], 1.6, C.limeDark); };
const frontArrow = (cv, x, y, w = 40) => { const h = Math.sign(w) * 9; cv.line([x, y], [x + w, y], 3, C.lime); cv.line([x + w, y], [x + w - h, y - 7], 3, C.lime); cv.line([x + w, y], [x + w - h, y + 7], 3, C.lime); };

/* ---------- animations ---------- */
const A = {};

function gait(phi, o) {
  const s = Math.sin(phi), c = Math.cos(phi);
  const leg = (ph) => {
    const th = o.thighAmp * Math.sin(ph) + (o.thighOff || 0);
    const fl = o.flexMin + o.flexAmp * Math.pow(Math.max(0, Math.cos(ph + (o.flexPh || 0.45))), 1.6);
    return [th, th - fl];
  };
  return { s, c, legN: leg(phi), legF: leg(phi + Math.PI) };
}

A.run = { frames: 14, fps: 18, draw(cv, t) {
  const phi = t * Math.PI * 2; const g = gait(phi, { thighAmp: 34, thighOff: 4, flexMin: 14, flexAmp: 95 });
  const scroll = t * 14 * 14 * 2;
  ground(cv, scroll);
  const arm = (ph) => { const u = -30 * Math.sin(ph); return [u, u + 85]; };
  const J = solve({ hip: [165, 134 - 5 * Math.abs(Math.cos(phi))], torso: 10, legN: g.legN, legF: g.legF, armN: arm(phi + Math.PI), armF: arm(phi), contact: ['ankleN', 'ankleF', 'toeN', 'toeF'], gy: G + 2 - 6 * Math.abs(Math.sin(phi)) });
  drawFigure(cv, J);
} };

function walkFig(cv, t, extra = {}) {
  const phi = t * Math.PI * 2; const g = gait(phi, { thighAmp: 22, flexMin: 4, flexAmp: 48, flexPh: 0.7 });
  ground(cv, t * 12 * 16 * 1.6);
  const J = solve(Object.assign({ hip: [170, 140], torso: 2, legN: g.legN, legF: g.legF, armN: [4, 4], armF: [-4, -4], contact: ['ankleN', 'ankleF'] }, extra.pose ? extra.pose(phi) : {}));
  drawFigure(cv, J, { afterFar: () => extra.far && extra.far(J), beforeNearArm: () => extra.near && extra.near(J) });
  extra.after && extra.after(J);
}
A.farmers_carry = { frames: 16, fps: 12, draw(cv, t) {
  const handle = (h) => { cv.line([h[0], h[1] - 2], [h[0], h[1] + 12], 4, C.eq); cv.rect(h[0] - 13, h[1] + 12, 26, 26, C.lime, 6); cv.rect(h[0] - 13, h[1] + 12, 26, 5, C.limeDark, 2); };
  walkFig(cv, t, { pose: () => ({ armN: [2, 2], armF: [-2, -2] }), far: (J) => handle(J.handF), after: (J) => handle(J.handN) });
} };
A.walk = { frames: 16, fps: 10, draw(cv, t) {
  walkFig(cv, t, { pose: (phi) => ({ armN: [-18 * Math.sin(phi), -18 * Math.sin(phi) + 18], armF: [18 * Math.sin(phi), 18 * Math.sin(phi) + 18] }) });
} };

A.sled_push = { frames: 16, fps: 10, draw(cv, t) {
  const phi = t * Math.PI * 2; const g = gait(phi, { thighAmp: 32, thighOff: 20, flexMin: 30, flexAmp: 60 });
  ground(cv, t * 16 * 7);
  // sled
  const sx = 262;
  cv.rect(sx, G - 30, 78, 26, C.eq, 4); cv.rect(sx - 4, G - 6, 88, 6, C.near, 2);
  cv.rect(sx + 10, G - 46, 52, 16, C.lime, 3); cv.rect(sx + 14, G - 58, 44, 12, C.limeDark, 3);
  cv.line([sx + 4, G - 30], [sx + 4, G - 112], 7, C.near); cv.line([sx + 26, G - 30], [sx + 26, G - 112], 7, C.eqLight);
  const J = solve({ hip: [168, 150], torso: 58, head: -20, legN: g.legN, legF: g.legF, armN: { ik: [sx + 2, G - 100], s: 1 }, armF: { ik: [sx + 2, G - 104], s: 1 }, contact: ['ankleN', 'ankleF', 'toeN', 'toeF'] });
  drawFigure(cv, J);
} };

A.sled_pull = { frames: 24, fps: 12, draw(cv, t) {
  ground(cv, null);
  const sx = 318 - 70 * t;
  // rope pile behind
  for (let i = 0; i < 4; i++) cv.ring([70 + i * 9, G - 6], 9 + i * 2, 2.4, C.eq);
  cv.rect(sx, G - 24, 40, 20, C.eq, 4); cv.rect(sx + 5, G - 38, 30, 14, C.lime, 3); cv.rect(sx - 3, G - 5, 46, 5, C.near, 2);
  const ph = (t * 2) % 1; // two pulls per loop
  const reach = [236, 160], pull = [170, 178];
  const e = ease(ph < 0.5 ? ph * 2 : 2 - ph * 2);
  const first = t < 0.5;
  const hA = [lerp(reach[0], pull[0], e), lerp(reach[1], pull[1], e)], hB = [lerp(pull[0], reach[0], e), lerp(pull[1], reach[1], e)];
  const hN = first ? hA : hB, hF = first ? hB : hA;
  const J = solve({ hip: [150, 160], torso: -8, legN: [36, -18], legF: [16, -30], armN: { ik: hN, s: 1 }, armF: { ik: hF, s: 1 }, contact: ['ankleN', 'ankleF'] });
  const front = hN[0] > hF[0] ? hN : hF;
  cv.line(front, [sx, G - 14], 3, C.limeDark);
  cv.line([J.handN[0], J.handN[1]], [J.handF[0], J.handF[1]], 3, C.limeDark);
  cv.line(J.handF[0] < J.handN[0] ? J.handF : J.handN, [100, G - 8], 3, C.limeDark);
  drawFigure(cv, J);
} };

A.kb_swing = { frames: 20, fps: 14, draw(cv, t) {
  ground(cv, null);
  const keys = [
    { t: 0, torso: 68, head: -25, legN: [26, -14], legF: [26, -14], armN: [-24, -28], armF: [-22, -26], contact: ['ankleN'], anchor: ['ankleN', 170] },
    { t: 0.5, torso: -4, head: 0, legN: [0, 0], legF: [0, 0], armN: [92, 94], armF: [90, 92], contact: ['ankleN'], anchor: ['ankleN', 170] },
  ];
  const J = solve(poseAt(keys, t));
  drawFigure(cv, J, { afterFar: () => {} });
  const h = J.handN; const d = dir(Math.atan2(J.handN[0] - J.elbowN[0], J.handN[1] - J.elbowN[1]) * 180 / Math.PI);
  cv.ring(add(h, d, 3), 6, 3, C.eq); cv.circle(add(h, d, 16), 12, C.lime); cv.ring(add(h, d, 16), 12, 2, C.limeDark);
} };

A.wall_ball = { frames: 26, fps: 14, draw(cv, t) {
  ground(cv, null);
  cv.rect(300, 10, 60, G - 10, [225, 225, 216]); cv.line([300, 10], [300, G], 3, C.eqLight);
  cv.rect(296, 40, 10, 16, C.lime, 2);
  const keys = [
    { t: 0, torso: 32, head: -12, legN: [82, -30], legF: [80, -32], armN: [28, 160], armF: [24, 156], contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 220] },
    { t: 0.24, torso: -2, head: -10, legN: [0, 0], legF: [0, 0], footN: 150, footF: 150, armN: [158, 162], armF: [154, 160], contact: ['toeN', 'toeF'], anchor: ['ankleN', 220] },
    { t: 0.5, torso: 0, head: -20, legN: [0, 0], legF: [0, 0], armN: [150, 160], armF: [146, 156], contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 220] },
    { t: 0.72, torso: 4, head: -6, legN: [8, -6], legF: [8, -6], armN: [30, 158], armF: [26, 154], contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 220] },
  ];
  const J = solve(poseAt(keys, t));
  const handC = (JJ) => [(JJ.handN[0] + JJ.handF[0]) / 2 + 10, (JJ.handN[1] + JJ.handF[1]) / 2 - 4];
  let bp = handC(J);
  if (t > 0.24 && t < 0.72) {
    const r = handC(solve(poseAt(keys, 0.24))), c = handC(solve(poseAt(keys, 0.72))), tg = [286, 48];
    if (t < 0.48) { const u = (t - 0.24) / 0.24, e = 1 - (1 - u) * (1 - u); bp = [lerp(r[0], tg[0], e), lerp(r[1], tg[1], e)]; }
    else { const u = (t - 0.48) / 0.24, e = u * u; bp = [lerp(tg[0], c[0], e), lerp(tg[1], c[1], e)]; }
  }
  drawFigure(cv, J, { beforeNearArm: () => ball(cv, bp, 14) });
} };

A.mb_slam = { frames: 26, fps: 14, draw(cv, t) {
  ground(cv, null);
  const keys = [
    { t: 0, torso: -4, head: -8, legN: [0, 0], legF: [0, 0], footN: 140, footF: 140, armN: [176, 178], armF: [172, 176], contact: ['toeN', 'toeF'], anchor: ['ankleN', 160] },
    { t: 0.26, torso: 62, head: -20, legN: [50, -28], legF: [48, -30], armN: [70, 58], armF: [66, 54], contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 160] },
    { t: 0.5, torso: 50, head: -22, legN: [78, -34], legF: [76, -36], armN: [16, 8], armF: [12, 4], contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 160] },
    { t: 0.76, torso: 4, head: 0, legN: [4, -4], legF: [4, -4], armN: [24, 150], armF: [20, 146], contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 160] },
  ];
  const J = solve(poseAt(keys, t));
  const hc = (JJ) => [(JJ.handN[0] + JJ.handF[0]) / 2 + 6, (JJ.handN[1] + JJ.handF[1]) / 2 + 8];
  let bp = hc(J);
  const pick = hc(solve(poseAt(keys, 0.5))); const gp = [pick[0], G - 14];
  if (t >= 0.26 && t < 0.5) {
    const rel = hc(solve(poseAt(keys, 0.26)));
    if (t < 0.32) { const u = (t - 0.26) / 0.06; bp = [lerp(rel[0], gp[0], u), lerp(rel[1], gp[1], u * u)]; }
    else { const u = (t - 0.32) / 0.18; bp = [gp[0], gp[1] - 10 * Math.abs(Math.sin(u * Math.PI)) * (1 - u)]; }
  }
  if (t >= 0.3 && t < 0.36) for (let i = 0; i < 3; i++) cv.line([gp[0] - 26 + i * 4, G - 4 - i * 6], [gp[0] - 36 + i * 2, G - 10 - i * 8], 2.5, C.lime);
  drawFigure(cv, J, { beforeNearArm: () => ball(cv, bp, 14) });
} };

A.rot_throw = { frames: 26, fps: 14, front: true, draw(cv, t) {
  ground(cv, null);
  cv.rect(330, 10, 30, G - 10, [225, 225, 216]); cv.line([330, 10], [330, G], 3, C.eqLight);
  const keys = [
    { t: 0, torso: -14, head: 10, legN: [16, 4], legF: [-22, -12], armN: [-40, -70], armF: [-60, -80], contact: ['ankleN', 'ankleF'], anchor: ['ankleF', 120] },
    { t: 0.3, torso: 10, head: -6, legN: [20, 10], legF: [-14, -2], armN: [86, 88], armF: [80, 86], contact: ['ankleN', 'ankleF'], anchor: ['ankleF', 120] },
    { t: 0.66, torso: 4, head: 0, legN: [18, 6], legF: [-18, -6], armN: [70, 76], armF: [64, 72], contact: ['ankleN', 'ankleF'], anchor: ['ankleF', 120] },
  ];
  const J = solve(poseAt(keys, t));
  const hc = (JJ) => [(JJ.handN[0] + JJ.handF[0]) / 2 + 4, (JJ.handN[1] + JJ.handF[1]) / 2 + 2];
  let bp = hc(J);
  if (t > 0.3 && t < 0.66) {
    const r = hc(solve(poseAt(keys, 0.3))), c = hc(solve(poseAt(keys, 0.66))), w = [314, 130];
    if (t < 0.45) { const u = (t - 0.3) / 0.15; bp = [lerp(r[0], w[0], u), lerp(r[1], w[1], u)]; }
    else { const u = (t - 0.45) / 0.21; bp = [lerp(w[0], c[0], u), lerp(w[1], c[1], u) - 14 * Math.sin(u * Math.PI)]; }
  }
  // rotation hint arrow
  cv.ring([J.hip[0], J.hip[1] - 30], 34, 0, C.bg);
  drawFigure(cv, J, { front: true, beforeNearArm: () => ball(cv, bp, 14) });
  if (t > 0.42 && t < 0.5) for (let i = 0; i < 3; i++) cv.line([322, 116 + i * 12], [328, 114 + i * 12], 2.5, C.lime);
} };

A.box_jump = { frames: 34, fps: 16, loop: false, ground: 292, draw(cv, t) {
  ground(cv, null);
  const bx = 226, bt = G - 56;
  cv.rect(bx, bt, 96, 56, C.eq, 4); cv.rect(bx + 6, bt + 6, 84, 4, C.lime, 2);
  const keys = [
    { t: 0, torso: 2, legN: [0, 0], legF: [0, 0], armN: [4, 6], armF: [0, 2], contact: ['ankleN'], anchor: ['ankleN', 140] },
    { t: 0.16, torso: 44, head: -20, legN: [50, -26], legF: [48, -28], armN: [-62, -58], armF: [-66, -62], contact: ['ankleN'], anchor: ['ankleN', 140] },
    { t: 0.3, torso: 14, head: -10, legN: [-8, -12], legF: [-10, -14], footN: 150, footF: 150, armN: [150, 160], armF: [146, 156], contact: ['toeN'], anchor: ['toeN', 154] },
    { t: 0.44, hip: [228, 120], torso: 30, head: -16, legN: [100, 10], legF: [96, 6], armN: [100, 110], armF: [96, 106] },
    { t: 0.58, torso: 34, head: -14, legN: [74, -28], legF: [72, -30], armN: [80, 96], armF: [76, 92], contact: ['ankleN'], gy: bt, anchor: ['ankleN', 270] },
    { t: 0.8, torso: 2, legN: [0, 0], legF: [0, 0], armN: [4, 6], armF: [0, 2], contact: ['ankleN'], gy: bt, anchor: ['ankleN', 270] },
    { t: 0.999, torso: 2, legN: [0, 0], legF: [0, 0], armN: [4, 6], armF: [0, 2], contact: ['ankleN'], gy: bt, anchor: ['ankleN', 270] },
  ];
  drawFigure(cv, solve(poseAt(keys, t, false)));
} };

A.broad_jump = { frames: 34, fps: 16, loop: false, draw(cv, t) {
  ground(cv, null);
  cv.line([92, G + 1], [92, G + 14], 3, C.lime); cv.line([262, G + 1], [262, G + 14], 3, C.eqLight);
  const keys = [
    { t: 0, torso: 2, legN: [0, 0], legF: [0, 0], armN: [4, 6], armF: [0, 2], contact: ['ankleN'], anchor: ['ankleN', 78] },
    { t: 0.18, torso: 50, head: -22, legN: [55, -26], legF: [53, -28], armN: [-70, -62], armF: [-74, -66], contact: ['ankleN'], anchor: ['ankleN', 78] },
    { t: 0.32, torso: 40, head: -16, legN: [-20, -24], legF: [-22, -26], footN: 150, footF: 150, armN: [140, 150], armF: [136, 146], contact: ['toeN'], anchor: ['toeN', 96] },
    { t: 0.46, hip: [190, 118], torso: 34, head: -14, legN: [70, 0], legF: [66, -4], armN: [100, 110], armF: [96, 106] },
    { t: 0.6, torso: 46, head: -16, legN: [70, -26], legF: [68, -28], armN: [70, 80], armF: [66, 76], contact: ['ankleN'], anchor: ['ankleN', 250] },
    { t: 0.82, torso: 2, legN: [0, 0], legF: [0, 0], armN: [4, 6], armF: [0, 2], contact: ['ankleN'], anchor: ['ankleN', 250] },
    { t: 0.999, torso: 2, legN: [0, 0], legF: [0, 0], armN: [4, 6], armF: [0, 2], contact: ['ankleN'], anchor: ['ankleN', 250] },
  ];
  drawFigure(cv, solve(poseAt(keys, t, false)));
} };

A.bbj = { frames: 52, fps: 16, loop: false, draw(cv, t) {
  ground(cv, null);
  const stand = { torso: 2, legN: [0, 0], legF: [0, 0], armN: [4, 6], armF: [0, 2] };
  const plank = { torso: 64, head: -50, legN: [-64, -64], legF: [-62, -62], armN: [0, 0], armF: [-2, -2], footN: 20, footF: 20, contact: ['handN', 'toeN'], anchor: ['handN', 150] };
  const keys = [
    Object.assign({ t: 0, contact: ['ankleN'], anchor: ['ankleN', 60] }, stand),
    { t: 0.1, torso: 80, head: -50, legN: [86, -36], legF: [84, -38], armN: [2, 0], armF: [0, -2], contact: ['ankleN', 'handN'], anchor: ['handN', 150] },
    Object.assign({ t: 0.2 }, plank),
    { t: 0.3, torso: 90, head: -70, legN: [-90, -90], legF: [-88, -88], armN: [205, 2], armF: [202, 0], footN: 10, footF: 10, contact: ['handN', 'toeN', 'neck'], anchor: ['handN', 150] },
    Object.assign({ t: 0.4 }, plank),
    { t: 0.5, torso: 74, head: -46, legN: [92, -36], legF: [90, -38], armN: [2, 0], armF: [0, -2], contact: ['ankleN', 'handN'], anchor: ['handN', 150] },
    { t: 0.58, torso: 52, head: -24, legN: [62, -30], legF: [60, -32], armN: [-66, -60], armF: [-70, -64], contact: ['ankleN'], anchor: ['ankleN', 128] },
    { t: 0.68, hip: [215, 128], torso: 36, head: -16, legN: [66, 0], legF: [62, -4], armN: [104, 112], armF: [100, 108] },
    { t: 0.78, torso: 46, head: -16, legN: [70, -26], legF: [68, -28], armN: [70, 80], armF: [66, 76], contact: ['ankleN'], anchor: ['ankleN', 262] },
    Object.assign({ t: 0.9, contact: ['ankleN'], anchor: ['ankleN', 262] }, stand),
    Object.assign({ t: 0.999, contact: ['ankleN'], anchor: ['ankleN', 262] }, stand),
  ];
  drawFigure(cv, solve(poseAt(keys, t, false)));
  cv.line([60, G + 6], [262, G + 6], 2, C.lime, 0.6);
} };

A.sandbag_lunge = { frames: 40, fps: 14, loop: false, draw(cv, t) {
  ground(cv, null);
  const arms = { armN: [28, 172], armF: [24, 168] };
  const stand = (x) => Object.assign({ legN: [0, 0], legF: [0, 0], torso: 3, contact: ['ankleN'], anchor: ['ankleN', x] }, arms);
  const lungeN = (x) => Object.assign({ legN: [72, 2], legF: [-22, -84], footF: -10, torso: 3, contact: ['ankleN', 'kneeF'], anchor: ['ankleN', x] }, arms);
  const lungeF = (x) => Object.assign({ legF: [72, 2], legN: [-22, -84], footN: -10, torso: 3, contact: ['ankleF', 'kneeN'], anchor: ['ankleF', x] }, arms);
  const keys = [
    Object.assign({ t: 0 }, stand(64)),
    Object.assign({ t: 0.22 }, lungeN(178)),
    Object.assign({ t: 0.44 }, stand(178)),
    Object.assign({ t: 0.66 }, lungeF(292)),
    Object.assign({ t: 0.88 }, stand(292)),
    Object.assign({ t: 0.999 }, stand(292)),
  ];
  const J = solve(poseAt(keys, t, false));
  drawFigure(cv, J, { beforeNearArm: () => {
    const c = add(J.sh, [Math.sin(rad(J._p.torso)), -Math.cos(rad(J._p.torso))], 2);
    cv.capsule([c[0] - 14, c[1] + 2], [c[0] + 8, c[1] - 1], 11, C.lime); cv.capsule([c[0] - 14, c[1] + 2], [c[0] + 8, c[1] - 1], 4, C.limeDark, 0.5);
  } });
} };

A.skierg = { frames: 22, fps: 13, draw(cv, t) {
  ground(cv, null);
  cv.rect(282, 20, 26, G - 20, C.eq, 6); cv.rect(272, G - 8, 50, 8, C.near, 3); cv.circle([284, 42], 8, C.lime);
  const keys = [
    { t: 0, torso: 4, head: -8, legN: [0, 0], legF: [0, 0], footN: 120, footF: 120, armN: { ik: [262, 58] }, armF: { ik: [258, 62] }, contact: ['toeN'], anchor: ['ankleN', 200] },
    { t: 0.3, torso: 40, head: -18, legN: [26, -16], legF: [24, -18], armN: { ik: [250, 150] }, armF: { ik: [246, 152] }, contact: ['ankleN'], anchor: ['ankleN', 200] },
    { t: 0.48, torso: 54, head: -26, legN: [30, -20], legF: [28, -22], armN: { ik: [205, 200] }, armF: { ik: [200, 200] }, contact: ['ankleN'], anchor: ['ankleN', 200] },
  ];
  const J = solve(poseAt(keys, t));
  cv.line([280, 42], J.handF, 2, C.eqLight);
  drawFigure(cv, J);
  cv.line([280, 42], J.handN, 2.4, C.near);
  cv.rect(J.handN[0] - 4, J.handN[1] - 9, 8, 18, C.lime, 3);
} };

A.row = { frames: 24, fps: 12, draw(cv, t) {
  ground(cv, null);
  cv.rect(40, 230, 250, 8, C.eq, 3); cv.rect(40, 236, 8, 16, C.eq, 2);
  cv.circle([310, 214], 30, C.eq); cv.circle([310, 214], 16, C.lime); cv.rect(282, 236, 50, 16, C.eq, 3);
  cv.rect(244, 206, 12, 28, C.near, 3);
  const foot = [250, 224];
  const keys = [
    { t: 0, hip: [196, 218], torso: 28, head: -20, legN: { ik: foot, s: -1 }, legF: { ik: [foot[0] - 2, foot[1]], s: -1 }, footN: 120, footF: 120, armN: { ik: [284, 214] }, armF: { ik: [282, 216] } },
    { t: 0.2, hip: [160, 218], torso: 24, head: -18, legN: { ik: foot, s: -1 }, legF: { ik: [foot[0] - 2, foot[1]], s: -1 }, footN: 120, footF: 120, armN: { ik: [252, 200] }, armF: { ik: [250, 202] } },
    { t: 0.36, hip: [148, 218], torso: -24, head: 4, legN: { ik: foot, s: -1 }, legF: { ik: [foot[0] - 2, foot[1]], s: -1 }, footN: 110, footF: 110, armN: { ik: [152, 186], s: -1 }, armF: { ik: [150, 188], s: -1 } },
    { t: 0.52, hip: [148, 218], torso: -22, head: 2, legN: { ik: foot, s: -1 }, legF: { ik: [foot[0] - 2, foot[1]], s: -1 }, footN: 110, footF: 110, armN: { ik: [210, 200] }, armF: { ik: [208, 202] } },
    { t: 0.7, hip: [154, 218], torso: 26, head: -16, legN: { ik: foot, s: -1 }, legF: { ik: [foot[0] - 2, foot[1]], s: -1 }, footN: 115, footF: 115, armN: { ik: [246, 212] }, armF: { ik: [244, 214] } },
  ];
  const J = solve(poseAt(keys, t));
  cv.rect(J.hip[0] - 18, 222, 36, 8, C.lime, 3);
  cv.line([304, 210], J.handN, 2.2, C.near);
  drawFigure(cv, J);
  cv.rect(J.handN[0] - 3, J.handN[1] - 8, 6, 16, C.lime, 2);
} };

A.face_pull = { frames: 20, fps: 12, draw(cv, t) {
  ground(cv, null);
  cv.rect(320, 30, 22, G - 30, C.eq, 4); cv.circle([318, 78], 7, C.lime);
  const keys = [
    { t: 0, torso: -6, legN: [10, 0], legF: [-12, -6], armN: { ik: [262, 86] }, armF: { ik: [258, 88] }, contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 186] },
    { t: 0.45, torso: -8, legN: [10, 0], legF: [-12, -6], armN: { ik: [182, 64], s: -1 }, armF: { ik: [176, 66], s: -1 }, contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 186] },
    { t: 0.6, torso: -8, legN: [10, 0], legF: [-12, -6], armN: { ik: [182, 64], s: -1 }, armF: { ik: [176, 66], s: -1 }, contact: ['ankleN', 'ankleF'], anchor: ['ankleN', 186] },
  ];
  const p = poseAt(keys, t); const J = solve(p);
  cv.line([316, 78], J.handF, 2, C.eqLight);
  drawFigure(cv, J);
  cv.line([316, 78], J.handN, 2.4, C.near); cv.circle(J.handN, 5, C.lime);
} };

A.hanging_leg_raise = { frames: 22, fps: 12, draw(cv, t) {
  cv.line([90, 28], [270, 28], 8, C.eq); cv.rect(84, 16, 10, 284, C.eqLight, 3); cv.rect(266, 16, 10, 284, C.eqLight, 3);
  const keys = [
    { t: 0, torso: 0, legN: [2, 2], legF: [0, 0], footN: 100, footF: 100, armN: [180, 180], armF: [178, 178], anchor: ['handN', 180, 32] },
    { t: 0.45, torso: -12, legN: [92, 92], legF: [90, 90], footN: 170, footF: 170, armN: [184, 184], armF: [182, 182], anchor: ['handN', 180, 32] },
    { t: 0.58, torso: -12, legN: [92, 92], legF: [90, 90], footN: 170, footF: 170, armN: [184, 184], armF: [182, 182], anchor: ['handN', 180, 32] },
  ];
  drawFigure(cv, solve(poseAt(keys, t)));
} };

A.mobility = { frames: 24, fps: 10, draw(cv, t) {
  ground(cv, null);
  const base = { legN: [78, 0], legF: [-30, -92], footF: -16, contact: ['ankleN', 'kneeF'], anchor: ['ankleN', 230] };
  const keys = [
    Object.assign({ t: 0, torso: 6, armN: [40, 20], armF: [36, 16] }, base),
    Object.assign({ t: 0.5, torso: -10, head: -6, armN: [176, 182], armF: [172, 178] }, base, { legN: [72, -6] }),
  ];
  drawFigure(cv, solve(poseAt(keys, t)));
} };

/* Front-view lateral shuffle */
A.lateral_shuffle = { frames: 36, fps: 14, front: true, draw(cv, t) {
  ground(cv, null);
  const cone = (x) => { cv.rect(x - 10, G - 4, 20, 4, C.limeDark, 1); cv.sdf(x - 10, G - 26, x + 10, G - 2, (px, py) => { const k = (py - (G - 26)) / 24; return Math.abs(px - x) - (3 + 7 * k); }, C.lime); };
  cone(40); cone(320);
  const dirn = t < 0.5 ? 1 : -1; const u = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const x = 70 + 220 * (t < 0.5 ? ease(u) : 1 - ease(u));
  const step = Math.sin(u * Math.PI * 8); const w = 14 + 8 * Math.abs(step);
  const J = solve({ hip: [x, 150], torso: 0, legN: [w + 6 * dirn, w * 0.4], legF: [-(w - 6 * dirn), -w * 0.4], footN: 90, footF: -90, armN: [34, 70], armF: [-34, -70], contact: ['ankleN', 'ankleF'], gy: G - 2 + Math.abs(step) * 0 });
  // athletic stance: lower hip
  for (const k in J) if (k[0] !== '_' && !/ankle|toe/.test(k)) J[k] = [J[k][0], J[k][1] + 16 - (/knee/.test(k) ? 8 : 0)];
  drawFigure(cv, J, { front: true });
  frontArrow(cv, dirn > 0 ? x + 30 : x - 30, 40, 40 * dirn);
} };

/* Top-down agility ladder */
A.agility_ladder = { frames: 32, fps: 12, draw(cv, t) {
  cv.clear([236, 238, 230]);
  const sq = 56, off = -(t * sq * 4), base = 200;
  cv.line([0, 112], [W, 112], 5, C.eq); cv.line([0, 192], [W, 192], 5, C.eq);
  for (let i = -4; i < 10; i++) { const x = base - sq / 2 + i * sq + (off % sq); cv.line([x, 112], [x, 192], 5, C.eq); }
  const posFor = (idx) => { const sqi = Math.floor(idx / 2), isR = ((idx % 2) + 2) % 2 === 0; return [base + sqi * sq + off + (isR ? 6 : -6), isR ? 168 : 136]; };
  const foot = (p, lift, isR) => {
    cv.ellipse([p[0] + 2, p[1] + 3], 15, 8, [200, 202, 194]);
    cv.ellipse([p[0], p[1] - lift], 15 + lift * 0.3, 8 + lift * 0.15, isR ? C.near : C.eq);
    cv.ellipse([p[0] + 9, p[1] - lift], 4, 4, C.lime);
  };
  const steps = 8, k = t * steps, n = Math.floor(k), f = k - n;
  for (let i = n - 7; i < n - 1; i++) cv.circle(posFor(i), 3, C.limeDark, 0.45);
  foot(posFor(n - 1), 0, ((n - 1) % 2 + 2) % 2 === 0);
  const from = posFor(n - 2), to = posFor(n), e = ease(f);
  foot([lerp(from[0], to[0], e), lerp(from[1], to[1], e)], 7 * Math.sin(Math.PI * f), n % 2 === 0);
  frontArrow(cv, 150, 240, 60);
} };

/* Top-down 5-10-5 cone drill */
A.cone_drill = { frames: 40, fps: 12, draw(cv, t) {
  cv.clear([236, 238, 230]);
  const y = 150, xs = [70, 180, 290];
  for (const x of xs) cv.line([x, y - 60], [x, y + 60], 2, C.eqLight);
  for (const x of xs) { cv.circle([x, y - 64], 9, C.lime); cv.ring([x, y - 64], 9, 2, C.limeDark); }
  // path: center -> right -> left -> center
  const seg = [[180, 290, 0.25], [290, 70, 0.5], [70, 180, 0.25]];
  let acc = 0, x = 180, tt = t / 0.92;
  if (tt >= 1) x = 180; else for (const [a, b, d] of seg) { if (tt <= acc + d) { x = lerp(a, b, ease((tt - acc) / d)); break; } acc += d; }
  for (let i = 1; i < 10; i++) {
    const tp = Math.max(0, t - i * 0.012) / 0.92; let xp = 180, ac = 0;
    if (tp < 1) for (const [a, b, d] of seg) { if (tp <= ac + d) { xp = lerp(a, b, ease((tp - ac) / d)); break; } ac += d; }
    cv.circle([xp, y], 12 - i, C.lime, 0.5 - i * 0.04);
  }
  cv.circle([x, y], 15, C.near); cv.circle([x, y], 6, C.lime);
  cv.line([180, y + 70], [180, y + 90], 3, C.near);
} };

/* ---------- render ---------- */
function render(id, outDir) {
  const a = A[id]; const cv = new Canvas(); G = a.ground || 252;
  const frames = [];
  for (let i = 0; i < a.frames; i++) {
    const t = i / a.frames; cv.clear(C.bg); a.draw(cv, t); frames.push(cv.bytes());
  }
  const raw = Buffer.concat(frames);
  const out = path.join(outDir, `${id}.gif`);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(a.fps), '-i', '-',
    '-filter_complex', '[0:v]split[a][b];[a]palettegen=max_colors=32:reserve_transparent=0:stats_mode=full[p];[b][p]paletteuse=dither=none', '-loop', '0', out], { input: raw });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  return { id, out, bytes: fs.statSync(out).size };
}

if (require.main === module) {
  const outDir = process.argv[2] || path.join(__dirname, '..', 'media', 'gif');
  fs.mkdirSync(outDir, { recursive: true });
  const only = process.argv[3];
  for (const id of Object.keys(A)) { if (only && id !== only) continue; const r = render(id, outDir); console.log(r.id.padEnd(20), (r.bytes / 1024).toFixed(1) + ' KB'); }
}
module.exports = { A, render };
