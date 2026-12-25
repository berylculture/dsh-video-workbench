#!/usr/bin/env python3
"""Cut/loop the selected track to the narration length, follow section energy, and optionally add an intro hook.
Usage:
  python3 make_music_bed.py --selection audio/music_selection.json --timeline audio/timeline.json \
    --track audio/music/<id>.wav --brief audio/music_brief.json --out audio/music_full.wav \
    [--hook-start 58.0 --hook-end 76.95]
"""
import argparse, json, pathlib
import numpy as np
from scipy.io import wavfile
from scipy.ndimage import uniform_filter1d

SR = 48000

def read(path):
    sr, x = wavfile.read(path)
    if x.ndim == 1: x = np.stack([x, x], axis=1)
    if x.dtype == np.int16: x = x.astype(np.float32) / 32768.0
    return x, sr

def write(path, x):
    wavfile.write(path, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))

def fit_length(x, N, sr):
    if len(x) >= N:
        return x[:N]
    out = np.zeros((N, 2), dtype=np.float32)
    pos = 0
    xf = int(.5 * sr)
    while pos < N:
        n = min(len(x), N - pos)
        seg = x[:n].copy()
        if pos > 0 and xf > 0 and n > xf:
            seg[:xf] *= np.linspace(0, 1, xf)[:, None]
        if n > xf and pos + n < N:
            seg[-xf:] *= np.linspace(1, 0, xf)[:, None]
        out[pos:pos+n] += seg
        pos += n - xf if n > xf else n
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--selection', required=True)
    ap.add_argument('--timeline', required=True)
    ap.add_argument('--track', required=True)
    ap.add_argument('--brief', default='')
    ap.add_argument('--out', default='audio/music_full.wav')
    ap.add_argument('--hook-start', type=float, default=None)
    ap.add_argument('--hook-end', type=float, default=None)
    ap.add_argument('--target-rms-db', type=float, default=-26.5)
    args = ap.parse_args()
    tl = json.loads(pathlib.Path(args.timeline).read_text(encoding='utf-8'))
    total = tl['total_ms'] / 1000.0
    N = int(round(total * SR))
    track, sr = read(args.track)
    if sr != SR: raise SystemExit('track must be 48k; use fetch_music.py to convert')
    base = fit_length(track, N, SR)
    brief = json.loads(pathlib.Path(args.brief).read_text(encoding='utf-8')) if args.brief and pathlib.Path(args.brief).exists() else {}
    # section-based gain (subtle: +/- 2 dB)
    gain = np.ones(N, dtype=np.float32)
    for sec in brief.get('sections', []):
        a = int(sec['start'] * SR); b = min(N, int(sec['end'] * SR))
        if b > a:
            gdb = (sec.get('energy', 50) - 50) / 50.0 * 2.0
            gain[a:b] = 10 ** (gdb / 20.0)
    gain = uniform_filter1d(gain, size=int(.5*SR), mode='nearest')
    base = base * gain[:, None]
    # measure/compress base to target bed level
    rms = 20*np.log10(np.sqrt(np.mean(base**2)+1e-12))
    base *= 10 ** ((args.target_rms_db - rms) / 20.0)
    out = base.copy()
    if args.hook_start is not None and args.hook_end is not None:
        a = int(args.hook_start * SR); b = int(args.hook_end * SR)
        if b > len(track) or b <= a: raise SystemExit('bad hook range')
        hook = track[a:b].copy()
        hook_len = min(len(hook), N)
        hook = hook[:hook_len]
        # mute/slow-in the main bed around the hook, like the reference edit
        env = np.ones(N, dtype=np.float32)
        env[:max(0, int((hook_len/SR - .25) * SR))] = 0
        fade_a = max(0, int((hook_len/SR - .25) * SR)); fade_b = min(N, int((hook_len/SR + 1.55) * SR))
        if fade_b > fade_a:
            env[fade_a:fade_b] = np.linspace(0, 1, fade_b - fade_a)
        out = base * env[:, None]
        fi = min(hook_len, int(1.0 * SR)); fo = min(hook_len, int(.55 * SR))
        hook[:fi] *= np.linspace(0, 1, fi)[:, None]
        hook[-fo:] *= np.linspace(1, 0, fo)[:, None]
        hook *= 10 ** ((args.target_rms_db + 18.8) / 20.0)  # relative to bed; reference hook is hot
        out[:hook_len] += hook
    # gentle fades
    fi = int(min(1.0*SR, N)); fo = int(min(1.5*SR, N))
    out[:fi] *= np.linspace(0, 1, fi)[:, None]
    out[-fo:] *= np.linspace(1, 0, fo)[:, None]
    write(args.out, out)
    m = 20*np.log10(np.sqrt(np.mean(out**2)+1e-12)); p = 20*np.log10(np.max(np.abs(out))+1e-12)
    print('wrote', args.out, 'mean', round(m,2), 'peak', round(p,2), 'total', round(total,2))

if __name__ == '__main__':
    main()
