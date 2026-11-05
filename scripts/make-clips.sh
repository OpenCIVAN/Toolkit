#!/usr/bin/env bash
# SPDX-License-Identifier: BSD-3-Clause
# Regenerates the M0.5 test clips in apps/client/public/clips/ (needs ffmpeg with libx264).
#
# Format matches what NVENC will emit later: H.264 Annex B elementary stream, one access unit per
# AUD, no B-frames (decode order = display order), an IDR every second, SPS/PPS repeated at every IDR.
# 72 fps because that is the Quest 2 base refresh rate; 4 s of testsrc2 with a frame counter.
set -euo pipefail
cd "$(dirname "$0")/../apps/client/public/clips"

make() { # name width height
  ffmpeg -hide_banner -loglevel error -y \
    -f lavfi -i "testsrc2=size=$2x$3:rate=72:duration=4" \
    -vf "drawtext=text='%{n}':x=24:y=h-th-24:fontsize=h/12:fontcolor=white:box=1:boxcolor=black@0.6" \
    -c:v libx264 -profile:v main -preset veryfast -tune zerolatency -bf 0 \
    -g 72 -keyint_min 72 -sc_threshold 0 -b:v 6M -maxrate 8M -bufsize 4M -pix_fmt yuv420p \
    -bsf:v h264_metadata=aud=insert -f h264 "$1.h264"
  echo "$1.h264: $(stat -c %s "$1.h264") bytes"
}

make clip-720p 1280 720
make clip-1080p 1920 1080
