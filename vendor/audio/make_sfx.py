#!/usr/bin/env python3
"""Generate light tech UI sound design from audio/timeline.json.

Whooshes on slide changes, soft chimes at a few section starts, and a quiet
tick on each slide. Keep it under the voice; do not turn it into a trailer.
"""
import json, pathlib
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

SR = 48000


def main():
    base = pathlib.Path('.').resolve()
    tl = json.loads((base / 'audio' / 'timeline.json').read_text(encoding='utf-8'))
    n = int(round(tl['total_ms'] / 1000 * SR))
    sfx = np.zeros((n, 2), dtype=np.float32)
    rng = np.random.default_rng(20261216)

    def add(start, sig, gain=1.0):
        if sig.ndim == 1:
            sig = np.stack([sig, sig], axis=1)
        i = int(round(start * SR))
        if i >= n:
            return
        if i < 0:
            sig = sig[-i:]; i = 0
        k = min(len(sig), n - i)
        if k > 0:
            sfx[i:i + k] += sig[:k] * gain

    def whoosh(dur=.8):
        k = int(dur * SR); t = np.arange(k) / SR
        noise = rng.standard_normal(k).astype(np.float32)
        sig = sosfilt(butter(2, [700, 5200], btype='bandpass', fs=SR, output='sos'), noise)
        sig *= np.sin(np.pi * t / dur) ** 2
        return (sig / np.max(np.abs(sig) + 1e-9)).astype(np.float32)

    def chime(dur=1.0, f=1046.5):
        k = int(dur * SR); t = np.arange(k) / SR
        sig = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.5 * t)) * np.exp(-t / 0.32)
        sig *= (1 - np.exp(-t / 0.008))
        return (sig / np.max(np.abs(sig) + 1e-9)).astype(np.float32)

    def tick(dur=.12):
        k = int(dur * SR); t = np.arange(k) / SR
        sig = np.sin(2 * np.pi * 1800 * t) * np.exp(-t / 0.025)
        return (sig / np.max(np.abs(sig) + 1e-9)).astype(np.float32)

    starts = [sl['start'] for sl in tl['slides'][1:]]
    for t in starts:
        add(t - .05, whoosh(.85), .045)
        add(t, tick(.15), .010)
    if starts:
        add(starts[0], chime(1.1, 1046.5), .025)
    if len(starts) > 1:
        add(starts[1], chime(.9, 784.0), .018)
    if starts:
        add(starts[-1], chime(1.4, 1318.5), .020)
    add(.05, tick(.15), .012)
    wavfile.write(base / 'audio' / 'sfx.wav', SR, (np.clip(sfx, -1, 1) * 32767).astype(np.int16))
    print('sfx peak', 20 * np.log10(np.max(np.abs(sfx)) + 1e-12))


if __name__ == '__main__':
    main()
