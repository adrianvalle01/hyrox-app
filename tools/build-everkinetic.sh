#!/bin/bash
# Builds looping exercise GIFs from Everkinetic start/end illustrations.
# Source: https://github.com/everkinetic/data  (CC BY-SA 4.0). Derived GIFs are
# therefore also licensed CC BY-SA 4.0 — see media/CREDITS.md.
set -euo pipefail
cd "$(dirname "$0")/.."
CACHE=tools/.cache/everkinetic; OUT=media/gif; mkdir -p "$CACHE" "$OUT"
BASE=https://raw.githubusercontent.com/everkinetic/data/main/dist/png
# app-id:everkinetic-id
MAP="bench_press:0042 incline_db_press:0080 seated_shoulder_press:0004 lateral_raise:0018 triceps_pushdown:0206
pull_up:0087 chest_supported_row:0029 lat_pulldown:0096 hammer_curl:0227 back_squat:0122 rdl:0118
bulgarian_split_squat:0147 calf_raise:0282 push_up:0077 dips:0054 side_plank:0113 ab_rollout:0286
front_squat:0138 step_up:0137 seated_cable_row:0025 close_grip_bench:0049 air_bike:0284 deadlift:0099"
for pair in $MAP; do
  id=${pair%%:*}; ek=${pair##*:}
  for f in relaxation tension; do
    [ -s "$CACHE/$ek-$f.png" ] || curl -fsSL -o "$CACHE/$ek-$f.png" "$BASE/$ek-$f.png"
  done
  # A (hold) -> fade -> B (hold) -> fade -> A ; tinted to the app's off-white card colour
  ffmpeg -hide_banner -loglevel error -y \
    -loop 1 -t 1.1 -i "$CACHE/$ek-relaxation.png" -loop 1 -t 1.1 -i "$CACHE/$ek-tension.png" -loop 1 -t 0.75 -i "$CACHE/$ek-relaxation.png" \
    -filter_complex "\
[0:v]format=rgb24,scale=340:340:force_original_aspect_ratio=decrease,pad=360:360:(ow-iw)/2:(oh-ih)/2:white,fps=12,setsar=1[a];\
[1:v]format=rgb24,scale=340:340:force_original_aspect_ratio=decrease,pad=360:360:(ow-iw)/2:(oh-ih)/2:white,fps=12,setsar=1[b];\
[2:v]format=rgb24,scale=340:340:force_original_aspect_ratio=decrease,pad=360:360:(ow-iw)/2:(oh-ih)/2:white,fps=12,setsar=1[c];\
[a][b]xfade=transition=fade:duration=0.35:offset=0.75[ab];[ab][c]xfade=transition=fade:duration=0.35:offset=1.5,\
lutrgb=r='val*244/255':g='val*244/255':b='val*239/255',split[x][y];[x]palettegen=max_colors=16:stats_mode=full[p];[y][p]paletteuse=dither=bayer:bayer_scale=4" \
    -loop 0 "$OUT/$id.gif"
  printf "%-24s %s\n" "$id" "$(du -h "$OUT/$id.gif" | cut -f1)"
done
