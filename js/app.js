import { db, uid } from './db.js';
import { EXERCISES, CATEGORIES, TRACK_FIELDS } from './exercises.js';
import { getSession, getWeek, sessionItems, plannedSets, PHASES, phaseOf, isDeload, TOTAL_WEEKS, DAY_NAMES, DAY_SHORT, TYPE_LABEL, STATIONS } from './plan.js';
import { programState, dateOfSession, prettyDate, prettyRange, formatInTz, weekStartISO, addDaysISO, parseISODate } from './tz.js';
import { lineChart, barChart } from './charts.js';

/* =========================================================
   Constants
   ========================================================= */
// HYROX standard loads (men's divisions). Verify against the current official rulebook for your
// event — they can change between seasons. Every value is editable in Settings.
export const CATEGORY_LOADS = {
  men_open: { label: 'Men Open', sledPush: 152, sledPull: 103, farmers: 24, sandbag: 20, wallBall: 6, wbTarget: '3.0 m' },
  men_pro: { label: 'Men Pro', sledPush: 202, sledPull: 153, farmers: 32, sandbag: 30, wallBall: 9, wbTarget: '3.0 m' },
  doubles_men: { label: 'Men Doubles', sledPush: 152, sledPull: 103, farmers: 24, sandbag: 20, wallBall: 6, wbTarget: '3.0 m', note: 'Doubles: you run every 1 km together and split station work with your partner.' },
};
const LOAD_KEYS = { sledPush: 'Sled push (total incl. sled)', sledPull: 'Sled pull (total incl. sled)', farmers: 'Farmer’s carry (per kettlebell)', sandbag: 'Sandbag', wallBall: 'Wall ball' };
const DB_EXERCISES = new Set(['incline_db_press', 'lateral_raise', 'hammer_curl', 'bulgarian_split_squat', 'chest_supported_row', 'kb_swing']);
const LOWER = new Set(['back_squat', 'front_squat', 'rdl', 'deadlift']);
const KEY_LIFTS = ['bench_press', 'incline_db_press', 'seated_shoulder_press', 'pull_up', 'chest_supported_row', 'back_squat', 'front_squat', 'rdl', 'bulgarian_split_squat'];

const DEFAULT_SETTINGS = {
  category: null, startWeight: null, startBfLow: null, startBfHigh: null, targetBf: null, heightCm: null,
  startISO: '2026-12-21', raceISO: '2027-04-18', tz: 'America/Monterrey',
  weekMode: 'auto', manualWeek: 1, units: { weight: 'kg', distance: 'km' },
  notifications: false, theme: 'dark', exerciseWeights: {}, customLoads: {},
  baseline: { fiveK: null, tenK: null, weeklyKm: null, experience: '' }, simNow: null,
};

/* =========================================================
   State
   ========================================================= */
const S = {
  settings: structuredClone(DEFAULT_SETTINGS), logs: new Map(), runs: [], body: [],
  tab: 'today', planWeek: null, progressTab: 'body', strengthEx: 'bench_press', libCat: 'All', libQ: '',
  prog: null, overlay: null, rest: null, simBase: null, lastWeekSeen: null,
};
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
const round = (v, step) => Math.round(v / step) * step;

/* ---------- time ---------- */
function now() {
  const sim = new URLSearchParams(location.search).get('now') || S.settings.simNow;
  if (sim) {
    if (!S.simBase || S.simBase.iso !== sim) S.simBase = { iso: sim, real: Date.now(), t: new Date(sim).getTime() };
    if (isFinite(S.simBase.t)) return new Date(S.simBase.t + (Date.now() - S.simBase.real));
  }
  return new Date();
}
const isSimulated = () => !!(new URLSearchParams(location.search).get('now') || S.settings.simNow);
function refreshProg() {
  const st = S.settings;
  S.prog = programState(now(), { startISO: st.startISO, raceISO: st.raceISO, tz: st.tz, totalWeeks: TOTAL_WEEKS, manualWeek: st.weekMode === 'manual' ? Number(st.manualWeek) : null });
  return S.prog;
}
const fmtClock = (sec) => { sec = Math.max(0, Math.round(sec)); const hh = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; return hh ? `${hh}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };
function parseClock(str) {
  if (str == null || str === '') return null; str = String(str).trim().replace(',', '.');
  if (/^\d+$/.test(str)) { if (str.length <= 2) return Number(str) * 60; const s = Number(str.slice(-2)), m = Number(str.slice(0, -2)); return s < 60 ? m * 60 + s : null; }
  const parts = str.split(/[:.]/).map(Number); if (parts.some((x) => !isFinite(x))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}
const minutesLabel = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim() : `${m} min`);

/* ---------- units ---------- */
const LB = 2.20462, MI = 0.621371;
const wU = () => S.settings.units.weight, dU = () => S.settings.units.distance;
const bfStartTxt = (st) => (st.startBfLow != null && st.startBfHigh != null ? `${st.startBfLow}–${st.startBfHigh}` : st.startBfLow ?? st.startBfHigh ?? null);
const toW = (kg) => (kg == null ? null : wU() === 'lb' ? Math.round(kg * LB * 10) / 10 : Math.round(kg * 10) / 10);
const fromW = (v) => (v == null ? null : wU() === 'lb' ? v / LB : v);
const toD = (km) => (km == null ? null : dU() === 'mi' ? Math.round(km * MI * 100) / 100 : Math.round(km * 100) / 100);
const fromD = (v) => (v == null ? null : dU() === 'mi' ? v / MI : v);
const paceLabel = (secPerKm) => (secPerKm ? `${fmtClock(dU() === 'mi' ? secPerKm / MI : secPerKm)} /${dU()}` : '—');
const wLabel = (kg, digits = 1) => (kg == null ? '—' : `${(Math.round(toW(kg) * 10 ** digits) / 10 ** digits)} ${wU()}`);

/* =========================================================
   Persistence
   ========================================================= */
async function load() {
  const saved = await db.kvGet('settings');
  if (saved) S.settings = { ...structuredClone(DEFAULT_SETTINGS), ...saved, units: { ...DEFAULT_SETTINGS.units, ...(saved.units || {}) }, baseline: { ...DEFAULT_SETTINGS.baseline, ...(saved.baseline || {}) } };
  S.lastWeekSeen = await db.kvGet('lastWeekSeen');
  const [w, r, b] = await Promise.all([db.all('workouts'), db.all('runs'), db.all('body')]);
  S.logs = new Map(w.map((x) => [x.id, x])); S.runs = r.sort((a, b2) => (a.date < b2.date ? 1 : -1)); S.body = b.sort((a, b2) => (a.date < b2.date ? -1 : 1));
}
async function saveSettings() { await db.kvSet('settings', S.settings); applyTheme(); }
let saveTimers = {};
function saveLog(log, immediate = false) {
  log.updatedAt = new Date().toISOString(); S.logs.set(log.id, log);
  clearTimeout(saveTimers[log.id]);
  const go = () => db.put('workouts', log).catch((e) => toast('Could not save workout', e.message));
  if (immediate) return go(); saveTimers[log.id] = setTimeout(go, 250);
}

/* =========================================================
   UI helpers
   ========================================================= */
let toastT;
function toast(msg, sub = '', ms = 3200) {
  const t = $('#toast'); t.innerHTML = `${h(msg)}${sub ? `<small>${h(sub)}</small>` : ''}`; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
function sheet(html, { onMount } = {}) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(bg); onMount && onMount(bg.firstElementChild, close); return close;
}
function confirmDialog({ title, body, ok = 'Confirm', danger = false, typeToConfirm = null }) {
  return new Promise((resolve) => {
    let done = false;
    const close = sheet(`<h2 style="margin-top:4px">${h(title)}</h2><p class="muted">${body}</p>
      ${typeToConfirm ? `<label class="f"><span>Type ${h(typeToConfirm)} to confirm</span><input class="in" id="cf-type" autocomplete="off" autocapitalize="characters"></label><div class="spacer"></div>` : ''}
      <div class="grid2"><button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cf-ok">${h(ok)}</button></div>`, {
      onMount: (el, cl) => {
        $('#cf-ok', el).onclick = () => {
          if (typeToConfirm && $('#cf-type', el).value.trim().toUpperCase() !== typeToConfirm) { toast(`Type ${typeToConfirm} to confirm`); return; }
          done = true; cl(); resolve(true);
        };
        el.parentElement.addEventListener('click', (e) => { if (!done && (e.target === el.parentElement || e.target.closest('[data-close]'))) resolve(false); });
      },
    });
  });
}
function applyTheme() {
  const t = S.settings.theme === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : S.settings.theme;
  document.documentElement.dataset.theme = t;
  $('meta[name="theme-color"]').content = t === 'light' ? '#F4F4EF' : '#0E0F11';
}

/* =========================================================
   Domain helpers
   ========================================================= */
const logOf = (s) => S.logs.get(s.key);
function setsDone(log) { if (!log) return 0; let n = 0; for (const k in log.items) n += log.items[k].sets.filter((x) => x && x.done).length; return n; }
function completion(s, log = logOf(s)) {
  if (!log) return 0; const planned = plannedSets(s); if (!planned) return log.status === 'done' ? 100 : 0;
  let n = 0; for (const it of sessionItems(s)) if (!it.optional) n += (log.items[it.key]?.sets || []).filter((x) => x && x.done).length;
  return clamp(Math.round((n / planned) * 100), 0, 100);
}
const sessionStatus = (s) => { const l = logOf(s); return !l ? 'planned' : l.status === 'done' ? 'done' : 'active'; };
const sessionDate = (s) => dateOfSession(S.settings.startISO, s.week, s.day);
const programWeekOfDate = (iso) => { const a = parseISODate(S.settings.startISO), b = parseISODate(iso); const d = Math.floor((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000); return d < 0 ? 0 : Math.floor(d / 7) + 1; };
const durationLabel = (s) => (s.minutesLow ? `${minutesLabel(s.minutesLow)}–${minutesLabel(s.minutesHigh)}` : s.minutes ? minutesLabel(s.minutes) : 'Recovery');

function stationLoad(spec) {
  if (!spec || typeof spec !== 'object' || !spec.station) return null;
  const cat = S.settings.category; const key = spec.station;
  if (!cat) return { missing: true, text: `${Math.round(spec.pct * 100)}% of race load — select your HYROX category in Settings to see kg.` };
  const base = { ...CATEGORY_LOADS[cat], ...(S.settings.customLoads[cat] || {}) };
  const kg = base[key]; const pct = spec.pct ?? 1;
  if (key === 'wallBall') return { kg, text: `${wLabel(kg, 0)} ball · ${base.wbTarget} target` };
  const step = key === 'farmers' ? 2 : 5; const v = pct >= 1 ? kg : round(kg * pct, step);
  const pctTxt = pct >= 1 ? 'race load' : `~${Math.round(pct * 100)}% of race load`;
  if (key === 'farmers') return { kg: v, text: `2 × ${wLabel(v, 0)} (${pctTxt})` };
  return { kg: v, text: `${wLabel(v, 0)}${key.startsWith('sled') ? ' total incl. sled' : ''} (${pctTxt})` };
}

/** History of completed sets for an exercise, newest first: [{date, sets:[...]}] */
function exerciseHistory(exId, excludeKey = null) {
  const out = [];
  for (const log of S.logs.values()) {
    if (log.id === excludeKey) continue;
    const s = getSession(log.week, log.day);
    for (const it of sessionItems(s)) if (it.ex === exId) {
      const sets = (log.items[it.key]?.sets || []).filter((x) => x && x.done);
      if (sets.length) out.push({ date: log.date, finishedAt: log.finishedAt || log.updatedAt, week: log.week, reps: it.reps, sets });
    }
  }
  return out.sort((a, b) => ((a.finishedAt || a.date) < (b.finishedAt || b.date) ? 1 : -1));
}
const repRange = (r) => { const m = String(r || '').match(/(\d+)(?:\s*[–-]\s*(\d+))?/); return m ? [Number(m[1]), Number(m[2] || m[1])] : [null, null]; };
const e1rm = (kg, reps) => (kg && reps ? kg * (1 + reps / 30) : null);
function suggestLoad(it, week, excludeKey = S.overlay?.key) {
  const ex = it.ex, step = DB_EXERCISES.has(ex) ? 2 : 2.5;
  const [lo, hi] = repRange(it.reps); const rpe = typeof it.rpe === 'number' ? it.rpe : 7.5; const rir = Math.max(0, 10 - rpe);
  const hist = exerciseHistory(ex, excludeKey).filter((x) => x.sets.some((s) => s.kg));
  const manual = num(S.settings.exerciseWeights[ex]);
  if (!hist.length) {
    if (manual) return { kg: isDeload(week) ? round(manual * 0.85, step) : manual, why: isDeload(week) ? 'Deload: ~85% of your working weight from Settings.' : 'Your working weight from Settings.' };
    return { kg: null, why: `First time: choose a load you could lift for ~${(hi || 8) + Math.round(rir)} reps (effort ${it.rpe}).` };
  }
  const last = hist[0]; const withKg = last.sets.filter((s) => s.kg);
  const top = Math.max(...withKg.map((s) => s.kg)); const topSet = withKg.find((s) => s.kg === top);
  const [llo, lhi] = repRange(last.reps); const lastRpe = withKg.map((s) => s.rpe).filter(Boolean); const avgRpe = lastRpe.length ? lastRpe.reduce((a, b) => a + b, 0) / lastRpe.length : null;
  const inc = LOWER.has(ex) ? 5 : step;
  if (isDeload(week)) return { kg: round(top * 0.85, step), why: `Deload week: ~85% of your last top set (${wLabel(top)}).` };
  if (lo && llo && Math.abs((hi + lo) / 2 - (lhi + llo) / 2) > 2) {
    const est = e1rm(top, topSet.reps || llo); const kg = round(est / (1 + ((hi || lo) + rir) / 30), step);
    return { kg, why: `Rep target changed (${last.reps} → ${it.reps}). Estimated from your last top set ${wLabel(top)} × ${topSet.reps || '?'}.` };
  }
  const hitTop = withKg.every((s) => (s.reps || 0) >= (hi || 0));
  if (hitTop && (avgRpe == null || avgRpe <= rpe)) return { kg: top + inc, why: `Last time you hit ${hi} reps on all sets at ${wLabel(top)} → add ${wLabel(inc)}.` };
  if (avgRpe != null && avgRpe > rpe + 1) return { kg: Math.max(step, top - inc), why: `Last session averaged effort ${avgRpe.toFixed(1)} (target ${rpe}) → reduce slightly.` };
  return { kg: top, why: `Repeat ${wLabel(top)} and add reps toward ${hi}.` };
}

/* running baseline → pace targets */
function baselinePace() {
  const b = S.settings.baseline; const five = num(b.fiveK), ten = num(b.tenK);
  if (five) return { p5: five / 5, src: '5K' };
  if (ten) return { p5: (ten * Math.pow(0.5, 1.06)) / 5, src: '10K (Riegel estimate)' };
  return null;
}
function paceGuide(it) {
  const bp = baselinePace();
  const rpeTxt = { run_easy: 'Conversational effort (effort 3–4): full sentences possible.', run_intervals: `Hard but controlled (effort ${it.rpe || 8}): short phrases only; even splits.`, run_compromised: 'Goal race rhythm: controlled effort 7–8 — settle within 200 m.', strides: 'Fast and relaxed, ~90% speed.' }[it.ex];
  if (!bp) return { text: `${rpeTxt} Add a 5K or 10K time in Settings to get personal pace targets.`, missing: true };
  const p = bp.p5, f = (a, b) => `${paceLabel(p + a)} – ${paceLabel(p + b)}`;
  let t;
  if (it.ex === 'run_easy') t = `Easy: ${f(60, 90)}`;
  else if (it.ex === 'strides') t = 'Strides: by feel, ~90% speed';
  else if (it.ex === 'run_compromised') t = `HYROX run target: ${f(25, 45)}`;
  else { const d = it.desc || ''; t = /1\.5 km|threshold/.test(d) ? `Threshold: ${f(10, 15)}` : /1 km/.test(d) ? (/race pace/.test(d) ? `Race pace: ${f(25, 40)}` : `1 km reps: ${f(0, 5)}`) : /800|600|400/.test(d) ? `Reps: ${f(-10, -3)}` : `Fast reps: ${f(-5, 3)}`; }
  return { text: `${t} · from your ${bp.src} baseline (${rpeTxt.split(':')[0]})` };
}

function currentBody() {
  const last = [...S.body].reverse().find((x) => x.weight != null); const lastBf = [...S.body].reverse().find((x) => x.bf != null);
  return { weight: last ? last.weight : S.settings.startWeight, weightIsStart: !last, bf: lastBf ? lastBf.bf : null, date: last?.date };
}

/* =========================================================
   Router & render
   ========================================================= */
const VIEWS = { today: renderToday, plan: renderPlan, progress: renderProgress, library: renderLibrary, settings: renderSettings };
function go(tab) { S.tab = tab; render(); window.scrollTo(0, 0); }
function render() {
  refreshProg();
  $$('#tabbar button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === S.tab ? 'page' : 'false'));
  $('#view').innerHTML = VIEWS[S.tab]();
  let badge = $('.sim-badge'); if (isSimulated()) { if (!badge) { badge = document.createElement('div'); badge.className = 'sim-badge'; document.body.appendChild(badge); } badge.textContent = 'SIMULATED TIME'; } else badge?.remove();
}

/* ---------------- TODAY ---------------- */
function todaySession() {
  const p = S.prog;
  if (p.finished) return null;
  if (p.beforeStart) return { s: getSession(1, 0), mode: 'preview' };
  if (p.pendingActivation) return { s: getSession(p.calendarWeek, 0), mode: 'pending' };
  const w = clamp(p.activeWeek, 1, TOTAL_WEEKS);
  return { s: getSession(w, p.weekday), mode: 'today' };
}
function setupSteps() {
  const st = S.settings;
  return [
    { done: !!st.category, label: 'Choose your HYROX category', sub: 'Sets your sled, carry, sandbag and wall-ball weights' },
    { done: st.startWeight != null, label: 'Add your body weight', sub: 'Starts your progress chart' },
    { done: !!(st.baseline.fiveK || st.baseline.tenK), label: 'Add a 5K or 10K time', sub: 'Optional · gives you running pace targets' },
  ];
}
function renderToday() {
  const p = S.prog, st = S.settings; const ts = todaySession();
  const dateTxt = formatInTz(p.now, st.tz, { weekday: 'long', month: 'long', day: 'numeric' });
  const wk = p.beforeStart ? 0 : clamp(p.activeWeek, 1, TOTAL_WEEKS); const ph = wk ? phaseOf(wk) : null;
  let html = `<header class="top"><div><div class="eyebrow">${h(dateTxt)}</div><h1>${p.isRaceDay ? 'Race day!' : p.finished ? 'Program complete' : p.beforeStart ? 'Get ready' : `Week ${wk}`}</h1>
    ${ph ? `<div class="row" style="margin-top:6px"><span class="dot-phase" style="background:${ph.color}"></span><span class="muted small" style="font-weight:650">${h(ph.name)}</span></div>` : ''}</div>
    <div class="countdown" aria-label="Days to HYROX"><b>${Math.max(0, p.daysToRace)}</b><span class="muted small" style="font-weight:700;line-height:1.1">days to<br>race</span></div></header>`;

  const steps = setupSteps();
  if (!st.setupHidden && steps.slice(0, 2).some((x) => !x.done)) {
    html += `<section class="panel setup"><div class="row between"><b>Finish setting up</b><button class="link small" data-hide-setup>Hide</button></div>
      ${steps.map((x) => `<button class="setup-step ${x.done ? 'done' : ''}" data-go="settings"><span class="tick">${x.done ? icon('check') : ''}</span><span class="grow"><span class="t">${h(x.label)}</span><span class="s">${h(x.sub)}</span></span>${x.done ? '' : icon('chev', 'chev')}</button>`).join('')}</section>`;
  }
  if (p.nextActivation && (p.beforeStart || p.pendingActivation)) {
    const wkN = p.beforeStart ? 1 : p.calendarWeek;
    html += `<p class="note-line">${icon('plan')}<span>Week ${wkN} starts ${h(formatInTz(p.nextActivation, st.tz, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · in <span class="tnum" data-countdown="${p.nextActivation.getTime()}">${h(fmtCountdown(p.nextActivation))}</span></span></p>`;
  }

  if (p.finished) {
    html += `<div class="card hero"><div class="eyebrow muted">HYROX · ${h(prettyDate(st.raceISO, true))}</div><h2 style="margin:6px 0">17 weeks done.</h2><p class="muted">All your workouts, runs and measurements remain available in Progress and Plan. Export a backup from Settings to keep them safe.</p><button class="btn dark block" data-go="progress">See progress</button></div>`;
    return html;
  }
  const s = ts.s; const log = logOf(s); const pct = completion(s, log); const status = sessionStatus(s);
  const isRest = s.type === 'rest';
  const directStart = status === 'planned' && ts.mode === 'today';
  const btnLabel = status === 'done' ? 'See summary' : status === 'active' ? 'Continue workout' : ts.mode === 'preview' ? 'See Monday’s workout' : ts.mode === 'pending' ? 'See workout' : isRest ? 'Open recovery checklist' : 'Start workout';
  const meta = [durationLabel(s), s.optionalMin ? `+${s.optionalMin} min optional run` : null, `${sessionItems(s).length} exercises`].filter(Boolean).join(' · ');
  html += `<article class="card hero">
    <div class="row between"><span class="tag">${h(ts.mode === 'today' ? 'Today' : DAY_NAMES[s.day] + ' · Week ' + s.week)}</span>${status === 'done' ? '<span class="tag ok-dark">Done ✓</span>' : status === 'active' ? `<span class="muted small" style="font-weight:800">${pct}% done</span>` : ''}</div>
    <h2 style="margin:12px 0 6px;font-size:28px;line-height:1.1">${h(s.title)}</h2>
    <p class="muted" style="margin:0;font-weight:600">${h(meta)}</p>
    ${status === 'active' ? `<div class="bar" style="margin-top:14px"><i style="width:${pct}%"></i></div>` : ''}
    ${s.note ? `<p class="small" style="margin:12px 0 0;font-weight:600">${h(s.note)}</p>` : ''}
    <button class="btn dark big block" style="margin-top:16px" ${directStart ? `data-start-session="${s.key}"` : `data-open-session="${s.key}"`}>${icon(status === 'done' ? 'check' : 'play')}${h(btnLabel)}</button>
    ${directStart ? `<button class="link small block-link" data-open-session="${s.key}">Preview exercises first</button>` : ''}
  </article>`;

  const showW = p.beforeStart ? 1 : p.pendingActivation ? p.calendarWeek : wk;
  const ws = getWeek(showW); const trainDays = ws.filter((x) => x.type !== 'rest'); const doneN = trainDays.filter((x) => sessionStatus(x) === 'done').length;
  html += `<h2>This week <span class="muted small" style="font-weight:600">${doneN} of ${trainDays.length} done</span></h2>
    <div class="weekdots">${ws.map((x) => `<button data-open-session="${x.key}" class="${sessionStatus(x)} ${!p.beforeStart && x.week === wk && x.day === p.weekday ? 'today' : ''}" aria-label="${DAY_NAMES[x.day]} ${h(x.title)} ${sessionStatus(x)}">${DAY_SHORT[x.day]}<i></i></button>`).join('')}</div>
    <p class="hint" style="margin-top:8px">Tap a day to see its workout.</p>
    <div class="spacer"></div><button class="btn block" data-add-body>${icon('plus')}Log your weight</button>`;
  return html;
}
function fmtCountdown(date) {
  let s = Math.max(0, Math.round((date.getTime() - now().getTime()) / 1000)); const d = Math.floor(s / 86400); s %= 86400;
  const hh = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return d ? `${d}d ${hh}h ${m}m` : `${hh}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
}

/* ---------------- PLAN ---------------- */
function renderPlan() {
  const p = S.prog; const cur = p.beforeStart ? 1 : clamp(p.pendingActivation ? p.calendarWeek : p.activeWeek, 1, TOTAL_WEEKS);
  const w = S.planWeek || cur; const ph = phaseOf(w);
  const weekSessions = getWeek(w);
  const train = weekSessions.filter((x) => x.type !== 'rest'); const done = train.filter((x) => sessionStatus(x) === 'done').length;
  const totalMin = weekSessions.reduce((a, x) => a + (x.minutes || 0), 0);
  let html = `<header class="top"><div><div class="eyebrow">17 weeks</div><h1>Plan</h1></div></header>
    <div class="timeline" aria-hidden="true">${Array.from({ length: TOTAL_WEEKS }, (_, i) => `<i class="${i + 1 === w ? 'cur' : ''}" style="background:${phaseOf(i + 1).color}"></i>`).join('')}</div>
    <div class="chips" role="tablist" aria-label="Weeks">${Array.from({ length: TOTAL_WEEKS }, (_, i) => `<button class="chip ${i + 1 === w ? 'sel' : ''} ${i + 1 === cur && !p.beforeStart ? 'cur' : ''}" data-week="${i + 1}" role="tab" aria-selected="${i + 1 === w}">W${i + 1}${isDeload(i + 1) ? '<small>DL</small>' : ''}</button>`).join('')}</div>
    <div class="panel" style="margin-top:10px">
      <div class="row between"><div><div class="eyebrow">${h(prettyRange(S.settings.startISO, w))}</div><h3 style="font-size:20px;margin-top:4px">Week ${w} · ${h(ph.name)}</h3></div>
      ${w === cur && !p.beforeStart ? '<span class="tag accent">Current</span>' : w < cur && !p.beforeStart ? '<span class="tag ghost">Past</span>' : '<span class="tag ghost">Upcoming</span>'}</div>
      <p class="muted small" style="margin:8px 0 10px">${h(ph.goal)}</p>
      <div class="row between small"><span class="muted">${done}/${train.length} sessions done</span><span class="muted">~${Math.round(totalMin / 60 * 10) / 10} h planned</span></div>
      <div class="bar" style="margin-top:8px"><i style="width:${Math.round((done / train.length) * 100)}%"></i></div>
    </div>
    <div class="spacer"></div><div class="list">`;
  for (const s of weekSessions) {
    const st = sessionStatus(s); const pct = completion(s); const iso = sessionDate(s);
    const isToday = iso === p.todayISO;
    html += `<button class="li ${isToday ? 'is-today' : ''}" data-open-session="${s.key}">
      <div class="badge ${st === 'done' ? 'done' : ''}">${st === 'done' ? icon('check') : DAY_SHORT[s.day]}</div>
      <div class="grow"><div class="t">${h(s.title)}</div><div class="s">${h(prettyDate(iso))} · ${h(durationLabel(s))}${st === 'active' ? ` · <b style="color:var(--warn)">${pct}% in progress</b>` : ''}${isToday ? ' · <b>Today</b>' : ''}</div></div>
      ${icon('chev', 'chev')}</button>`;
  }
  html += `</div><p class="muted small" style="margin-top:14px">Tap a day to see the workout.</p>`;
  return html;
}

/* ---------------- PROGRESS ---------------- */
function renderProgress() {
  const tabs = [['body', 'Body'], ['running', 'Running'], ['strength', 'Strength'], ['consistency', 'Consistency']];
  let html = `<header class="top"><div><h1>Progress</h1></div></header>
    <div class="seg" role="tablist">${tabs.map(([k, l]) => `<button class="${S.progressTab === k ? 'sel' : ''}" data-ptab="${k}" role="tab" aria-selected="${S.progressTab === k}">${l}</button>`).join('')}</div>`;
  html += { body: progBody, running: progRunning, strength: progStrength, consistency: progConsistency }[S.progressTab]();
  return html;
}
function progBody() {
  const st = S.settings; const b = currentBody();
  const pts = S.body.map((x) => ({ x: prettyDate(x.date), ...x }));
  const startPt = { x: 'Start', weight: st.startWeight, bf: st.startBfLow != null && st.startBfHigh != null ? (st.startBfLow + st.startBfHigh) / 2 : (st.startBfLow ?? st.startBfHigh ?? null) };
  const wSeries = [{ label: 'Weight', points: [startPt, ...pts].filter((x) => x.weight != null).map((x) => ({ x: x.x, y: toW(x.weight) })) }];
  const bfSeries = [{ label: 'Body fat %', points: [startPt, ...pts].filter((x) => x.bf != null).map((x) => ({ x: x.x, y: x.bf })) }];
  const lean = [startPt, ...pts].filter((x) => x.weight != null && x.bf != null).map((x) => ({ x: x.x, y: toW(x.weight * (1 - x.bf / 100)) }));
  const waist = pts.filter((x) => x.waist != null).map((x) => ({ x: x.x, y: x.waist }));
  return `<div class="spacer"></div>
    <p class="note-line">Slow and steady: aim to lose at most 0.5% of body weight a week, while keeping your strength and speed.</p>
    <div class="spacer"></div>
    <div class="grid3"><div class="stat"><span>Weight</span><b>${b.weight != null ? `${h(toW(b.weight))}<small>${wU()}</small>` : '—'}</b></div><div class="stat"><span>Body fat</span><b>${b.bf ?? bfStartTxt(st) ?? '—'}${b.bf != null || bfStartTxt(st) != null ? '<small>%</small>' : ''}</b></div><div class="stat"><span>Target</span><b>${st.targetBf != null ? `~${h(st.targetBf)}<small>%</small>` : '—'}</b></div></div>
    <div class="spacer"></div><button class="btn primary block" data-add-body>${icon('plus')}Add measurement</button>
    <h2>Body weight</h2><div class="panel">${lineChart(wSeries, { fmt: (v) => v.toFixed(1), aria: 'Body weight over time', empty: 'Add a measurement to start the chart' })}</div>
    <h2>Estimated body fat</h2><div class="panel">${lineChart(bfSeries, { target: st.targetBf, targetLabel: `target ~${st.targetBf}%`, fmt: (v) => v.toFixed(1), aria: 'Body fat over time' })}</div>
    <h2>Estimated lean mass</h2><div class="panel">${lineChart([{ label: 'Lean mass', points: lean }], { fmt: (v) => v.toFixed(1), aria: 'Lean mass', empty: 'Needs weight and body-fat in the same entry' })}<p class="hint">Weight × (1 − body fat %). Only as accurate as the body-fat estimate method — use the same method each time.</p></div>
    <h2>Waist circumference</h2><div class="panel">${lineChart([{ label: 'Waist (cm)', points: waist }], { fmt: (v) => v.toFixed(1), aria: 'Waist', empty: 'No waist measurements yet' })}</div>
    <h2>Entries</h2>${S.body.length ? `<div class="list">${[...S.body].reverse().map((x) => `<div class="li"><div class="grow"><div class="t">${h(prettyDate(x.date, true))}</div><div class="s">${x.weight != null ? wLabel(x.weight) : '—'} · BF ${x.bf ?? '—'}% · Waist ${x.waist ?? '—'} cm${x.notes ? ' · ' + h(x.notes) : ''}</div></div><button class="icon-btn" data-del-body="${x.id}" aria-label="Delete entry">${icon('trash')}</button></div>`).join('')}</div>` : '<p class="muted">No measurements recorded yet. Starting values come from Settings → Body &amp; goals.</p>'}`;
}
const RUN_TYPES = { easy: 'Easy / Zone 2', interval: 'Speed intervals / VO2', compromised: 'HYROX compromised' };
function progRunning() {
  const b = S.settings.baseline; const bp = baselinePace();
  const weekKm = Array.from({ length: TOTAL_WEEKS }, (_, i) => ({ x: String(i + 1), y: 0, cls: isDeload(i + 1) ? 'deload' : '' }));
  for (const r of S.runs) { const w = programWeekOfDate(r.date); if (w >= 1 && w <= TOTAL_WEEKS) weekKm[w - 1].y += toD(r.distanceKm) || 0; }
  const paceSeries = Object.entries(RUN_TYPES).map(([k, label]) => {
    const byW = {}; for (const r of S.runs.filter((x) => x.type === k && x.distanceKm && x.durationSec)) { const w = programWeekOfDate(r.date); if (w < 1 || w > TOTAL_WEEKS) continue; (byW[w] ||= []).push(r.durationSec / r.distanceKm); }
    return { label, points: Object.keys(byW).sort((a, c) => a - c).map((w) => ({ x: 'W' + w, y: (dU() === 'mi' ? 1 / MI : 1) * byW[w].reduce((a, c) => a + c, 0) / byW[w].length / 60 })) };
  }).filter((s) => s.points.length);
  const intervals = S.runs.filter((r) => r.type === 'interval' && r.repPaceSec).slice().reverse().map((r) => ({ x: prettyDate(r.date), y: (dU() === 'mi' ? 1 / MI : 1) * r.repPaceSec / 60 }));
  const fmtP = (v) => fmtClock(v * 60);
  const totalKm = S.runs.reduce((a, r) => a + (r.distanceKm || 0), 0);
  return `<div class="spacer"></div>
    <div class="panel"><div class="row between"><h3>Running baseline</h3><button class="link" data-go="settings">Edit</button></div>
      <dl class="kv" style="margin-top:10px"><dt>5K time</dt><dd>${b.fiveK ? fmtClock(b.fiveK) : '<span class="muted">Not yet recorded</span>'}</dd><dt>10K time</dt><dd>${b.tenK ? fmtClock(b.tenK) : '<span class="muted">Not yet recorded</span>'}</dd>
      <dt>Weekly mileage</dt><dd>${b.weeklyKm ? `${toD(b.weeklyKm)} ${dU()}` : '<span class="muted">Not yet recorded</span>'}</dd><dt>Experience</dt><dd>${b.experience ? h(b.experience) : '<span class="muted">Not yet recorded</span>'}</dd>
      ${bp ? `<dt>Easy pace target</dt><dd>${paceLabel(bp.p5 + 60)}–${paceLabel(bp.p5 + 90).split(' ')[0]}</dd><dt>HYROX run target</dt><dd>${paceLabel(bp.p5 + 25)}–${paceLabel(bp.p5 + 45).split(' ')[0]}</dd>` : ''}</dl>
      ${bp ? '' : '<p class="hint">Without a baseline, sessions use effort / talk-test guidance. A 5K time trial in Week 1 is a good way to set it.</p>'}</div>
    <div class="spacer"></div>
    <div class="grid3"><div class="stat"><span>Total</span><b>${toD(totalKm) ?? 0}<small>${dU()}</small></b></div><div class="stat"><span>Runs</span><b>${S.runs.length}</b></div><div class="stat"><span>This week</span><b>${weekKm[clamp((S.prog.activeWeek || 1), 1, TOTAL_WEEKS) - 1].y.toFixed(1)}<small>${dU()}</small></b></div></div>
    <div class="spacer"></div><button class="btn primary block" data-add-run>${icon('plus')}Log a run</button>
    <p class="hint">Runs inside your logged workouts are added here automatically when you finish the workout.</p>
    <h2>Weekly running volume</h2><div class="panel">${S.runs.length ? barChart(weekKm, { fmt: (v) => (Math.round(v * 10) / 10).toString(), aria: 'Weekly running volume' }) : barChart([], { empty: 'No runs recorded yet' })}<div class="legend"><span><i class="sw s0"></i>Training week</span><span><i class="sw" style="background:var(--info)"></i>Deload week</span></div></div>
    <h2>Average pace by type</h2><div class="panel">${lineChart(paceSeries, { fmt: fmtP, invert: true, aria: 'Average pace per week', empty: 'Log runs with distance and time to see pace trends' })}<p class="hint">min/${dU()} — higher on the chart = faster.</p></div>
    <h2>Interval performance</h2><div class="panel">${lineChart([{ label: 'Avg rep pace', points: intervals }], { fmt: fmtP, invert: true, aria: 'Interval rep pace', empty: 'Finish a Tuesday interval session to track rep pace' })}</div>
    <h2>Run log</h2>${S.runs.length ? `<div class="list">${S.runs.map((r) => `<div class="li"><div class="badge">${icon('run')}</div><div class="grow"><div class="t">${h(RUN_TYPES[r.type] || r.type)} · ${r.distanceKm ? `${toD(r.distanceKm)} ${dU()}` : '—'}</div><div class="s">${h(prettyDate(r.date, true))} · ${r.durationSec ? fmtClock(r.durationSec) : '—'} · ${paceLabel(r.distanceKm && r.durationSec ? r.durationSec / r.distanceKm : null)}${r.hr ? ` · ${r.hr} bpm` : ''}${r.rpe ? ` · effort ${r.rpe}` : ''}${r.intervals ? `<br>${h(r.intervals)}` : ''}${r.notes ? `<br>${h(r.notes)}` : ''}</div></div><button class="icon-btn" data-del-run="${r.id}" aria-label="Delete run">${icon('trash')}</button></div>`).join('')}</div>` : '<p class="muted">No runs recorded yet.</p>'}`;
}
function progStrength() {
  const ex = S.strengthEx; const hist = exerciseHistory(ex).slice().reverse();
  const pts = hist.map((x) => { const best = x.sets.filter((s) => s.kg && s.reps).reduce((a, s) => Math.max(a, e1rm(s.kg, s.reps)), 0); const top = Math.max(0, ...x.sets.map((s) => s.kg || 0)); return { x: prettyDate(x.date), e: best || null, top: top || null, sets: x.sets }; });
  return `<div class="spacer"></div><label class="f"><span>Exercise</span><select class="in" id="strength-ex">${KEY_LIFTS.concat(Object.keys(EXERCISES).filter((k) => !KEY_LIFTS.includes(k) && ['lift', 'bw'].includes(EXERCISES[k].track))).map((k) => `<option value="${k}" ${k === ex ? 'selected' : ''}>${h(EXERCISES[k].name)}</option>`).join('')}</select></label>
    <h2>Estimated 1RM & top set</h2><div class="panel">${lineChart([{ label: 'Estimated 1RM (Epley)', points: pts.map((p) => ({ x: p.x, y: p.e ? toW(p.e) : null })) }, { label: 'Top set', points: pts.map((p) => ({ x: p.x, y: p.top ? toW(p.top) : null })) }], { fmt: (v) => v.toFixed(0), aria: 'Strength progression', empty: 'Complete sets with weight and reps to track strength' })}</div>
    <h2>Sessions</h2>${pts.length ? `<div class="panel"><table class="table"><tr><th>Date</th><th>Sets</th><th>e1RM</th></tr>${pts.slice().reverse().map((p) => `<tr><td>${h(p.x)}</td><td>${p.sets.map((s) => `${s.kg != null ? toW(s.kg) : 'BW'}×${s.reps ?? '?'}`).join(', ')}</td><td>${p.e ? toW(p.e).toFixed(0) : '—'}</td></tr>`).join('')}</table></div>` : '<p class="muted">No logged sets for this exercise yet.</p>'}`;
}
function progConsistency() {
  const last = S.prog.beforeStart ? 0 : clamp(S.prog.activeWeek, 1, TOTAL_WEEKS);
  const bars = Array.from({ length: TOTAL_WEEKS }, (_, i) => { const ws = getWeek(i + 1).filter((s) => s.type !== 'rest'); const d = ws.filter((s) => sessionStatus(s) === 'done').length; return { x: String(i + 1), y: Math.round((d / ws.length) * 100), cls: i + 1 > last ? 'dim' : '' }; });
  let planned = 0, done = 0, setsP = 0, setsD = 0; const byType = {};
  for (let w = 1; w <= last; w++) for (const s of getWeek(w)) { if (s.type === 'rest') continue; planned++; const st = sessionStatus(s); if (st === 'done') done++; setsP += plannedSets(s); setsD += Math.min(plannedSets(s), setsDone(logOf(s))); (byType[s.type] ||= [0, 0]); byType[s.type][1]++; if (st === 'done') byType[s.type][0]++; }
  let streak = 0; for (let w = last; w >= 1; w--) { const ws = getWeek(w).filter((s) => s.type !== 'rest'); if (ws.filter((s) => sessionStatus(s) === 'done').length >= 5) streak++; else if (w !== last) break; }
  const rate = planned ? Math.round((done / planned) * 100) : 0;
  return `<div class="spacer"></div><div class="grid3"><div class="stat"><span>Completion</span><b>${rate}<small>%</small></b></div><div class="stat"><span>Sessions</span><b>${done}<small>/${planned}</small></b></div><div class="stat"><span>5+ day weeks</span><b>${streak}</b></div></div>
    <p class="hint">Counts weeks that have started. Sets completed: ${setsD}/${setsP}.</p>
    <h2>Weekly completion</h2><div class="panel">${barChart(bars, { max: 100, fmt: (v) => v + '%', aria: 'Weekly completion' })}</div>
    <h2>By session type</h2><div class="panel"><dl class="kv">${Object.entries(byType).map(([t, [d, p]]) => `<dt>${h(TYPE_LABEL[t])}</dt><dd>${d}/${p}</dd>`).join('') || '<dt class="muted">No weeks started yet</dt><dd></dd>'}</dl></div>`;
}

/* ---------------- LIBRARY ---------------- */
function renderLibrary() {
  const q = S.libQ.trim().toLowerCase();
  const list = Object.values(EXERCISES).filter((e) => (S.libCat === 'All' || e.cat === S.libCat) && (!q || e.name.toLowerCase().includes(q) || e.muscles.join(' ').toLowerCase().includes(q)));
  return `<header class="top"><div><div class="eyebrow">${Object.keys(EXERCISES).length} exercises</div><h1>Exercises</h1></div></header>
    <input class="in" type="search" id="lib-q" placeholder="Search exercise or muscle" value="${h(S.libQ)}" autocomplete="off">
    <div class="chips" style="margin-top:10px">${['All', ...CATEGORIES].map((c) => `<button class="chip ${S.libCat === c ? 'sel' : ''}" data-libcat="${h(c)}">${h(c)}</button>`).join('')}</div>
    <div class="list" style="margin-top:8px">${list.map((e) => `<button class="li lib-item" data-ex="${e.id}"><div class="badge">${h(e.cat.slice(0, 2).toUpperCase())}</div><div class="grow"><div class="t">${h(e.name)}</div><div class="s">${h(e.cat)} · ${h(e.muscles.slice(0, 3).join(', '))}</div></div>${icon('film', 'chev')}</button>`).join('') || '<div class="li muted">No matches</div>'}</div>
    <p class="muted tiny" style="margin-top:14px">Strength illustrations adapted from the Everkinetic exercise set (CC BY-SA 4.0). HYROX, running and agility animations are original to this app. See media/CREDITS.md.</p>`;
}
function mediaBlock(e) {
  return `<div class="media" data-media="${h(e.media)}" data-fallback="${h(e.id)}"><div class="loading">Loading demonstration…</div><img alt="${h(e.name)} demonstration" loading="lazy" decoding="async"><span class="credit">${e.credit === 'ek' ? 'Everkinetic · CC BY-SA 4.0' : 'Original animation'}</span></div>`;
}
function mountMedia(root) {
  $$('.media[data-media]', root).forEach((m) => {
    const img = $('img', m); if (img.src) return;
    img.onload = () => $('.loading', m)?.remove();
    img.onerror = () => { const e = EXERCISES[m.dataset.fallback]; m.outerHTML = `<div class="media-fallback">${icon('film')}<p><b>Demonstration unavailable offline</b></p><ol style="text-align:left">${e.steps.map((s) => `<li>${h(s)}</li>`).join('')}</ol></div>`; };
    img.src = m.dataset.media;
  });
}
function exerciseInfo(e) {
  return `<div class="info"><h4>Main muscles</h4><div class="pills">${e.muscles.map((m) => `<span>${h(m)}</span>`).join('')}</div>
    <h4>How to</h4><ol>${e.steps.map((s) => `<li>${h(s)}</li>`).join('')}</ol>
    ${e.tips.length ? `<h4>Execution tips</h4><ul>${e.tips.map((s) => `<li>${h(s)}</li>`).join('')}</ul>` : ''}
    ${e.mistakes.length ? `<h4>Common mistakes</h4><ul>${e.mistakes.map((s) => `<li>${h(s)}</li>`).join('')}</ul>` : ''}</div>`;
}
function openExercise(id) {
  const e = EXERCISES[id]; const hist = exerciseHistory(id).slice(0, 5);
  sheet(`<div class="row between"><div><div class="eyebrow">${h(e.cat)}</div><h2 style="margin:4px 0 12px">${h(e.name)}</h2></div><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
    ${mediaBlock(e)}${exerciseInfo(e)}
    ${hist.length ? `<h4 class="eyebrow" style="margin:16px 0 6px">Recent sets</h4><div class="small">${hist.map((x) => `<div>${h(prettyDate(x.date))}: ${x.sets.map((s) => fmtSetShort(e, s)).join(', ')}</div>`).join('')}</div>` : ''}`,
  { onMount: (el) => mountMedia(el) });
}
const fmtSetShort = (e, s) => (e.track === 'lift' ? `${toW(s.kg) ?? '?'}×${s.reps ?? '?'}` : e.track === 'bw' ? `${s.reps ?? '?'}${s.kg ? ` +${toW(s.kg)}` : ''}` : e.track === 'run' ? `${s.km ?? '?'} km ${s.time ? fmtClock(s.time) : ''}` : e.track === 'erg' || e.track === 'carry' ? `${s.m ?? '?'} m ${s.time ? fmtClock(s.time) : ''}` : e.track === 'hold' ? `${s.sec ?? '?'} s` : s.reps ?? '✓');

/* ---------------- SETTINGS ---------------- */
function renderSettings() {
  const st = S.settings; const cat = st.category; const loads = cat ? { ...CATEGORY_LOADS[cat], ...(st.customLoads[cat] || {}) } : null;
  const b = st.baseline;
  const notifState = !('Notification' in window) ? 'not available' : Notification.permission;
  const bfVal = st.startBfLow != null ? (st.startBfHigh != null && st.startBfHigh !== st.startBfLow ? `${st.startBfLow}-${st.startBfHigh}` : `${st.startBfLow}`) : '';
  const more = (title, sub, body, open = false) => `<details class="more" ${open ? 'open' : ''}><summary><span class="grow"><span class="t">${h(title)}</span>${sub ? `<span class="s">${h(sub)}</span>` : ''}</span>${icon('chev', 'chev')}</summary><div class="more-body">${body}</div></details>`;
  return `<header class="top"><div><h1>Settings</h1></div></header>
  <h2>The basics</h2><div class="panel stack">
    <label class="f"><span>HYROX category</span><select class="in" data-set="category"><option value="">Choose…</option>${Object.entries(CATEGORY_LOADS).map(([k, v]) => `<option value="${k}" ${cat === k ? 'selected' : ''}>${h(v.label)}</option>`).join('')}</select></label>
    <div class="form-grid">
      <label class="f"><span>Body weight (${wU()})</span><input class="in" inputmode="decimal" placeholder="e.g. 80" data-setw="startWeight" value="${h(toW(st.startWeight))}"></label>
      <label class="f"><span>Body fat now (%)</span><input class="in" inputmode="decimal" placeholder="e.g. 16" data-bf-start value="${h(bfVal)}"></label>
      <label class="f"><span>Goal body fat (%)</span><input class="in" inputmode="decimal" placeholder="e.g. 12" data-setn="targetBf" value="${h(st.targetBf)}"></label>
      <label class="f"><span>Height (cm)</span><input class="in" inputmode="decimal" placeholder="e.g. 180" data-setn="heightCm" value="${h(st.heightCm)}"></label>
    </div>
  </div>
  <h2>Running</h2><div class="panel"><div class="form-grid">
    <label class="f"><span>Best recent 5K</span><input class="in" inputmode="decimal" placeholder="mm:ss" data-base-time="fiveK" value="${b.fiveK ? fmtClock(b.fiveK) : ''}"></label>
    <label class="f"><span>Best recent 10K</span><input class="in" inputmode="decimal" placeholder="mm:ss" data-base-time="tenK" value="${b.tenK ? fmtClock(b.tenK) : ''}"></label></div>
    <p class="hint">Gives you pace targets for runs. Leave empty if you don’t know: runs will use effort instead.</p></div>

  <h2>More</h2>
  ${more('Station weights', cat ? CATEGORY_LOADS[cat].label : 'Choose a category first', cat ? `${CATEGORY_LOADS[cat].note ? `<p class="hint" style="margin-top:0">${h(CATEGORY_LOADS[cat].note)}</p>` : ''}<div class="form-grid">${Object.entries(LOAD_KEYS).map(([k, l]) => `<label class="f"><span>${h(l)} (kg)</span><input class="in" inputmode="decimal" data-load="${k}" value="${h(loads[k])}"></label>`).join('')}</div>
      <p class="hint">Standard ${h(CATEGORY_LOADS[cat].label)} weights (wall-ball target ${h(loads.wbTarget)}). Check your event’s rulebook and change them if needed.</p>` : '<p class="hint" style="margin-top:0">Pick your category in The basics to see these.</p>')}
  ${more('Starting lift weights', 'Optional, for your first week', `<p class="hint" style="margin-top:0">Only used until you’ve logged a lift. After that, the app suggests weights from your own sets.</p><div class="form-grid" style="margin-top:10px">
    ${KEY_LIFTS.map((k) => `<label class="f"><span>${h(EXERCISES[k].name)} (${wU()})</span><input class="in" inputmode="decimal" placeholder="—" data-exw="${k}" value="${st.exerciseWeights[k] != null ? h(toW(st.exerciseWeights[k])) : ''}"></label>`).join('')}</div>`)}
  ${more('Dates & training week', `Race ${prettyDate(st.raceISO, true)}`, `<div class="form-grid"><label class="f"><span>Race date</span><input class="in" type="date" data-set="raceISO" value="${h(st.raceISO)}"></label><label class="f"><span>Training start (Monday)</span><input class="in" type="date" data-set="startISO" value="${h(st.startISO)}"></label></div>
    <div class="spacer"></div><label class="f"><span>Which week am I in?</span><select class="in" data-set="weekMode"><option value="auto" ${st.weekMode === 'auto' ? 'selected' : ''}>Automatic (new week every Monday 9:00 AM)</option><option value="manual" ${st.weekMode === 'manual' ? 'selected' : ''}>Let me pick</option></select></label>
    ${st.weekMode === 'manual' ? `<div class="spacer"></div><label class="f"><span>Current week</span><select class="in" data-set="manualWeek">${Array.from({ length: TOTAL_WEEKS }, (_, i) => `<option value="${i + 1}" ${Number(st.manualWeek) === i + 1 ? 'selected' : ''}>Week ${i + 1} · ${h(phaseOf(i + 1).name)}</option>`).join('')}</select></label>` : `<p class="hint">Now: ${S.prog.beforeStart ? 'before Week 1' : `Week ${clamp(S.prog.activeWeek, 1, TOTAL_WEEKS)}`}.${S.prog.nextActivation ? ` Next week starts ${h(formatInTz(S.prog.nextActivation, st.tz, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}.` : ''}</p>`}`)}
  ${more('Units & look', `${wU()} · ${dU()} · ${st.theme === 'auto' ? 'match phone' : st.theme}`, `<div class="form-grid"><label class="f"><span>Weight</span><select class="in" data-unit="weight"><option value="kg" ${wU() === 'kg' ? 'selected' : ''}>kg</option><option value="lb" ${wU() === 'lb' ? 'selected' : ''}>lb</option></select></label>
    <label class="f"><span>Distance</span><select class="in" data-unit="distance"><option value="km" ${dU() === 'km' ? 'selected' : ''}>km</option><option value="mi" ${dU() === 'mi' ? 'selected' : ''}>miles</option></select></label></div>
    <div class="spacer"></div><label class="f"><span>Theme</span><select class="in" data-set="theme"><option value="dark" ${st.theme === 'dark' ? 'selected' : ''}>Dark</option><option value="light" ${st.theme === 'light' ? 'selected' : ''}>Light</option><option value="auto" ${st.theme === 'auto' ? 'selected' : ''}>Match my phone</option></select></label>
    <div class="spacer"></div><div class="row between"><div><b>New-week alert</b><p class="hint" style="margin:2px 0 0">Shows when a new week starts while the app is open, or next time you open it. Needs the app on your Home Screen. Permission: ${h(notifState)}.</p></div><label class="switch"><input type="checkbox" id="notif" ${st.notifications ? 'checked' : ''}><i></i></label></div>`)}
  ${more('Backup', `${S.logs.size} workout${S.logs.size === 1 ? '' : 's'} saved on this phone`, `<p class="hint" style="margin-top:0">Your data lives only on this phone. Save a backup now and then to Files or iCloud.</p><div class="stack" style="margin-top:10px">
    <button class="btn block" id="export">Save a backup</button>
    <label class="btn block" for="import-file" style="cursor:pointer">Restore from a backup</label><input type="file" id="import-file" accept="application/json,.json" class="sr">
    <button class="btn danger block" id="wipe">${icon('trash')}Delete all data</button></div>`)}
  ${more('Testing', st.simNow ? 'Simulated time is on' : 'Pretend it’s another date', `<label class="f"><span>Simulated date & time</span><input class="in" type="datetime-local" id="sim-now" value="${h(st.simNow ? st.simNow.slice(0, 16) : '')}"></label>
    <p class="hint">For trying out week changes. Leave empty to use the real clock.</p>
    ${st.simNow ? '<div class="spacer"></div><button class="btn block" id="sim-clear">Use real clock</button>' : ''}`, !!st.simNow)}
  <p class="muted tiny center" style="margin-top:24px">HYROX Training · works offline</p>`;
}

/* =========================================================
   Session overlay (preview, tracking, summary)
   ========================================================= */
let overlayTimer = null;
function openSession(key) {
  const [w, d] = key.slice(1).split('d').map(Number);
  S.overlay = { key, s: getSession(w, d) };
  drawOverlay();
}
function closeOverlay() { S.overlay = null; $('#overlay-root').innerHTML = ''; clearInterval(overlayTimer); stopRest(); document.body.style.overflow = ''; render(); }
function itemDone(it, log) { const en = log?.items[it.key]; return !!en && en.sets.filter((x) => x && x.done).length >= (it.sets || 1); }
function firstOpenItem(s, log) { const it = sessionItems(s).find((x) => !itemDone(x, log)); return it ? it.key : null; }
function drawOverlay(keepScroll = false) {
  const o = S.overlay; if (!o) return; const s = o.s; const log = logOf(s);
  const root = $('#overlay-root'); const prev = root.firstElementChild; const sc = keepScroll && prev ? prev.scrollTop : 0;
  const status = sessionStatus(s); const pct = completion(s, log);
  const active = status === 'active'; const editing = active || !!o.edit;
  if (editing && o.cur === undefined) o.cur = firstOpenItem(s, log);
  const date = sessionDate(s);
  const doneSets = setsDone(log), planned = plannedSets(s);
  let html = `<div class="overlay ${keepScroll ? '' : 'anim'}" id="ov"><div class="ov-inner">
    <div class="ov-bar"><button class="icon-btn" data-ov-close aria-label="Back">${icon('back')}</button><div class="title">${h(s.title)}</div>${active ? `<span class="timer" id="ov-timer">${fmtClock((now().getTime() - new Date(log.startedAt).getTime()) / 1000)}</span>` : ''}</div>`;
  if (editing) {
    html += `<div class="ov-progress"><div class="row between small"><b>${doneSets} of ${planned} sets done</b><span class="muted">${pct}%</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>
      ${s.note ? `<p class="note-line">${h(s.note)}</p>` : ''}`;
  } else {
    html += `<div class="eyebrow">${h(DAY_NAMES[s.day])} ${h(prettyDate(date))} · Week ${s.week}</div>
      <h1 style="font-size:28px">${h(s.title)}</h1>
      <p class="muted" style="margin:6px 0 0;font-weight:600">${h([durationLabel(s), s.optionalMin ? `+${s.optionalMin} min optional run` : null].filter(Boolean).join(' · '))}${status === 'done' ? ' · <span style="color:var(--ok)">Done ✓</span>' : ''}</p>
      ${s.note ? `<p class="note-line">${h(s.note)}</p>` : ''}
      ${s.minutesLow && status !== 'done' ? `<p class="hint">Long session by design: the time includes warm-up and cool-down. Don’t rush it.</p>` : ''}`;
  }
  if (status === 'done' && !o.edit) html += summaryHtml(s, log);
  else {
    if (!editing) html += `<p class="hint" style="margin-top:14px">Tap an exercise to see how to do it.</p>`;
    for (const b of s.blocks) {
      html += `<div class="block-h"><h3>${h(b.name)}</h3>${b.note ? `<p>${h(b.note)}</p>` : ''}</div>`;
      for (const it of b.items || []) html += itemCard(s, it, log, o.cur === it.key);
    }
  }
  html += `</div>`;
  if (status === 'done' && !o.edit) html += `<div class="sticky-foot"><div class="grid2"><button class="btn" id="edit-log">Edit</button><button class="btn primary" data-ov-close>Close</button></div></div>`;
  else if (active) html += `<div class="sticky-foot"><div><button class="btn primary big block" id="finish">${icon('check')}Finish workout</button></div></div>`;
  else if (o.edit) html += `<div class="sticky-foot"><div><button class="btn primary big block" id="finish">${icon('check')}Save changes</button></div></div>`;
  else html += `<div class="sticky-foot"><div><button class="btn primary big block" id="start">${icon('play')}${s.type === 'rest' ? 'Start recovery checklist' : 'Start workout'}</button></div></div>`;
  html += `</div>`;
  root.innerHTML = html; document.body.style.overflow = 'hidden';
  const ov = $('#ov'); if (sc) ov.scrollTop = sc;
  $$('.demo', ov).forEach((d) => mountMedia(d));
  clearInterval(overlayTimer);
  if (active) overlayTimer = setInterval(() => { const t = $('#ov-timer'); const l = logOf(s); if (t && l) t.textContent = fmtClock((now().getTime() - new Date(l.startedAt).getTime()) / 1000); }, 1000);
}
function scrollToItem(key) {
  const el = key && $(`[data-item="${key}"]`); const ov = $('#ov'); if (!el || !ov) return;
  const top = el.getBoundingClientRect().top - ov.getBoundingClientRect().top + ov.scrollTop - 76;
  ov.scrollTo({ top, behavior: 'smooth' });
}

function targetText(s, it) {
  const e = EXERCISES[it.ex];
  if (it.desc) return it.desc;
  if (it.km) return `${it.km} km`;
  if (it.m != null) return `${it.sets > 1 ? it.sets + ' × ' : ''}${it.m} m`;
  if (it.sec) return `${it.sets} × ${it.sec} s`;
  if (it.reps) return `${it.sets} × ${it.reps}${/^\d|–/.test(it.reps) && !/pass|rep|each|side|leg/.test(it.reps) ? (e.unit ? ' ' + e.unit : ' reps') : ''}`;
  return `${it.sets} set${it.sets > 1 ? 's' : ''}`;
}
function targetTags(s, it) {
  const t = [targetText(s, it)];
  if (it.rpe) t.push(`Effort ${it.rpe}/10`);
  if (it.rest) t.push(`Rest ${fmtClock(it.rest)}`);
  if (it.station) t.push(`Station ${it.station}`);
  if (it.optional) t.push('Optional');
  return t.map((x, i) => `<span class="tag ${i ? 'ghost' : ''}">${h(x)}</span>`).join('');
}
function loadHtml(s, it) {
  const e = EXERCISES[it.ex];
  if (it.load && typeof it.load === 'object') { const l = stationLoad(it.load); return l ? `<div class="load ${l.missing ? 'warn' : ''}">${l.missing ? h(l.text) : `Load: <b>${h(l.text)}</b>`}</div>` : ''; }
  if (typeof it.load === 'string' && it.load !== 'auto') return `<div class="load">Load: <b>${h(it.load)}</b></div>`;
  if (it.load === 'auto' && (e.track === 'lift')) { const sg = suggestLoad(it, s.week); return `<div class="load">${sg.kg != null ? `Target weight: <b>${h(wLabel(sg.kg))}</b>${DB_EXERCISES.has(it.ex) ? ' <span class="muted">(per dumbbell/kettlebell)</span>' : ''}<br>` : ''}<span class="muted">${h(sg.why)}</span></div>`; }
  if (e.track === 'bw' && it.ex === 'pull_up') { const sg = suggestLoad(it, s.week); return `<div class="load">Added load: ${sg.kg != null ? `<b>+${h(wLabel(sg.kg))}</b> ` : ''}<span class="muted">${h(sg.kg != null ? sg.why : 'Start with bodyweight or a light belt load you can do for the target reps at effort ' + it.rpe + '.')}</span></div>`; }
  if (e.track === 'run') { const g = paceGuide(it); return `<div class="load ${g.missing ? '' : ''}">${h(g.text)}</div>`; }
  return '';
}
const FIELD_META = { kg: { l: () => wU(), im: 'decimal' }, reps: { l: () => 'reps', im: 'numeric' }, rpe: { l: () => 'effort', im: 'decimal' }, km: { l: () => dU(), im: 'decimal' }, m: { l: () => 'm', im: 'decimal' }, time: { l: () => 'time', im: 'decimal' }, hr: { l: () => 'HR', im: 'numeric' }, sec: { l: () => 'sec', im: 'numeric' }, min: { l: () => 'min', im: 'numeric' } };
function fieldDisplay(f, v) { if (v == null || v === '') return ''; if (f === 'kg') return toW(v); if (f === 'km') return toD(v); if (f === 'time') return fmtClock(v); return v; }
function placeholderFor(s, it, f, i, sets) {
  const prev = sets[i - 1];
  if (prev && prev[f] != null && f !== 'time' && f !== 'hr' && f !== 'rpe') return fieldDisplay(f, prev[f]);
  if (f === 'kg') { if (it.load === 'auto' && EXERCISES[it.ex].track === 'lift') { const sg = suggestLoad(it, s.week); return sg.kg != null ? toW(sg.kg) : ''; } const l = stationLoad(it.load); return l && l.kg && it.load.station !== 'wallBall' ? toW(l.kg) : ''; }
  if (f === 'reps') { const [, hi] = repRange(it.reps); return hi ?? ''; }
  if (f === 'm') return it.m != null ? String(it.m).split('–').pop() : '';
  if (f === 'km') { if (it.km) return toD(it.km); const m = (it.desc || '').match(/(\d+(?:\.\d+)?)\s*(km|m)\b/); if (it.ex === 'run_intervals' && m) return toD(m[2] === 'km' ? Number(m[1]) : Number(m[1]) / 1000); return ''; }
  if (f === 'sec') return it.sec ?? ''; if (f === 'min') return it.min ?? '';
  return '';
}
function itemCard(s, it, log, open) {
  const e = EXERCISES[it.ex]; const fields = TRACK_FIELDS[e.track];
  const entry = log?.items[it.key] || { sets: [], notes: '' };
  const n = Math.max(it.sets || 1, entry.sets.length);
  const done = entry.sets.filter((x) => x && x.done);
  const total = it.sets || 1; const complete = done.length >= total;
  const editable = !!log && (log.status === 'active' || S.overlay?.edit);
  const showDemo = S.overlay?.openDemo?.has(it.key);
  const sub = open ? '' : done.length ? done.map((x) => fmtSetShort(e, x)).join(' · ') : targetText(s, it) + (it.optional ? ' · optional' : '');
  const badge = complete ? icon('check') : editable && done.length ? `${done.length}/${total}` : '';
  let html = `<article class="ex ${complete ? 'complete' : ''} ${open ? 'open' : ''}" data-item="${it.key}">
    <button class="ex-row" data-toggle-item="${it.key}" aria-expanded="${open}"><span class="ex-badge">${badge}</span><span class="grow"><span class="t">${h(e.name)}</span><span class="s">${h(sub)}</span></span>${icon('chev', 'chev')}</button>`;
  if (!open) return html + `</article>`;
  html += `<div class="ex-body"><div class="ex-target">${targetTags(s, it)}</div>${loadHtml(s, it)}${it.note ? `<p class="small muted" style="margin:8px 0 0">${h(it.note)}</p>` : ''}</div>`;
  if (editable) {
    html += `<div class="sets">`;
    for (let i = 0; i < n; i++) {
      const st = entry.sets[i] || {};
      html += `<div class="set ${st.done ? 'done' : ''}" data-set="${i}"><span class="n">${i + 1}</span><div class="fields">${fields.map((f) => {
        const label = f === 'kg' && e.track === 'bw' ? `+${wU()}` : FIELD_META[f].l();
        return `<div class="fld"><label>${h(label)}</label><input inputmode="${FIELD_META[f].im}" enterkeyhint="next" data-f="${f}" value="${h(fieldDisplay(f, st[f]))}" placeholder="${h(placeholderFor(s, it, f, i, entry.sets))}" aria-label="Set ${i + 1} ${h(label)}"></div>`;
      }).join('')}</div><button class="chk ${st.done ? 'on' : ''}" data-check="${i}" aria-pressed="${!!st.done}" aria-label="Mark set ${i + 1} done">${icon('check')}</button></div>`;
    }
    html += `</div><p class="hint" style="margin:0 14px 10px">Grey numbers are suggestions. Tap ✓ to log the set as shown${fields.includes('rpe') ? '. Effort is optional (1 = easy, 10 = max)' : ''}.</p>`;
  }
  html += `<div class="ex-foot"><button class="btn sm" data-demo="${it.key}" aria-expanded="${!!showDemo}">${icon('film')}${showDemo ? 'Hide' : 'How to'}</button>${editable ? `<button class="btn sm" data-addset>${icon('plus')}Set</button><button class="btn sm" data-notes>Note</button>` : ''}</div>
    ${editable && (entry.notes || S.overlay?.openNotes?.has(it.key)) ? `<div style="padding:0 12px 12px"><textarea class="in" data-notes-in placeholder="Notes (optional)">${h(entry.notes)}</textarea></div>` : ''}
    ${showDemo ? `<div class="demo">${mediaBlock(e)}${exerciseInfo(e)}</div>` : ''}`;
  return html + `</article>`;
}
async function startSession(s) {
  const p = S.prog; const futureWeek = !p.beforeStart && s.week > Math.max(p.activeWeek, p.calendarWeek);
  if ((p.beforeStart || futureWeek) && !(await confirmDialog({ title: 'Start a future session?', body: `Week ${s.week} hasn’t been activated yet. You can still log it now — it will be saved under Week ${s.week}.`, ok: 'Start anyway' }))) return;
  const log = { id: s.key, week: s.week, day: s.day, type: s.type, title: s.title, date: sessionDate(s), status: 'active', startedAt: now().toISOString(), items: {}, notes: '', sessionRpe: null };
  await saveLog(log, true); db.persist();
  S.overlay.openDemo = new Set(); S.overlay.cur = firstOpenItem(s, log); drawOverlay(true);
}
function entryFor(log, key) { return (log.items[key] ||= { sets: [], notes: '' }); }
function readSetRow(row, it) {
  const out = {}; for (const inp of $$('input[data-f]', row)) {
    const f = inp.dataset.f; const raw = inp.value.trim();
    if (raw === '') { out[f] = null; continue; }
    if (f === 'time') out[f] = parseClock(raw);
    else if (f === 'kg') out[f] = fromW(num(raw));
    else if (f === 'km') out[f] = fromD(num(raw));
    else out[f] = num(raw);
  }
  return out;
}
function onSetInput(row) {
  const s = S.overlay.s; const card = row.closest('[data-item]'); const it = sessionItems(s).find((x) => x.key === card.dataset.item);
  const log = logOf(s); const entry = entryFor(log, it.key); const i = Number(row.dataset.set);
  entry.sets[i] = { ...(entry.sets[i] || {}), ...readSetRow(row, it) }; saveLog(log);
}
function toggleSet(row) {
  const s = S.overlay.s; const card = row.closest('[data-item]'); const it = sessionItems(s).find((x) => x.key === card.dataset.item);
  const log = logOf(s); const entry = entryFor(log, it.key); const i = Number(row.dataset.set);
  const cur = entry.sets[i] || {}; const willDone = !cur.done;
  if (willDone) for (const inp of $$('input[data-f]', row)) if (inp.value.trim() === '' && inp.placeholder !== '') inp.value = inp.placeholder; // commit suggested values
  entry.sets[i] = { ...cur, ...readSetRow(row, it), done: willDone, at: willDone ? now().toISOString() : null };
  for (const k of Object.keys(entry.sets[i])) if (Number.isNaN(entry.sets[i][k])) entry.sets[i][k] = null;
  saveLog(log);
  let advanced = false;
  if (willDone && itemDone(it, log)) { const next = firstOpenItem(s, log); if (next && next !== it.key) { S.overlay.cur = next; advanced = true; } }
  if (willDone && it.rest) startRest(it.rest);
  drawOverlay(true);
  if (advanced) scrollToItem(S.overlay.cur);
}
/* rest timer */
function startRest(sec) {
  stopRest(); const end = Date.now() + sec * 1000; const el = document.createElement('div'); el.className = 'rest-pill'; el.setAttribute('role', 'timer');
  el.innerHTML = `<span>Rest <span class="tnum" id="rest-t">${fmtClock(sec)}</span></span><button id="rest-add">+30s</button><button id="rest-skip">Skip</button>`;
  document.body.appendChild(el); S.rest = { end, el };
  const tick = () => { if (!S.rest) return; const left = (S.rest.end - Date.now()) / 1000; $('#rest-t', el).textContent = left >= 0 ? fmtClock(left) : '+' + fmtClock(-left); el.classList.toggle('over', left < 0); if (left < -90) stopRest(); };
  S.rest.int = setInterval(tick, 250);
  $('#rest-add', el).onclick = () => { S.rest.end += 30000; tick(); }; $('#rest-skip', el).onclick = stopRest;
}
function stopRest() { if (S.rest) { clearInterval(S.rest.int); S.rest.el.remove(); S.rest = null; } }

function computeSummary(s, log) {
  let exDone = 0, setsN = 0, volume = 0, runKm = 0;
  for (const it of sessionItems(s)) {
    const e = EXERCISES[it.ex]; const sets = (log.items[it.key]?.sets || []).filter((x) => x && x.done);
    if (sets.length) exDone++; setsN += sets.length;
    for (const st of sets) { if (st.kg && st.reps && (e.track === 'lift' || e.track === 'bw')) volume += st.kg * st.reps; if (e.track === 'run' && st.km) runKm += st.km; }
  }
  const items = sessionItems(s).length;
  return { exDone, exTotal: items, setsN, setsPlanned: plannedSets(s), volume: Math.round(volume), runKm: Math.round(runKm * 100) / 100, pct: completion(s, log) };
}
function summaryHtml(s, log) {
  const sm = log.summary || computeSummary(s, log);
  const dur = log.durationMin ?? (log.finishedAt ? Math.round((new Date(log.finishedAt) - new Date(log.startedAt)) / 60000) : null);
  let html = `<h2>Summary</h2><div class="sum-grid">
    <div class="stat"><span>Time</span><b>${dur != null ? dur : '—'}<small>min</small></b></div><div class="stat"><span>Sets</span><b>${sm.setsN}<small>/${sm.setsPlanned}</small></b></div>
    ${sm.runKm ? `<div class="stat"><span>Running</span><b>${toD(sm.runKm)}<small>${dU()}</small></b></div>` : `<div class="stat"><span>Lifted</span><b>${sm.volume ? Math.round(toW(sm.volume)).toLocaleString() : '—'}<small>${sm.volume ? wU() : ''}</small></b></div>`}<div class="stat"><span>How hard</span><b>${log.sessionRpe ?? '—'}<small>${log.sessionRpe ? '/10' : ''}</small></b></div></div>
    ${log.notes ? `<h2>Notes</h2><div class="panel">${h(log.notes)}</div>` : ''}<h2>What you did</h2><div class="list">`;
  for (const it of sessionItems(s)) {
    const e = EXERCISES[it.ex]; const sets = (log.items[it.key]?.sets || []).filter((x) => x && x.done);
    html += `<div class="li"><div class="badge ${sets.length ? 'done' : ''}">${sets.length ? icon('check') : '–'}</div><div class="grow"><div class="t">${h(e.name)}</div><div class="s">${sets.length ? sets.map((x) => fmtSetShort(e, x)).join(' · ') : 'Not logged'}${log.items[it.key]?.notes ? ` · ${h(log.items[it.key].notes)}` : ''}</div></div></div>`;
  }
  return html + `</div>`;
}
function finishSheet() {
  const s = S.overlay.s; const log = logOf(s); const sm = computeSummary(s, log);
  const mins = Math.max(1, Math.round((now().getTime() - new Date(log.startedAt).getTime()) / 60000));
  const hasRun = sessionItems(s).some((it) => EXERCISES[it.ex].track === 'run' && (log.items[it.key]?.sets || []).some((x) => x && x.done));
  let rpe = log.sessionRpe;
  sheet(`<h2 style="margin-top:4px">${S.overlay.edit ? 'Save changes' : 'Finish workout'}</h2>
    <p class="muted">${sm.setsN}/${sm.setsPlanned} sets · ${sm.pct}% complete${sm.pct < 100 ? ' — that’s fine, it still counts.' : '.'}</p>
    <label class="f"><span>How hard was it overall? (1 = very easy, 10 = all-out)</span></label><div class="rpe-row" id="rpe">${Array.from({ length: 10 }, (_, i) => `<button class="${rpe === i + 1 ? 'sel' : ''}" data-r="${i + 1}">${i + 1}</button>`).join('')}</div>
    <div class="spacer"></div><label class="f"><span>Duration (min)</span><input class="in" inputmode="numeric" id="fin-dur" value="${log.durationMin ?? mins}"></label>
    <div class="spacer"></div><label class="f"><span>Notes</span><textarea class="in" id="fin-notes" placeholder="How did it feel? Sleep, soreness, anything notable">${h(log.notes || '')}</textarea></label>
    ${hasRun ? '<div class="spacer"></div><div class="row between"><span class="small">Add this session’s running to the run log</span><label class="switch"><input type="checkbox" id="fin-run" checked><i></i></label></div>' : ''}
    <div class="spacer"></div><div class="grid2"><button class="btn" data-close>Back</button><button class="btn primary" id="fin-ok">Save</button></div>`, {
    onMount: (el, close) => {
      $('#rpe', el).onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; rpe = Number(b.dataset.r); $$('#rpe button', el).forEach((x) => x.classList.toggle('sel', x === b)); };
      $('#fin-ok', el).onclick = async () => {
        log.sessionRpe = rpe; log.notes = $('#fin-notes', el).value.trim(); log.durationMin = num($('#fin-dur', el).value) ?? mins;
        if (log.status !== 'done') log.finishedAt = now().toISOString();
        log.status = 'done'; log.summary = computeSummary(s, log);
        await saveLog(log, true);
        if (hasRun && $('#fin-run', el)?.checked) await syncRunsFromLog(s, log);
        close(); S.overlay.edit = false; stopRest(); drawOverlay(); toast('Workout saved', `${log.summary.pct}% complete · ${log.summary.setsN} sets`);
      };
    },
  });
}
async function syncRunsFromLog(s, log) {
  const old = S.runs.filter((r) => r.source === s.key);
  for (const r of old) await db.del('runs', r.id);
  S.runs = S.runs.filter((r) => r.source !== s.key);
  const groups = { easy: [], interval: [], compromised: [] };
  for (const it of sessionItems(s)) {
    const e = EXERCISES[it.ex]; if (e.track !== 'run') continue;
    const type = it.ex === 'run_intervals' ? 'interval' : it.ex === 'run_compromised' ? 'compromised' : it.ex === 'strides' ? null : 'easy';
    if (!type) continue;
    for (const st of (log.items[it.key]?.sets || []).filter((x) => x && x.done)) groups[type].push({ ...st, desc: it.desc });
  }
  for (const [type, sets] of Object.entries(groups)) {
    if (!sets.length) continue;
    const km = sets.reduce((a, x) => a + (x.km || 0), 0), sec = sets.reduce((a, x) => a + (x.time || 0), 0);
    const hrs = sets.map((x) => x.hr).filter(Boolean), rpes = sets.map((x) => x.rpe).filter(Boolean);
    const timed = sets.filter((x) => x.km && x.time);
    const rec = { id: uid(), source: s.key, date: log.date, type, distanceKm: km || null, durationSec: sec || null,
      intervals: type !== 'easy' ? `${sets[0].desc || ''}${timed.length ? ' — splits: ' + timed.map((x) => fmtClock(x.time)).join(', ') : ''}` : '',
      repPaceSec: timed.length ? timed.reduce((a, x) => a + x.time / x.km, 0) / timed.length : null,
      hr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null, rpe: rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : log.sessionRpe, notes: `From ${s.title} (W${s.week})` };
    await db.put('runs', rec); S.runs.unshift(rec);
  }
  S.runs.sort((a, b) => (a.date < b.date ? 1 : -1));
}

/* =========================================================
   Forms: body + run
   ========================================================= */
function bodyForm() {
  sheet(`<h2 style="margin-top:4px">Body measurement</h2><div class="form-grid">
    <label class="f"><span>Date</span><input class="in" type="date" id="b-date" value="${h(S.prog.todayISO)}"></label>
    <label class="f"><span>Weight (${wU()})</span><input class="in" inputmode="decimal" id="b-w" placeholder="e.g. ${toW(currentBody().weight)}"></label>
    <label class="f"><span>Body fat (%)</span><input class="in" inputmode="decimal" id="b-bf" placeholder="optional"></label>
    <label class="f"><span>Waist (cm)</span><input class="in" inputmode="decimal" id="b-waist" placeholder="optional"></label></div>
    <div class="spacer"></div><label class="f"><span>Notes</span><input class="in" id="b-notes" placeholder="Method (scale, calipers, DEXA), time of day…"></label>
    <p class="hint">Measure under the same conditions each time (morning, after the bathroom, before eating).</p>
    <div class="grid2" style="margin-top:12px"><button class="btn" data-close>Cancel</button><button class="btn primary" id="b-ok">Save</button></div>`, {
    onMount: (el, close) => { $('#b-ok', el).onclick = async () => {
      const rec = { id: uid(), date: $('#b-date', el).value || S.prog.todayISO, weight: fromW(num($('#b-w', el).value)), bf: num($('#b-bf', el).value), waist: num($('#b-waist', el).value), notes: $('#b-notes', el).value.trim() };
      if (rec.weight == null && rec.bf == null && rec.waist == null) { toast('Enter at least one measurement'); return; }
      if (rec.bf != null && (rec.bf < 3 || rec.bf > 50)) { toast('Body fat looks off', 'Enter a percentage between 3 and 50'); return; }
      await db.put('body', rec); S.body.push(rec); S.body.sort((a, b) => (a.date < b.date ? -1 : 1)); close(); toast('Measurement saved'); render();
    }; },
  });
}
function runForm() {
  sheet(`<h2 style="margin-top:4px">Log a run</h2><div class="form-grid">
    <label class="f"><span>Date</span><input class="in" type="date" id="r-date" value="${h(S.prog.todayISO)}"></label>
    <label class="f"><span>Type</span><select class="in" id="r-type">${Object.entries(RUN_TYPES).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></label>
    <label class="f"><span>Distance (${dU()})</span><input class="in" inputmode="decimal" id="r-km"></label>
    <label class="f"><span>Duration (h:mm:ss)</span><input class="in" inputmode="decimal" id="r-dur" placeholder="e.g. 32:10"></label>
    <label class="f"><span>Avg heart rate</span><input class="in" inputmode="numeric" id="r-hr" placeholder="optional"></label>
    <label class="f"><span>Effort (1–10)</span><input class="in" inputmode="decimal" id="r-rpe" placeholder="optional"></label></div>
    <div class="spacer"></div><label class="f"><span>Interval structure</span><input class="in" id="r-int" placeholder="e.g. 5 × 800 m / 2:00 — splits 3:20, 3:18…"></label>
    <div class="spacer"></div><label class="f"><span>Notes</span><input class="in" id="r-notes"></label>
    <p class="hint" id="r-pace">Pace: —</p>
    <div class="grid2" style="margin-top:8px"><button class="btn" data-close>Cancel</button><button class="btn primary" id="r-ok">Save</button></div>`, {
    onMount: (el, close) => {
      const upd = () => { const km = fromD(num($('#r-km', el).value)), sec = parseClock($('#r-dur', el).value); $('#r-pace', el).textContent = `Pace: ${km && sec ? paceLabel(sec / km) : '—'}`; };
      $('#r-km', el).oninput = upd; $('#r-dur', el).oninput = upd;
      $('#r-ok', el).onclick = async () => {
        const km = fromD(num($('#r-km', el).value)), sec = parseClock($('#r-dur', el).value);
        if (!km || !sec) { toast('Distance and duration are required'); return; }
        const rec = { id: uid(), date: $('#r-date', el).value || S.prog.todayISO, type: $('#r-type', el).value, distanceKm: km, durationSec: sec, hr: num($('#r-hr', el).value), rpe: num($('#r-rpe', el).value), intervals: $('#r-int', el).value.trim(), notes: $('#r-notes', el).value.trim(), source: 'manual' };
        if (rec.type === 'interval') rec.repPaceSec = sec / km;
        await db.put('runs', rec); S.runs.unshift(rec); S.runs.sort((a, b) => (a.date < b.date ? 1 : -1)); close(); toast('Run saved', `${toD(km)} ${dU()} · ${paceLabel(sec / km)}`); render();
      };
    },
  });
}

/* =========================================================
   Weekly activation (Monday 09:00 America/Monterrey)
   ========================================================= */
let activationTimer = null;
async function checkWeekTransition(fromLoad = false) {
  const prevActive = S.prog?.activeWeek; refreshProg(); const p = S.prog;
  const cur = p.beforeStart ? 0 : p.activeWeek;
  if (S.lastWeekSeen == null) { S.lastWeekSeen = cur; await db.kvSet('lastWeekSeen', cur); }
  else if (cur > S.lastWeekSeen && cur >= 1 && cur <= TOTAL_WEEKS) {
    S.lastWeekSeen = cur; await db.kvSet('lastWeekSeen', cur);
    const ph = phaseOf(cur); announceWeek(cur, ph);
    if (!S.overlay) render();
  } else if (cur < S.lastWeekSeen && S.settings.weekMode === 'auto' && !isSimulated()) { S.lastWeekSeen = cur; await db.kvSet('lastWeekSeen', cur); }
  if (!fromLoad && prevActive !== p.activeWeek && !S.overlay) render();
  scheduleActivation();
}
function announceWeek(w, ph) {
  toast(`Week ${w} has started`, `${ph.name} · ${ph.goal}`, 6000);
  if (S.settings.notifications && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker?.ready) {
    navigator.serviceWorker.ready.then((reg) => reg.showNotification(`HYROX · Week ${w} has started`, { body: `${ph.name}: ${ph.goal}`, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: `week-${w}` })).catch(() => {});
  }
}
function scheduleActivation() {
  clearTimeout(activationTimer); const nx = S.prog?.nextActivation; if (!nx) return;
  const ms = nx.getTime() - now().getTime();
  if (ms > 0 && ms < 2 ** 31 - 1) activationTimer = setTimeout(() => checkWeekTransition(), ms + 500);
}

/* =========================================================
   Events
   ========================================================= */
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, [data-open-session], label[for]'); if (!t) return;
  if (t.dataset.tab) return go(t.dataset.tab);
  if (t.dataset.go) return go(t.dataset.go);
  if (t.dataset.startSession) { openSession(t.dataset.startSession); return startSession(S.overlay.s); }
  if (t.dataset.openSession) return openSession(t.dataset.openSession);
  if (t.hasAttribute('data-hide-setup')) { S.settings.setupHidden = true; await saveSettings(); return render(); }
  if (t.dataset.week) { S.planWeek = Number(t.dataset.week); render(); $('.chip.sel')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); return; }
  if (t.dataset.ptab) { S.progressTab = t.dataset.ptab; return render(); }
  if (t.dataset.libcat) { S.libCat = t.dataset.libcat; return render(); }
  if (t.dataset.ex) return openExercise(t.dataset.ex);
  if (t.hasAttribute('data-add-body')) return bodyForm();
  if (t.hasAttribute('data-add-run')) return runForm();
  if (t.dataset.delBody) { if (await confirmDialog({ title: 'Delete measurement?', body: 'This entry will be removed permanently.', ok: 'Delete', danger: true })) { await db.del('body', t.dataset.delBody); S.body = S.body.filter((x) => x.id !== t.dataset.delBody); render(); } return; }
  if (t.dataset.delRun) { if (await confirmDialog({ title: 'Delete run?', body: 'This run will be removed permanently.', ok: 'Delete', danger: true })) { await db.del('runs', t.dataset.delRun); S.runs = S.runs.filter((x) => x.id !== t.dataset.delRun); render(); } return; }
  // overlay
  if (!S.overlay) {
    if (t.id === 'export') return exportData();
    if (t.id === 'wipe') return wipeData();
    if (t.id === 'sim-clear') { S.settings.simNow = null; S.simBase = null; await saveSettings(); S.lastWeekSeen = null; await checkWeekTransition(true); return render(); }
    return;
  }
  if (t.hasAttribute('data-ov-close')) return closeOverlay();
  if (t.id === 'start') return startSession(S.overlay.s);
  if (t.id === 'finish') return finishSheet();
  if (t.id === 'edit-log') { S.overlay.edit = true; S.overlay.openDemo = new Set(); S.overlay.cur = undefined; return drawOverlay(); }
  if (t.dataset.toggleItem) { const k = t.dataset.toggleItem; S.overlay.cur = S.overlay.cur === k ? null : k; drawOverlay(true); if (S.overlay.cur) scrollToItem(k); return; }
  if (t.dataset.demo) { const set = (S.overlay.openDemo ||= new Set()); set.has(t.dataset.demo) ? set.delete(t.dataset.demo) : set.add(t.dataset.demo); return drawOverlay(true); }
  if (t.dataset.check != null) return toggleSet(t.closest('.set'));
  if (t.hasAttribute('data-addset')) { const card = t.closest('[data-item]'); const log = logOf(S.overlay.s); const it = sessionItems(S.overlay.s).find((x) => x.key === card.dataset.item); const en = entryFor(log, card.dataset.item); const n = Math.max(it.sets || 1, en.sets.length); en.sets[n] = en.sets[n] || {}; saveLog(log); return drawOverlay(true); }
  if (t.hasAttribute('data-notes')) { (S.overlay.openNotes ||= new Set()).add(t.closest('[data-item]').dataset.item); drawOverlay(true); $(`[data-item="${t.closest('[data-item]')?.dataset.item}"] textarea`)?.focus(); }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'lib-q') { S.libQ = t.value; const pos = t.selectionStart; render(); const n = $('#lib-q'); n.focus(); n.setSelectionRange(pos, pos); return; }
  if (S.overlay && t.matches('input[data-f]')) return onSetInput(t.closest('.set'));
  if (S.overlay && t.matches('[data-notes-in]')) { const log = logOf(S.overlay.s); entryFor(log, t.closest('[data-item]').dataset.item).notes = t.value; saveLog(log); }
});
document.addEventListener('change', async (e) => {
  const t = e.target; const st = S.settings;
  if (t.id === 'strength-ex') { S.strengthEx = t.value; return render(); }
  if (t.dataset.set) {
    let v = t.value; if (t.dataset.set === 'category' && !v) v = null; if (t.dataset.set === 'manualWeek') v = Number(v);
    if ((t.dataset.set === 'startISO' || t.dataset.set === 'raceISO') && !v) return render();
    if (t.dataset.set === 'startISO' && new Date(v + 'T12:00:00Z').getUTCDay() !== 1) toast('Heads-up: training start is not a Monday', 'Weeks always activate on Monday 9:00 AM.');
    st[t.dataset.set] = v; await saveSettings(); if (['startISO', 'weekMode', 'manualWeek'].includes(t.dataset.set)) { S.lastWeekSeen = null; await checkWeekTransition(true); } return render();
  }
  if (t.dataset.bfStart != null) { const m = t.value.match(/(\d+(?:[.,]\d+)?)(?:\s*[-–]\s*(\d+(?:[.,]\d+)?))?/); if (!t.value.trim()) { st.startBfLow = st.startBfHigh = null; } else if (!m) { toast('Use a number like 16 or a range like 16-17'); return render(); } else { st.startBfLow = num(m[1]); st.startBfHigh = num(m[2] ?? m[1]); } await saveSettings(); return toast('Saved'); }
  if (t.dataset.setn) { const v = num(t.value); if (v == null && t.value.trim()) return render(); st[t.dataset.setn] = v; await saveSettings(); return toast('Saved'); }
  if (t.dataset.setw) { const v = fromW(num(t.value)); if (v == null && t.value.trim()) return render(); st[t.dataset.setw] = v == null ? null : Math.round(v * 10) / 10; await saveSettings(); return toast('Saved'); }
  if (t.dataset.load) { const cat = st.category; const v = fromW(num(t.value)); (st.customLoads[cat] ||= {}); if (v == null) delete st.customLoads[cat][t.dataset.load]; else st.customLoads[cat][t.dataset.load] = Math.round(v * 10) / 10; await saveSettings(); return toast('Load saved'); }
  if (t.dataset.exw) { const v = fromW(num(t.value)); if (v == null) delete st.exerciseWeights[t.dataset.exw]; else st.exerciseWeights[t.dataset.exw] = Math.round(v * 10) / 10; await saveSettings(); return toast('Saved'); }
  if (t.dataset.baseTime) { const v = parseClock(t.value); if (t.value.trim() && v == null) { toast('Use mm:ss or h:mm:ss'); return render(); } st.baseline[t.dataset.baseTime] = v; await saveSettings(); toast('Baseline saved'); return render(); }
  if (t.dataset.baseNum) { st.baseline[t.dataset.baseNum] = fromD(num(t.value)); await saveSettings(); return toast('Baseline saved'); }
  if (t.dataset.baseText) { st.baseline[t.dataset.baseText] = t.value.trim(); await saveSettings(); return toast('Baseline saved'); }
  if (t.dataset.unit) { st.units[t.dataset.unit] = t.value; await saveSettings(); return render(); }
  if (t.id === 'notif') {
    if (t.checked) {
      if (!('Notification' in window)) { toast('Notifications not supported here', 'On iPhone, add the app to your Home Screen first (iOS 16.4+).'); t.checked = false; return; }
      const perm = await Notification.requestPermission(); if (perm !== 'granted') { toast('Permission not granted'); t.checked = false; st.notifications = false; await saveSettings(); return render(); }
    }
    st.notifications = t.checked; await saveSettings(); return render();
  }
  if (t.id === 'sim-now') { st.simNow = t.value ? t.value + ':00' : null; S.simBase = null; await saveSettings(); S.lastWeekSeen = null; await checkWeekTransition(true); S.planWeek = null; return render(); }
  if (t.id === 'import-file') return importData(t);
});
function exportData() {
  db.exportAll().then((data) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }); const name = `hyrox-backup-${S.prog.todayISO}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad/.test(navigator.userAgent)) { navigator.share({ files: [file], title: 'HYROX backup' }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Backup exported', name);
  }).catch((e) => toast('Export failed', e.message));
}
async function importData(input) {
  const f = input.files[0]; input.value = ''; if (!f) return;
  let json; try { json = JSON.parse(await f.text()); } catch { return toast('Import failed', 'The file is not valid JSON.'); }
  if (json?.app !== 'hyrox-training') return toast('Import failed', 'This is not a HYROX Training backup.');
  const counts = Object.entries(json.data || {}).map(([k, v]) => `${Array.isArray(v) ? v.length : 0} ${k}`).join(', ');
  const replace = await confirmDialog({ title: 'Import backup', body: `Backup from ${h(json.exportedAt || 'unknown date')} contains ${h(counts)}.<br><br><b>Replace</b> deletes current data first. Cancel to choose <b>merge</b> instead.`, ok: 'Replace all data', danger: true });
  const mode = replace ? 'replace' : (await confirmDialog({ title: 'Merge instead?', body: 'Entries with the same ID are overwritten; everything else is kept.', ok: 'Merge' })) ? 'merge' : null;
  if (!mode) return;
  try { const n = await db.importAll(json, mode); await load(); applyTheme(); toast('Import complete', `${n} records (${mode})`); render(); } catch (e) { toast('Import failed', e.message); }
}
async function wipeData() {
  if (!(await confirmDialog({ title: 'Delete all data?', body: 'Removes every workout log, run, measurement and setting on this device. This cannot be undone — export a backup first.', ok: 'Delete everything', danger: true, typeToConfirm: 'DELETE' }))) return;
  await db.wipe(); S.settings = structuredClone(DEFAULT_SETTINGS); S.logs = new Map(); S.runs = []; S.body = []; S.lastWeekSeen = null; applyTheme(); await checkWeekTransition(true); toast('All data deleted'); render();
}

/* =========================================================
   Boot
   ========================================================= */
let clockInt;
async function boot() {
  try { await load(); } catch (e) { $('#view').innerHTML = `<div class="banner warn" style="margin-top:40px"><div><b>Storage unavailable</b>${h(e.message)}. Private browsing can block IndexedDB — open the app in a normal Safari tab.</div></div>`; return; }
  applyTheme(); matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', applyTheme);
  await checkWeekTransition(true); render();
  clockInt = setInterval(() => {
    $$('[data-countdown]').forEach((el) => { el.textContent = fmtCountdown(new Date(Number(el.dataset.countdown))); });
  }, 1000);
  setInterval(() => checkWeekTransition(), 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkWeekTransition(); });
  window.addEventListener('focus', () => checkWeekTransition());
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW registration failed', e));
}
window.addEventListener('error', (e) => console.error(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast('Something went wrong', String(e.reason?.message || e.reason)); });
boot();

// expose for debugging/tests
window.__hyrox = { S, refreshProg, checkWeekTransition, getSession, db };
