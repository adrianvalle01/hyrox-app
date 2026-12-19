// Checks every one of the 119 sessions builds, references a known exercise, and that weeks differ.
import { getWeek, TYPE_LABEL } from '../js/plan.js';
import { EXERCISES } from '../js/exercises.js';
let fail = 0; const sigs = new Set();
for (let w = 1; w <= 17; w++) {
  const ss = getWeek(w);
  if (ss.length !== 7) { console.log('FAIL week', w, 'has', ss.length, 'sessions'); fail++; }
  const sig = JSON.stringify(ss.map((s) => s.blocks.map((b) => (b.items || []).map((i) => [i.ex, i.sets, i.reps, i.m, i.km, i.desc, i.rpe]))));
  sigs.add(sig);
  for (const s of ss) for (const b of s.blocks) for (const i of b.items || []) if (!EXERCISES[i.ex]) { console.log('FAIL unknown exercise', i.ex, 'in', s.key); fail++; }
  console.log(`W${String(w).padStart(2)} ` + ss.map((s) => `${TYPE_LABEL[s.type]}:${s.minutesLow ? s.minutesLow + '-' + s.minutesHigh : s.minutes}m`).join(' | '));
}
if (sigs.size !== 17) { console.log('FAIL: some weeks are identical'); fail++; }
console.log(fail ? `${fail} FAILURES` : 'ALL PASS (17 distinct weeks, 119 sessions)'); process.exit(fail ? 1 : 0);
