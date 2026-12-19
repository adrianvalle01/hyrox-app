# Media credits & licenses

All demonstration media is bundled locally in `media/gif/` (no hot-linked URLs).

## Strength exercise GIFs — Everkinetic (CC BY-SA 4.0)

The following GIFs are **adapted** from the start/end illustrations of the
[Everkinetic exercise data set](https://github.com/everkinetic/data), licensed under
[Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Changes: the two frames were cross-faded into a looping animation, rescaled and tinted
to the app's off-white card colour (`tools/build-everkinetic.sh`).
The derived GIFs are distributed under the same CC BY-SA 4.0 license.

| App file | Everkinetic id / name |
|---|---|
| bench_press.gif | 0042 bench-press |
| incline_db_press.gif | 0080 incline-dumbbell-press |
| seated_shoulder_press.gif | 0004 seated-military-press |
| lateral_raise.gif | 0018 lateral-dumbbell-raises |
| triceps_pushdown.gif | 0206 triceps-pushdown-with-rope-and-cable |
| pull_up.gif | 0087 pull-ups |
| chest_supported_row.gif | 0029 t-bar-rows (chest-supported) |
| lat_pulldown.gif | 0096 v-bar-pull-down |
| hammer_curl.gif | 0227 biceps-hammer-curl-with-dumbbell |
| back_squat.gif | 0122 barbell-squat |
| rdl.gif | 0118 romanian-dead-lift |
| bulgarian_split_squat.gif | 0147 one-leg-squat-with-barbell (rear foot elevated) |
| calf_raise.gif | 0282 standing-calf-raises-using-machine |
| push_up.gif | 0077 push-ups |
| dips.gif | 0054 chest-dips |
| side_plank.gif | 0113 side-plank |
| ab_rollout.gif | 0286 ab-rollout-on-knees-with-barbell |
| front_squat.gif | 0138 front-squat-with-barbell |
| step_up.gif | 0137 step-ups-with-dumbbells |
| seated_cable_row.gif | 0025 seated-cable-rows |
| close_grip_bench.gif | 0049 close-grip-barbell-bench-press |
| air_bike.gif | 0284 air-bike |
| deadlift.gif | 0099 barbell-dead-lifts |

## HYROX, running, agility & recovery GIFs — original

No openly licensed, verifiable animated demos were found for the HYROX stations
(sled push/pull, SkiErg, wall balls, burpee broad jumps, sandbag lunges, farmer's carry,
rowing) or for the agility drills, so these were created from scratch for this app with
`tools/anim.js` (a small stick-figure renderer + ffmpeg):

run, walk, farmers_carry, sled_push, sled_pull, kb_swing, wall_ball, mb_slam, rot_throw,
box_jump, broad_jump, bbj, sandbag_lunge, skierg, row, face_pull, hanging_leg_raise,
mobility, lateral_shuffle, agility_ladder (top-down), cone_drill (top-down 5-10-5).

## Rejected source

`yuhonas/free-exercise-db` was evaluated but **not used**: its README states that the
images' copyright status is unclear ("Do not assume they are public domain").
