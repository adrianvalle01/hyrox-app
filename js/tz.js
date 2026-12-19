// Calendar + weekly activation logic, evaluated in an IANA time zone
// (America/Monterrey by default) via Intl — never a hard-coded UTC offset.
export const DEFAULT_TZ = 'America/Monterrey';
const DAY = 86400000, WEEK = 7 * DAY;
export const ACTIVATION_HOUR = 9; // Monday 09:00 local

const fmtCache = new Map();
function fmt(tz) {
  if (!fmtCache.has(tz)) fmtCache.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short' }));
  return fmtCache.get(tz);
}
/** Wall-clock parts of an instant in a time zone. */
export function zonedParts(date, tz = DEFAULT_TZ) {
  const o = {}; for (const p of fmt(tz).formatToParts(date)) o[p.type] = p.value;
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(o.weekday);
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd };
}
/** Wall-clock time expressed as a UTC epoch number (for arithmetic on local dates). */
export const wallMs = (p) => Date.UTC(p.y, p.m - 1, p.d, p.h || 0, p.mi || 0, p.s || 0);
export const parseISODate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return { y, m, d }; };
export const isoOf = (p) => `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
export const addDaysISO = (iso, n) => { const t = new Date(wallMs(parseISODate(iso)) + n * DAY); return isoOf({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }); };
/** Convert a wall-clock time in tz to a real instant (handles DST if the zone ever has it). */
export function zonedToInstant(p, tz = DEFAULT_TZ) {
  let guess = wallMs(p);
  for (let i = 0; i < 3; i++) { const q = zonedParts(new Date(guess), tz); const diff = wallMs(p) - wallMs(q); if (!diff) break; guess += diff; }
  return new Date(guess);
}

/**
 * Program state at instant `now`.
 * - activeWeek: changes exactly at Monday 09:00 local. 0 = before Week 1, totalWeeks+1 = program finished.
 * - calendarWeek: week that today's *date* belongs to (Mon–Sun), used for the Monday-morning pre-activation window.
 */
export function programState(now, { startISO, raceISO, tz = DEFAULT_TZ, totalWeeks = 17, manualWeek = null }) {
  const p = zonedParts(now, tz);
  const nowW = wallMs(p);
  const start = parseISODate(startISO);
  const startW = Date.UTC(start.y, start.m - 1, start.d, ACTIVATION_HOUR);
  const startDay = Date.UTC(start.y, start.m - 1, start.d);
  const todayDay = Date.UTC(p.y, p.m - 1, p.d);
  const race = parseISODate(raceISO);
  const raceDay = Date.UTC(race.y, race.m - 1, race.d);

  let autoWeek = nowW < startW ? 0 : Math.floor((nowW - startW) / WEEK) + 1;
  const calendarWeek = todayDay < startDay ? 0 : Math.floor((todayDay - startDay) / WEEK) + 1;
  const finished = todayDay > raceDay;
  if (autoWeek > totalWeeks) autoWeek = finished ? totalWeeks + 1 : totalWeeks;
  const activeWeek = manualWeek ? manualWeek : autoWeek;

  // next activation instant (Monday 09:00 local of week activeWeek+1)
  let nextActivation = null;
  if (!manualWeek && autoWeek < totalWeeks) {
    const nw = startW + autoWeek * WEEK; const t = new Date(nw);
    nextActivation = zonedToInstant({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: ACTIVATION_HOUR, mi: 0, s: 0 }, tz);
  }
  // Monday before 09:00: the new calendar week has begun but is not yet activated.
  const pendingActivation = !manualWeek && calendarWeek > autoWeek && calendarWeek <= totalWeeks;
  return {
    now, tz, parts: p, todayISO: isoOf(p), weekday: p.wd,
    activeWeek, autoWeek, calendarWeek, pendingActivation, nextActivation,
    daysToRace: Math.round((raceDay - todayDay) / DAY), isRaceDay: todayDay === raceDay, finished,
    beforeStart: autoWeek === 0 && !manualWeek,
  };
}
/** Monday ISO date of a program week. */
export const weekStartISO = (startISO, w) => addDaysISO(startISO, (w - 1) * 7);
export const dateOfSession = (startISO, w, d) => addDaysISO(startISO, (w - 1) * 7 + d);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const prettyDate = (iso, withYear = false) => { const { y, m, d } = parseISODate(iso); return `${MONTHS[m - 1]} ${d}${withYear ? ', ' + y : ''}`; };
export const prettyRange = (startISO, w) => { const a = weekStartISO(startISO, w), b = addDaysISO(a, 6); return `${prettyDate(a)} – ${prettyDate(b, true)}`; };
export function formatInTz(date, tz, opts) { return new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).format(date); }
