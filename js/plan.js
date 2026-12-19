// 17-week HYROX periodization. Every session is generated from explicit
// week-by-week tables so volume, intensity, intervals, station volume and
// duration change across the block (accumulation -> deload -> specific -> taper).

export const TOTAL_WEEKS = 17;
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const PHASES = [
  { id: 'foundation', name: 'Foundation', weeks: [1, 2, 3], color: '#C6F432', goal: 'Learn stations, transitions & running technique. Build the aerobic base.' },
  { id: 'deload1', name: 'Deload', weeks: [4], color: '#7DD3FC', goal: 'Absorb training. ~40% less volume, lower intensity.' },
  { id: 'build', name: 'Build', weeks: [5, 6, 7], color: '#C6F432', goal: 'Longer runs and more combined stations at race loads.' },
  { id: 'deload2', name: 'Deload', weeks: [8], color: '#7DD3FC', goal: 'Recover and consolidate.' },
  { id: 'specific', name: 'Specific Build', weeks: [9, 10, 11], color: '#FACC15', goal: 'More 1 km segments and station combinations; compromised running.' },
  { id: 'deload3', name: 'Deload', weeks: [12], color: '#7DD3FC', goal: 'Recover before the race-specific block.' },
  { id: 'peak', name: 'Race-Specific Peak', weeks: [13, 14], color: '#FB923C', goal: 'Race-pace work and one controlled full simulation ~3 weeks out.' },
  { id: 'reduce', name: 'Volume Reduction', weeks: [15], color: '#A78BFA', goal: 'Cut volume, keep some intensity.' },
  { id: 'taper', name: 'Taper', weeks: [16], color: '#A78BFA', goal: 'Short, sharp sessions. Freshness first.' },
  { id: 'race', name: 'Race Week', weeks: [17], color: '#F472B6', goal: 'Minimal activation. Arrive fresh on April 18.' },
];
export const phaseOf = (w) => PHASES.find((p) => p.weeks.includes(w)) || PHASES[0];
export const isDeload = (w) => [4, 8, 12].includes(w);

// HYROX race order
export const STATIONS = [
  { ex: 'skierg', full: 1000, unit: 'm', step: 50, min: 4.5 },
  { ex: 'sled_push', full: 50, unit: 'm', step: 12.5, min: 3.5, load: 'sledPush' },
  { ex: 'sled_pull', full: 50, unit: 'm', step: 12.5, min: 4.5, load: 'sledPull' },
  { ex: 'bbj', full: 80, unit: 'm', step: 10, min: 5 },
  { ex: 'row', full: 1000, unit: 'm', step: 50, min: 4.5 },
  { ex: 'farmers_carry', full: 200, unit: 'm', step: 25, min: 2, load: 'farmers' },
  { ex: 'sandbag_lunges', full: 100, unit: 'm', step: 10, min: 4.5, load: 'sandbag' },
  { ex: 'wall_ball', full: 100, unit: 'reps', step: 5, min: 6, load: 'wallBall' },
];

/* ---------- item helpers ---------- */
const lift = (ex, sets, reps, rpe, rest = 90, o = {}) => ({ ex, sets, reps, rpe, rest, load: 'auto', ...o });
const reps = (ex, sets, r, rpe, rest = 60, o = {}) => ({ ex, sets, reps: r, rpe, rest, ...o });
const dist = (ex, sets, m, rpe, rest = 60, o = {}) => ({ ex, sets, m, rpe, rest, ...o });
const hold = (ex, sets, sec, rest = 30, o = {}) => ({ ex, sets, sec, rest, rpe: null, ...o });
const easyRun = (min, o = {}) => ({ ex: 'run_easy', sets: 1, min, rpe: '3–4', rest: 0, desc: `${min} min easy / Zone 2`, ...o });
const intervals = (n, desc, workMin, recMin, rpe, o = {}) => ({ ex: 'run_intervals', sets: n, desc, workMin, recMin, rpe, rest: Math.round(recMin * 60), ...o });

/* ---------- MONDAY: PUSH ---------- */
const PUSH = {
  1: { i: [lift('bench_press', 3, '6–8', 7, 150), lift('incline_db_press', 3, '8–10', 7, 120), lift('seated_shoulder_press', 2, '8–10', 7, 90), lift('lateral_raise', 3, '12–15', 8, 60), lift('triceps_pushdown', 2, '10–15', 8, 60)], run: 15 },
  2: { i: [lift('bench_press', 3, '6–8', 7.5, 150), lift('incline_db_press', 3, '8–10', 7.5, 120), lift('seated_shoulder_press', 3, '8–10', 7.5, 90), lift('lateral_raise', 3, '12–15', 8, 60), lift('triceps_pushdown', 3, '10–15', 8, 60)], run: 15 },
  3: { i: [lift('bench_press', 4, '6', 8, 150), lift('incline_db_press', 3, '8', 8, 120), lift('seated_shoulder_press', 3, '8', 8, 90), lift('lateral_raise', 3, '12–15', 8.5, 60), lift('triceps_pushdown', 3, '10–12', 8.5, 60)], run: 20 },
  4: { i: [lift('bench_press', 2, '6', 6, 120), lift('incline_db_press', 2, '8', 6, 90), lift('seated_shoulder_press', 2, '8', 6, 90), lift('lateral_raise', 2, '15', 7, 60), lift('triceps_pushdown', 2, '12', 7, 60)], run: 15 },
  5: { i: [lift('bench_press', 4, '5–6', 7.5, 150), lift('incline_db_press', 3, '8', 7.5, 120), lift('seated_shoulder_press', 3, '6–8', 7.5, 90), lift('lateral_raise', 3, '12–15', 8, 60), lift('triceps_pushdown', 2, '10–12', 8, 60), reps('push_up', 2, '12', 7, 60)], run: 20 },
  6: { i: [lift('bench_press', 4, '5', 8, 180), lift('incline_db_press', 3, '6–8', 8, 120), lift('seated_shoulder_press', 3, '6–8', 8, 90), lift('lateral_raise', 3, '12–15', 8, 60), reps('dips', 2, '8–10', 8, 90)], run: 20 },
  7: { i: [lift('bench_press', 5, '4', 8, 180), lift('incline_db_press', 3, '6–8', 8, 120), lift('seated_shoulder_press', 3, '6', 8, 90), lift('lateral_raise', 3, '12–15', 8, 60), lift('triceps_pushdown', 2, '12', 8, 60), reps('push_up', 2, '15', 7, 60)], run: 20 },
  8: { i: [lift('bench_press', 2, '5', 6, 120), lift('incline_db_press', 2, '8', 6, 90), lift('seated_shoulder_press', 2, '8', 6, 90), lift('lateral_raise', 2, '15', 7, 60), lift('triceps_pushdown', 2, '12', 7, 60)], run: 15 },
  9: { i: [lift('bench_press', 4, '4', 8, 180), lift('incline_db_press', 3, '8', 7.5, 120), lift('seated_shoulder_press', 3, '8', 7.5, 90), lift('lateral_raise', 3, '15', 8, 60), reps('dips', 2, '10', 8, 90)], run: 20 },
  10: { i: [lift('bench_press', 4, '3–4', 8.5, 180), lift('incline_db_press', 3, '6–8', 8, 120), lift('seated_shoulder_press', 3, '6–8', 8, 90), lift('lateral_raise', 3, '15', 8, 60), lift('triceps_pushdown', 2, '12', 8, 60), reps('push_up', 2, '20', 7, 60)], run: 20 },
  11: { i: [lift('bench_press', 3, '3', 8.5, 180), lift('bench_press', 1, '8', 7, 120, { note: 'Back-off set at ~80% of today’s top set.' }), lift('incline_db_press', 3, '8', 8, 120), lift('seated_shoulder_press', 2, '8', 8, 90), lift('lateral_raise', 3, '15', 8, 60), reps('dips', 2, '10', 8, 90)], run: 15 },
  12: { i: [lift('bench_press', 2, '5', 6, 120), lift('incline_db_press', 2, '8', 6, 90), lift('seated_shoulder_press', 2, '8', 6, 90), lift('lateral_raise', 2, '15', 7, 60)], run: 15 },
  13: { i: [lift('bench_press', 3, '4', 8, 180), lift('incline_db_press', 2, '8', 7.5, 120), lift('seated_shoulder_press', 2, '8', 7.5, 90), lift('lateral_raise', 2, '15', 8, 60), lift('triceps_pushdown', 2, '12', 8, 60)], run: 15 },
  14: { i: [lift('bench_press', 3, '3', 8, 180), lift('incline_db_press', 2, '8', 7, 120), lift('lateral_raise', 2, '15', 7.5, 60), reps('push_up', 2, '15', 7, 60)], run: 0 },
  15: { i: [lift('bench_press', 3, '5', 7, 150), lift('incline_db_press', 2, '8', 7, 120), lift('seated_shoulder_press', 2, '8', 7, 90), lift('lateral_raise', 2, '15', 7.5, 60)], run: 15 },
  16: { i: [lift('bench_press', 2, '4', 7, 150), lift('incline_db_press', 2, '8', 6.5, 90), lift('lateral_raise', 2, '12', 7, 60)], run: 15 },
  17: { i: [lift('bench_press', 2, '3', 6, 120, { note: 'Crisp and fast. Nothing heavy this week.' }), reps('push_up', 2, '10', 5, 60), lift('lateral_raise', 1, '15', 6, 60)], run: 15, strides: true },
};

/* ---------- TUESDAY: PULL + INTERVALS ---------- */
const PULL = {
  1: { i: [lift('pull_up', 3, '6–8', 7, 105), lift('chest_supported_row', 3, '8–10', 7, 75), lift('lat_pulldown', 2, '10–12', 7.5, 75), lift('face_pull', 2, '12–15', 7, 30), lift('hammer_curl', 2, '10–12', 8, 30)], run: intervals(6, '6 × 2:00 fast / 2:00 easy jog', 2, 2, '8') },
  2: { i: [lift('pull_up', 3, '6–8', 7.5, 105), lift('chest_supported_row', 3, '8–10', 7.5, 75), lift('lat_pulldown', 2, '10–12', 8, 75), lift('face_pull', 2, '12–15', 7, 30), lift('hammer_curl', 2, '10–12', 8, 30)], run: intervals(7, '7 × 2:00 fast / 2:00 easy jog', 2, 2, '8') },
  3: { i: [lift('pull_up', 4, '6', 8, 105), lift('chest_supported_row', 3, '8', 8, 75), lift('lat_pulldown', 2, '10', 8, 75), lift('face_pull', 2, '15', 7, 30), lift('hammer_curl', 2, '10', 8, 30)], run: intervals(5, '5 × 3:00 fast / 2:00 easy jog', 3, 2, '8') },
  4: { i: [lift('pull_up', 2, '6', 6, 105), lift('chest_supported_row', 2, '8', 6, 75), lift('face_pull', 2, '15', 6, 30)], run: intervals(4, '4 × 2:00 steady-fast / 2:00 jog (deload)', 2, 2, '7') },
  5: { i: [lift('pull_up', 4, '5', 7.5, 105), lift('chest_supported_row', 3, '8', 7.5, 75), lift('lat_pulldown', 2, '10', 8, 75), lift('face_pull', 2, '15', 7, 30), lift('hammer_curl', 2, '10', 8, 30)], run: intervals(5, '5 × 800 m / 2:00 easy jog', 3.5, 2, '8') },
  6: { i: [lift('pull_up', 4, '5', 8, 105), lift('chest_supported_row', 3, '8', 8, 75), lift('seated_cable_row', 2, '10', 8, 75), lift('face_pull', 2, '15', 7, 30), lift('hammer_curl', 2, '12', 8, 30)], run: intervals(6, '6 × 800 m / 1:45 easy jog', 3.5, 1.75, '8') },
  7: { i: [lift('pull_up', 4, '4–5', 8, 105), lift('chest_supported_row', 3, '6–8', 8, 75), lift('lat_pulldown', 2, '10', 8, 75), lift('face_pull', 2, '15', 7, 30)], run: intervals(4, '4 × 1 km / 2:00 easy jog', 4.5, 2, '8') },
  8: { i: [lift('pull_up', 2, '5', 6, 105), lift('chest_supported_row', 2, '8', 6, 75), lift('face_pull', 2, '15', 6, 30)], run: intervals(3, '3 × 1 km comfortably hard / 2:00 jog (deload)', 4.5, 2, '7') },
  9: { i: [lift('pull_up', 3, '5', 8, 105), lift('chest_supported_row', 3, '8', 8, 75), lift('face_pull', 2, '15', 7, 30)], run: intervals(5, '5 × 1 km / 1:45 easy jog', 4.5, 1.75, '8') },
  10: { i: [lift('pull_up', 3, '4–5', 8, 105), lift('chest_supported_row', 3, '8', 8, 75), lift('face_pull', 2, '15', 7, 30)], run: intervals(6, '6 × 1 km / 1:30 easy jog', 4.5, 1.5, '8') },
  11: { i: [lift('pull_up', 3, '4', 8.5, 105), lift('chest_supported_row', 2, '8', 8, 75), lift('hammer_curl', 2, '10', 8, 30)], run: intervals(4, '4 × 1.5 km at threshold / 2:00 easy jog', 7, 2, '8') },
  12: { i: [lift('pull_up', 2, '5', 6, 105), lift('chest_supported_row', 2, '8', 6, 75), lift('face_pull', 2, '15', 6, 30)], run: intervals(3, '3 × 1 km relaxed / 2:00 jog (deload)', 4.5, 2, '7') },
  13: { i: [lift('pull_up', 3, '5', 7.5, 105), lift('chest_supported_row', 2, '8', 7.5, 75), lift('face_pull', 2, '15', 7, 30)], run: intervals(6, '6 × 1 km at goal HYROX run pace / 1:00 jog', 4.5, 1, '8') },
  14: { i: [lift('pull_up', 3, '4', 7.5, 105), lift('chest_supported_row', 2, '8', 7.5, 75), lift('face_pull', 2, '15', 7, 30)], run: intervals(4, '4 × 1 km at goal HYROX run pace / 1:30 jog', 4.5, 1.5, '8') },
  15: { i: [lift('pull_up', 3, '5', 7, 105), lift('chest_supported_row', 2, '8', 7, 75), lift('lat_pulldown', 2, '10', 7, 75), lift('hammer_curl', 2, '10', 7, 30)], run: intervals(5, '5 × 800 m / 1:30 jog', 3.5, 1.5, '8') },
  16: { i: [lift('pull_up', 2, '4', 7, 105), lift('chest_supported_row', 2, '8', 6.5, 75), lift('face_pull', 2, '15', 6, 30)], run: intervals(4, '4 × 600 m sharp / 1:30 jog', 2.5, 1.5, '8') },
  17: { i: [lift('pull_up', 2, '3', 6, 105), lift('face_pull', 2, '15', 5, 30)], run: intervals(4, '4 × 400 m at race pace, relaxed / 2:00 walk-jog', 1.75, 2, '7') },
};

/* ---------- WEDNESDAY: LEGS ---------- */
const LEGS = {
  1: [lift('back_squat', 3, '5', 7, 180), lift('rdl', 3, '8', 7, 120), lift('bulgarian_split_squat', 2, '8 / leg', 7, 90), lift('calf_raise', 2, '12–15', 8, 60), reps('hanging_leg_raise', 2, '12', 7, 60)],
  2: [lift('back_squat', 3, '5', 7.5, 180), lift('rdl', 3, '8', 7.5, 120), lift('bulgarian_split_squat', 2, '8 / leg', 7.5, 90), lift('calf_raise', 3, '12–15', 8, 60), reps('hanging_leg_raise', 3, '12', 7, 60)],
  3: [lift('back_squat', 4, '5', 8, 180), lift('rdl', 3, '8', 7.5, 120), lift('bulgarian_split_squat', 2, '8 / leg', 7.5, 90), lift('calf_raise', 3, '15', 8, 60), reps('hanging_leg_raise', 3, '12', 7.5, 60)],
  4: [lift('back_squat', 2, '5', 6, 150), lift('rdl', 2, '8', 6, 120), lift('bulgarian_split_squat', 1, '8 / leg', 6, 90), lift('calf_raise', 2, '15', 7, 60), reps('hanging_leg_raise', 2, '10', 6, 60)],
  5: [lift('back_squat', 4, '4', 7.5, 180), lift('rdl', 3, '6–8', 7.5, 120), lift('bulgarian_split_squat', 2, '8 / leg', 7.5, 90), lift('calf_raise', 3, '15', 8, 60), reps('hanging_leg_raise', 3, '12', 7.5, 60)],
  6: [lift('back_squat', 4, '4', 8, 180), lift('rdl', 3, '6', 8, 120), lift('bulgarian_split_squat', 2, '8 / leg', 7.5, 90), lift('calf_raise', 3, '15', 8, 60), reps('hanging_leg_raise', 3, '12', 8, 60)],
  7: [lift('back_squat', 3, '3', 8, 210), lift('back_squat', 1, '5', 7, 150, { note: 'Back-off set.' }), lift('rdl', 3, '6', 8, 120), lift('bulgarian_split_squat', 2, '6 / leg', 7.5, 90), lift('calf_raise', 3, '15', 8, 60), reps('hanging_leg_raise', 3, '12', 8, 60)],
  8: [lift('back_squat', 2, '4', 6, 150), lift('rdl', 2, '6', 6, 120), lift('calf_raise', 2, '15', 7, 60), reps('hanging_leg_raise', 2, '10', 6, 60)],
  9: [lift('front_squat', 3, '5', 7.5, 180, { note: 'Variation: upright torso for wall-ball carry-over.' }), lift('rdl', 3, '6', 7.5, 120), lift('bulgarian_split_squat', 2, '8 / leg', 7.5, 90), lift('calf_raise', 3, '15', 8, 60), reps('hanging_leg_raise', 3, '12', 8, 60)],
  10: [lift('front_squat', 3, '4', 8, 180), lift('rdl', 3, '6', 7.5, 120), lift('bulgarian_split_squat', 2, '6 / leg', 7.5, 90), lift('calf_raise', 3, '15', 8, 60), reps('hanging_leg_raise', 3, '12', 8, 60)],
  11: [lift('back_squat', 3, '3', 8, 210), lift('rdl', 2, '6', 7.5, 120), lift('bulgarian_split_squat', 2, '6 / leg', 7, 90), lift('calf_raise', 2, '15', 8, 60), reps('hanging_leg_raise', 3, '12', 8, 60)],
  12: [lift('back_squat', 2, '3', 6, 150), lift('rdl', 2, '5', 6, 120), lift('calf_raise', 2, '15', 7, 60), reps('hanging_leg_raise', 2, '10', 6, 60)],
  13: [lift('back_squat', 3, '3', 7.5, 180), lift('rdl', 2, '5', 7, 120), lift('bulgarian_split_squat', 2, '6 / leg', 7, 90), lift('calf_raise', 2, '15', 7.5, 60), reps('hanging_leg_raise', 2, '12', 7, 60)],
  14: [lift('back_squat', 2, '3', 7, 180), lift('rdl', 2, '5', 7, 120), lift('calf_raise', 2, '15', 7, 60), reps('hanging_leg_raise', 2, '12', 7, 60)],
  15: [lift('back_squat', 3, '3', 7, 180), lift('rdl', 2, '5', 7, 120), lift('bulgarian_split_squat', 1, '6 / leg', 7, 90), lift('calf_raise', 2, '15', 7, 60), reps('hanging_leg_raise', 2, '12', 7, 60)],
  16: [lift('back_squat', 2, '3', 6.5, 150), lift('rdl', 1, '5', 6, 120), lift('calf_raise', 2, '12', 6, 60), reps('hanging_leg_raise', 2, '10', 6, 60)],
  17: [lift('back_squat', 2, '3', 5.5, 120, { note: 'Light — about 60% of your usual working weight.' }), lift('calf_raise', 1, '15', 5, 60), reps('hanging_leg_raise', 2, '10', 5, 60), { ex: 'mobility', sets: 1, min: 10, rest: 0, desc: '10 min mobility flow' }],
};

/* ---------- THURSDAY: FUNCTIONAL 1 (athletic development) ---------- */
function func1(w) {
  const T = {
    //      ladder cone shuffle box   broad slam rot  kb     sledPush        z2
    1: [4, 4, [3, '10 m'], [3, 4], [2, 3], [3, 8], [2, 5], [3, 12], [3, 15, 0.4], 15],
    2: [5, 5, [3, '15 m'], [3, 5], [3, 3], [3, 10], [2, 6], [3, 15], [4, 15, 0.5], 15],
    3: [5, 6, [4, '15 m'], [4, 4], [3, 4], [3, 10], [3, 6], [4, 15], [4, 20, 0.55], 15],
    4: [3, 3, [2, '10 m'], [2, 3], null, [2, 8], null, [2, 12], null, 20],
    5: [5, 6, [4, '15 m'], [3, 5], [3, 4], [3, 12], [3, 6], [3, 20], [4, 20, 0.6], 15],
    6: [5, 6, [4, '20 m'], [4, 4], [3, 4], [3, 12], [3, 8], [3, 20], [4, 25, 0.65], 20],
    7: [4, 6, [4, '20 m'], [3, 4], [3, 3], [3, 10], [3, 8], [3, 15], [3, 25, 0.7], 15],
    8: [3, 3, [2, '10 m'], [2, 3], null, [2, 8], null, [2, 12], null, 20],
    9: [4, 5, [3, '20 m'], [3, 4], [3, 3], [3, 12], [3, 6], [3, 20], [4, 25, 0.7], 15],
    10: [4, 5, [3, '20 m'], [3, 4], [2, 3], [3, 12], [2, 8], [3, 20], [3, 25, 0.75], 15],
    11: [4, 4, [3, '15 m'], [3, 3], [2, 3], [3, 10], [2, 6], [3, 15], [3, 25, 0.75], 15],
    12: [3, 3, [2, '10 m'], [2, 3], null, [2, 8], null, [2, 12], null, 20],
    13: [3, 4, [3, '15 m'], [3, 3], [2, 3], [3, 10], [2, 6], [3, 15], [3, 25, 0.8], 15],
    14: [3, 4, [2, '15 m'], [2, 3], null, [2, 10], null, [2, 15], null, 20],
    15: [3, 4, [2, '15 m'], [2, 3], null, [2, 10], [2, 5], [2, 15], [2, 25, 0.7], 15],
    16: [2, 3, [2, '10 m'], [2, 3], null, [2, 8], null, [2, 12], null, 15],
    17: [2, 0, null, null, null, null, null, null, null, 20],
  }[w];
  const [lad, cone, sh, box, broad, slam, rot, kb, sled, z2] = T;
  const agility = [reps('agility_ladder', 1, `1 pass`, 6, 30, { sets: lad, work: 15 })];
  if (cone) agility.push(reps('cone_drill', cone, '1 rep (5-10-5)', 8, 60, { work: 8 }));
  if (sh) agility.push(reps('lateral_shuffle', sh[0], `${sh[1]} each way`, 7, 40, { work: 15 }));
  const power = [];
  if (box) power.push(reps('box_jump', box[0], `${box[1]}`, 7, 75, { work: 15, note: 'Step down every rep.' }));
  if (broad) power.push(reps('broad_jump', broad[0], `${broad[1]}`, 7, 75, { work: 15 }));
  if (slam) power.push(reps('mb_slam', slam[0], `${slam[1]}`, 7, 30, { work: 25, load: 'Med ball 6–10 kg', note: 'Circuit with throws and swings.' }));
  if (rot) power.push(reps('rot_throw', rot[0], `${rot[1]} / side`, 7, 30, { work: 30, load: 'Med ball 4–6 kg' }));
  if (kb) power.push(lift('kb_swing', kb[0], `${kb[1]}`, 7, 45, { work: 35 }));
  const contacts = (box ? box[0] * box[1] : 0) + (broad ? broad[0] * broad[1] : 0);
  const blocks = [
    { name: 'Warm-up', note: 'Dynamic warm-up 8 min: skips, leg swings, hip openers, 2 × 20 s build-ups.' },
    { name: 'Agility & coordination', items: agility },
  ];
  if (power.length) blocks.push({ name: `Power (${contacts} jump contacts)`, note: 'Full intent, full recovery. Stop if jump quality drops — Wednesday was leg day.', items: power });
  if (sled) blocks.push({ name: 'Sled technique', items: [dist('sled_push', sled[0], sled[1], 6, 60, { work: 40, load: { station: 'sledPush', pct: sled[2] }, note: 'Technique focus: body angle and quick steps, not a race effort.' })] });
  const runItems = [easyRun(z2)];
  if (w === 17) runItems.push({ ex: 'strides', sets: 4, desc: '4 × 20 s relaxed strides', min: 4, rpe: '6', rest: 60 });
  blocks.push({ name: 'Aerobic', items: runItems });
  return { title: 'Functional 1 · Athletic Development', focus: 'Agility, coordination, explosiveness, deceleration, balance', blocks };
}

/* ---------- FRIDAY: FUNCTIONAL 2 (HYROX conditioning) ---------- */
function func2(w) {
  const S = (ex, sets, m, pct, rpe = '5–6') => dist(ex, sets, m, rpe, 60, pct != null ? { load: { station: STATIONS.find((s) => s.ex === ex).load, pct } } : {});
  const WB = (sets, r, rpe = '5–6') => reps('wall_ball', sets, `${r}`, rpe, 60, { load: { station: 'wallBall', pct: 1 } });
  const core = (sets, sec) => hold('side_plank', sets, sec, 30);
  const T = {
    1: { rpe: '5–6', i: [S('skierg', 3, 250), S('row', 3, 250), S('farmers_carry', 3, '30–40', 0.8), WB(2, 15), S('sandbag_lunges', 2, '10–20', 0.75), core(3, 45)] },
    2: { rpe: '5–6', i: [S('skierg', 4, 250), S('row', 3, 250), S('farmers_carry', 3, 40, 0.9), S('sled_pull', 3, 12.5, 0.5), WB(2, 20), S('sandbag_lunges', 2, 20, 0.85), core(3, 45)] },
    3: { rpe: '6', i: [S('skierg', 4, 300), S('row', 4, 250), S('farmers_carry', 3, 50, 1), S('sled_pull', 3, 12.5, 0.6), WB(3, 15), S('sandbag_lunges', 2, 20, 1), core(3, 45)] },
    4: { rpe: '5', i: [S('skierg', 2, 250), S('row', 2, 250), S('farmers_carry', 2, 40, 0.8), WB(2, 10), core(2, 45)] },
    5: { rpe: '6', i: [S('skierg', 3, 500), S('row', 3, 300), S('farmers_carry', 4, 50, 1), WB(3, 20), S('sandbag_lunges', 2, 25, 1), core(3, 45)] },
    6: { rpe: '5–6', note: 'Saturday hits stations 5–8 — lunges removed today.', i: [S('skierg', 4, 300), S('row', 2, 500), S('farmers_carry', 3, 50, 1), WB(2, 20), dist('bbj', 2, 10, '6', 60, { note: 'Technique only.' }), core(3, 45)] },
    7: { rpe: '5', note: 'Bigger Saturday ahead: reduced volume.', i: [S('skierg', 3, 300), S('row', 3, 300), S('farmers_carry', 3, 40, 1), WB(2, 15), core(3, 45)] },
    8: { rpe: '4–5', i: [S('skierg', 2, 250), S('row', 2, 250), core(2, 45)] },
    9: { rpe: '6', i: [S('skierg', 3, 500), S('row', 2, 500), S('farmers_carry', 3, 50, 1), S('sled_pull', 4, 12.5, 0.75), WB(3, 20), S('sandbag_lunges', 2, 20, 1), core(3, 45)] },
    10: { rpe: '5', note: 'Saturday: 7 × 1 km + stations — keep the legs fresh.', i: [S('skierg', 2, 500), S('row', 2, 500), S('farmers_carry', 2, 50, 1), WB(2, 20), dist('bbj', 2, 10, '6'), core(3, 45)] },
    11: { rpe: '4–5', note: 'Lightest Friday of the block: Saturday is 8 × 1 km.', i: [S('skierg', 2, 400), S('row', 2, 400), S('farmers_carry', 2, 50, 1), WB(1, 25), core(2, 45)] },
    12: { rpe: '4–5', i: [S('skierg', 2, 300), S('row', 2, 300), core(2, 45)] },
    13: { rpe: '6', note: 'Ergs at goal race split, short reps.', i: [S('skierg', 3, 300, null, '7'), S('row', 3, 300, null, '7'), S('farmers_carry', 2, 100, 1), WB(2, 20), core(3, 45)] },
    14: { rpe: '4–5', note: 'Full simulation tomorrow: flush only.', i: [S('skierg', 2, 250, null, '4–5'), S('row', 2, 250, null, '4–5'), core(2, 30), { ex: 'mobility', sets: 1, min: 10, rest: 0, desc: '10 min mobility flow' }] },
    15: { rpe: '5–6', i: [S('skierg', 3, 300), S('row', 3, 300), S('farmers_carry', 2, 50, 1), WB(2, 20), S('sandbag_lunges', 1, 25, 1), core(3, 45)] },
    16: { rpe: '5', i: [S('skierg', 2, 300), S('row', 2, 300), S('farmers_carry', 1, 50, 1), WB(1, 20), core(2, 45)] },
    17: { rpe: '3–4', note: 'Shake-out only. Two days to race day.', i: [easyRun(15), { ex: 'strides', sets: 4, desc: '4 × 20 s strides', min: 4, rpe: '6', rest: 60 }, S('skierg', 1, 250, null, '4'), WB(1, 10, '4'), { ex: 'mobility', sets: 1, min: 10, rest: 0, desc: '10 min mobility flow' }] },
  }[w];
  return { title: 'Functional 2 · HYROX Conditioning', focus: 'Functional strength, muscular endurance, grip, station technique', rpe: T.rpe, note: T.note,
    blocks: [{ name: 'Warm-up', note: '5 min easy row/ski + activation (band pull-aparts, glute bridges, inchworms).' }, { name: 'Station conditioning', note: `Target effort ${T.rpe}. Legs must feel fresh for Saturday.`, items: T.i }] };
}

/* ---------- SATURDAY: HYROX SIMULATION ---------- */
const roundTo = (v, s) => Math.max(s, Math.round(v / s) * s);
function stationItem(idx, frac, loadPct, rpe) {
  const s = STATIONS[idx];
  const amount = roundTo(s.full * frac, s.step);
  const base = { ex: s.ex, sets: 1, rpe, rest: 0, station: idx + 1 };
  if (s.load) base.load = { station: s.load, pct: loadPct };
  return s.unit === 'reps' ? { ...base, reps: `${amount}` } : { ...base, m: amount };
}
function sim(o) {
  const items = [];
  o.stations.forEach((st, i) => {
    items.push({ ex: 'run_compromised', sets: 1, km: o.runs[i] ?? o.runs[0], rpe: o.rpe, rest: 0, desc: `Run ${o.runs[i] ?? o.runs[0]} km` });
    items.push(stationItem(st, o.frac[i] ?? o.frac[0], o.loadPct, o.rpe));
  });
  const runKm = items.filter((x) => x.km).reduce((a, x) => a + x.km, 0);
  const stationMin = o.stations.reduce((a, st, i) => a + STATIONS[st].min * (o.frac[i] ?? o.frac[0]), 0);
  const work = runKm * 5.5 + stationMin + o.stations.length * 0.75 + (o.restMin || 0) * (o.stations.length - 1);
  return { title: o.title, focus: o.focus, rpe: o.rpe, note: o.note, simWorkMin: Math.round(work),
    blocks: [
      { name: 'Warm-up', note: '12 min: 8 min easy jog + drills, then 1–2 easy reps on the first stations.' },
      { name: o.blockName || 'Simulation', note: o.blockNote, items },
      { name: 'Cool-down', note: '8–10 min walk/jog + mobility. Log each split time.' },
    ], est: Math.round(work + 22) };
}
const ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const SIM = {
  1: () => sim({ title: 'Station School A', focus: 'Learn stations 1–4 + running rhythm', runs: [1], stations: [0, 1, 2, 3], frac: [0.5], loadPct: 0.6, rpe: '6', restMin: 2, blockNote: '4 rounds: 1 km easy-moderate run → station at 50% volume, ~60% race load on sleds. 2 min rest between rounds. Learn technique, not speed.' }),
  2: () => sim({ title: 'Station School B', focus: 'Learn stations 5–8', runs: [1], stations: [4, 5, 6, 7], frac: [0.5], loadPct: 0.7, rpe: '6', restMin: 2, blockNote: '4 rounds: 1 km run → station at 50% volume. Practise wall-ball depth and lunge rhythm.' }),
  3: () => sim({ title: 'Transition Practice', focus: 'All 8 stations, short runs, smooth transitions', runs: [0.5], stations: ALL, frac: [0.4], loadPct: 0.8, rpe: '6–7', restMin: 1, blockNote: '8 rounds: 500 m run → station at 40% volume. Rehearse Roxzone: walk in, set up, go.' }),
  4: () => sim({ title: 'Deload Flow', focus: 'Easy movement, technique', runs: [0.5], stations: [0, 2, 4, 7], frac: [0.25], loadPct: 0.6, rpe: '5', restMin: 1, blockNote: '4 rounds: 500 m easy → station at 25% volume.' }),
  5: () => sim({ title: 'Half Simulation · Front Half', focus: '4 × 1 km + stations 1–4 at race load', runs: [1], stations: [0, 1, 2, 3], frac: [0.75], loadPct: 1, rpe: '7', restMin: 0, blockNote: 'Continuous: 1 km → station at 75% volume, race loads. Controlled effort 7.' }),
  6: () => sim({ title: 'Half Simulation · Back Half', focus: '4 × 1 km + stations 5–8 at race load', runs: [1], stations: [4, 5, 6, 7], frac: [0.75], loadPct: 1, rpe: '7', restMin: 0, blockNote: 'Continuous: 1 km → station at 75% volume. Focus on running well off the lunges.' }),
  7: () => sim({ title: '6-Segment Simulation', focus: '6 × 1 km + stations 1–6', runs: [1], stations: [0, 1, 2, 3, 4, 5], frac: [0.75], loadPct: 1, rpe: '7', restMin: 0, blockNote: 'First time combining 6 segments. Even pacing across all runs.' }),
  8: () => sim({ title: 'Deload Simulation', focus: 'Easy technique', runs: [1], stations: [1, 4, 6], frac: [0.5], loadPct: 0.7, rpe: '5–6', restMin: 2, blockNote: '3 rounds: 1 km easy → station at 50% volume.' }),
  9: () => sim({ title: '6-Segment · Full Station Volume', focus: '6 × 1 km + stations 3–8 at 100% volume', runs: [1], stations: [2, 3, 4, 5, 6, 7], frac: [1], loadPct: 1, rpe: '7–7.5', restMin: 0, blockNote: 'Station volume goes to 100%. Runs stay controlled.' }),
  10: () => sim({ title: '7-Segment Simulation', focus: '7 × 1 km + stations 2–8 at 75% volume', runs: [1], stations: [1, 2, 3, 4, 5, 6, 7], frac: [0.75], loadPct: 1, rpe: '7', restMin: 0, blockNote: 'More running segments, station volume back to 75%.' }),
  11: () => sim({ title: '8-Segment Simulation', focus: '8 × 1 km + all stations at 75% volume', runs: [1], stations: ALL, frac: [0.75], loadPct: 1, rpe: '7.5–8', restMin: 0, blockNote: 'Full race structure with reduced station volume. Practise compromised running pace.' }),
  12: () => sim({ title: 'Deload Simulation', focus: 'Easy technique', runs: [1], stations: [0, 3, 5, 7], frac: [0.5], loadPct: 0.7, rpe: '5–6', restMin: 2, blockNote: '4 rounds: 1 km easy → station at 50% volume.' }),
  13: () => sim({ title: 'Race-Pace Back Half', focus: 'Runs 5–8 + stations 5–8 at full volume, race pace', runs: [1], stations: [4, 5, 6, 7], frac: [1], loadPct: 1, rpe: '8', restMin: 0, blockNote: 'Precede with 2 km steady (included in warm-up). The back half is where races are won or lost.' }),
  14: () => sim({ title: 'FULL HYROX SIMULATION', focus: 'All 16 segments, race loads — controlled ~90% effort', runs: [1], stations: ALL, frac: [1], loadPct: 1, rpe: '8', restMin: 0,
    note: 'Three weeks out. Only do the full simulation if you are healthy and recovered — otherwise run the 8 × 1 km + 75% version from Week 11. Not an all-out effort.',
    blockNote: 'Race order, race loads, controlled pacing (effort 8, not maximal). Record every split — this sets your race plan.' }),
  15: () => sim({ title: 'Sharpening Simulation', focus: '4 × 1 km at race pace + stations at 50%', runs: [1], stations: [0, 2, 5, 7], frac: [0.5], loadPct: 1, rpe: '7–8', restMin: 0, blockNote: 'Reduced volume, race intensity.' }),
  16: () => sim({ title: 'Taper Primer', focus: '3 × 1 km race pace + short stations', runs: [1], stations: [1, 4, 7], frac: [0.25], loadPct: 1, rpe: '7', restMin: 1, blockNote: 'Short and sharp. Leave feeling better than when you started.' }),
};
function preRace() {
  return { title: 'Pre-Race Activation', focus: 'Wake the body up. Tomorrow is race day.', rpe: '3–4', est: 25,
    blocks: [{ name: 'Activation', note: 'Keep it under 25 minutes. Check race kit, check-in time, fuel plan.',
      items: [easyRun(10), { ex: 'strides', sets: 3, desc: '3 × 20 s strides', min: 3, rpe: '6', rest: 60 }, reps('wall_ball', 1, '10', '4', 0, { load: { station: 'wallBall', pct: 1 } }), dist('sled_push', 1, 12.5, '4', 0, { load: { station: 'sledPush', pct: 0.5 } }), { ex: 'mobility', sets: 1, min: 8, rest: 0, desc: '8 min mobility' }] }] };
}
function raceDay() {
  const items = [];
  STATIONS.forEach((s, i) => { items.push({ ex: 'run_compromised', sets: 1, km: 1, rest: 0, rpe: 'Race', desc: `Run ${i + 1} · 1 km` }); items.push(stationItem(i, 1, 1, 'Race')); });
  return { title: 'HYROX RACE DAY', focus: 'April 18, 2027 — execute the plan', rpe: 'Race', est: 90,
    blocks: [
      { name: 'Before the start', note: 'Familiar breakfast 3 h before. 10 min easy jog + 3 strides + a few station reps 20–30 min before your heat.' },
      { name: 'Race — log your splits', note: 'Start the first run slower than you think. Settle by station 2. Use Roxzone to breathe.', items },
      { name: 'After', note: 'Walk, refuel, rehydrate. Celebrate.' },
    ] };
}

/* ---------- SUNDAY ---------- */
function rest(w) {
  return { title: 'Rest & Recovery', focus: 'Recovery is training. No hard sessions.', rpe: '1–2', est: 0,
    blocks: [{ name: 'Recovery checklist', note: 'Optional and light. Sleep 8+ h, protein ~1.8–2.2 g/kg spread over the day, hydrate (electrolytes in Monterrey heat).',
      items: [{ ex: 'walk', sets: 1, min: 30, rest: 0, desc: '20–40 min easy walk' }, { ex: 'mobility', sets: 1, min: 15, rest: 0, desc: '15–20 min mobility flow' }] }] };
}

/* ---------- session assembly ---------- */
function strengthSession(type, w) {
  if (type === 'push') {
    const d = PUSH[w];
    const blocks = [{ name: 'Warm-up', note: '6–8 min: band work, push-ups, 2–3 ramp-up sets of bench press.' }, { name: 'Strength · ~35–40 min', items: d.i }];
    if (d.run) blocks.push({ name: 'Optional easy run', note: 'Only if recovery is good (legs fresh, sleep OK). Skip it freely in heavy weeks.', items: [easyRun(d.run, { optional: true }), ...(d.strides ? [{ ex: 'strides', sets: 4, desc: '4 × 20 s strides', min: 4, rpe: '6', rest: 60, optional: true }] : [])] });
    return { title: 'Push · Upper Strength', focus: 'Upper-body strength, hypertrophy & muscle maintenance', blocks };
  }
  if (type === 'pull') {
    const d = PULL[w];
    return { title: 'Pull + Running Intervals', focus: 'Back & grip strength, running speed', blocks: [
      { name: 'Running intervals (priority — do these first)', note: 'Warm-up 10 min easy + 4 strides. Cool-down 5–8 min. If short on time, cut strength accessories — never the run.', items: [d.run] },
      { name: 'Strength', note: 'Superset face pulls with hammer curls to save time.', items: d.i },
    ] };
  }
  const d = LEGS[w];
  return { title: 'Legs · Lower Strength', focus: 'Lower-body strength without soreness that compromises HYROX work', blocks: [
    { name: 'Warm-up', note: 'Bike 5 min, hip/ankle mobility, ramp-up squats.' },
    { name: 'Strength · effort 7–8, 2–3 reps in reserve', note: 'Never train to failure. If Saturday ahead is big, stay at the low end of the effort range.', items: d },
  ] };
}

const ITEM_TIME = (it) => {
  if (it.min) return it.min + (it.sets > 1 ? (it.sets * (it.rest || 0)) / 60 : 0);
  if (it.ex === 'run_intervals') return 10 + it.sets * (it.workMin + it.recMin) + 6;
  if (it.km) return it.km * 5.5;
  if (it.sec) return it.sets * (it.sec + (it.rest || 30)) / 60;
  if (it.m && ['skierg', 'row'].includes(it.ex)) return it.sets * ((Number(it.m) / 1000) * 4.5 + (it.rest || 60) / 60);
  if (it.m) return it.sets * ((it.work ?? 60) + (it.rest ?? 60)) / 60;
  return it.sets * ((it.work ?? 45) + (it.rest ?? 60)) / 60;
};
export function estimateMinutes(s) {
  if (s.est != null) return s.est;
  let t = 0;
  for (const b of s.blocks) { if (b.name === 'Warm-up') t += 8; for (const it of b.items || []) if (!it.optional) t += ITEM_TIME(it); }
  return Math.round(t / 5) * 5;
}
export function optionalMinutes(s) {
  let t = 0; for (const b of s.blocks) for (const it of b.items || []) if (it.optional) t += ITEM_TIME(it); return Math.round(t);
}

const TYPES = ['push', 'pull', 'legs', 'func1', 'func2', 'sim', 'rest'];
export const TYPE_LABEL = { push: 'Push', pull: 'Pull', legs: 'Legs', func1: 'Functional 1', func2: 'Functional 2', sim: 'HYROX Sim', rest: 'Rest', race: 'Race' };

const cache = new Map();
export function getSession(week, day) {
  const key = `w${week}d${day}`;
  if (cache.has(key)) return cache.get(key);
  let type = TYPES[day]; let s;
  if (type === 'push' || type === 'pull' || type === 'legs') s = strengthSession(type, week);
  else if (type === 'func1') s = func1(week);
  else if (type === 'func2') s = func2(week);
  else if (type === 'sim') s = week === 17 ? preRace() : SIM[week]();
  else if (week === 17) { s = raceDay(); type = 'race'; }
  else s = rest(week);
  // stable item keys for logging
  let n = 0; for (const b of s.blocks) for (const it of b.items || []) it.key = `${n++}-${it.ex}`;
  const out = { key, week, day, type, ...s, phase: phaseOf(week).name };
  out.minutes = estimateMinutes(out);
  out.optionalMin = optionalMinutes(out);
  if (type === 'sim' && week < 17) { out.minutesLow = Math.round(out.minutes * 0.9 / 5) * 5; out.minutesHigh = Math.round(out.minutes * 1.15 / 5) * 5; }
  cache.set(key, out);
  return out;
}
export const getWeek = (w) => Array.from({ length: 7 }, (_, d) => getSession(w, d));
export const sessionItems = (s) => s.blocks.flatMap((b) => b.items || []);
export const plannedSets = (s) => sessionItems(s).filter((i) => !i.optional).reduce((a, i) => a + (i.sets || 1), 0);
