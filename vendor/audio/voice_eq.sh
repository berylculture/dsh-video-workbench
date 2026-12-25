#!/bin/bash
set -e
# Run from the project directory (contains audio/voice_full.wav).
ffmpeg -hide_banner -v error -y -i audio/voice_full.wav -af "highpass=f=70,equalizer=f=140:t=q:w=1.0:g=0.8,equalizer=f=280:t=q:w=1.1:g=-0.5,equalizer=f=3200:t=q:w=1.0:g=1.2,acompressor=threshold=0.16:ratio=2.0:attack=10:release=140:makeup=1.0" -ar 48000 -ac 2 -c:a pcm_s16le audio/voice_eq.wav
