#!/usr/bin/env python3
"""Align chunks to slides, write audio/timeline.json, and concatenate voice_full.wav.

Run from the project directory:
  python3 <skill>/scripts/build_timeline_and_voice.py

Requires audio/chunks/chunk_XX.{mp3,json,timestamps.json} from gen_voice_chunks.py
and slides.json produced by make_slides.py. Pronunciation must match pronounce.json.
"""
import argparse, json, pathlib, re, subprocess, sys
import numpy as np
from scipy.io import wavfile

LEAD = .35
TAIL = 1.65
PAUSE_SAME = .22
PAUSE_NEW = .52


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='.')
    ap.add_argument('--pronounce', default='pronounce.json')
    args = ap.parse_args()
    base = pathlib.Path(args.base).resolve()
    ch = base / 'audio' / 'chunks'
    sr = 48000
    pron = {}
    pp = base / args.pronounce
    if pp.exists():
        pron = json.loads(pp.read_text(encoding='utf-8'))

    def spoken(s):
        s = re.sub(r'<[^>]+>', '', s)
        for old, new in pron.items():
            s = s.replace(old, new)
        return re.sub(r'[^\u4e00-\u9fa5A-Za-z0-9]', '', s)

    chunks = []
    for p in sorted(ch.glob('chunk_*.json')):
        if p.name.endswith('.timestamps.json'):
            continue
        m = json.loads(p.read_text(encoding='utf-8'))
        n = int(re.search(r'(\d+)', p.stem).group(1))
        mp3 = p.with_suffix('.mp3')
        tsf = ch / f'chunk_{n:02d}.timestamps.json'
        m['n'] = n
        m['mp3'] = str(mp3)
        m['words'] = json.loads(tsf.read_text(encoding='utf-8'))
        m['duration'] = float(subprocess.check_output([
            'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
            '-of', 'csv=p=0', str(mp3)]).decode())
        chunks.append(m)

    chars, starts, ends, offsets = [], [], [], []
    offset = LEAD
    for i, m in enumerate(chunks):
        offsets.append(offset)
        for w in m['words']:
            for c in spoken(w['text']):
                chars.append(c); starts.append(offset + w['start']); ends.append(offset + w['end'])
        gap = 0
        if i < len(chunks) - 1:
            gap = PAUSE_SAME if m.get('para', 0) == chunks[i + 1].get('para', 0) else PAUSE_NEW
        m['gap_after'] = gap
        offset += m['duration'] + gap
    voice_end = offset
    total = voice_end + TAIL
    global_text = ''.join(chars)

    slides_spec = json.loads((base / 'slides.json').read_text(encoding='utf-8'))
    all_cues, slides, pos = [], [], 0
    for si, sl in enumerate(slides_spec, 1):
        first = len(all_cues)
        for c in sl['cues']:
            ct = spoken(c)
            found = global_text.find(ct, pos)
            if found < 0:
                sys.exit(f'cue not found slide {si}: {c!r}')
            all_cues.append({'text': c, 'spoken': ct, 'char_idx': found})
            pos = found + len(ct)
        slides.append({'n': si, 'title': sl.get('title', ''), 'first': first, 'count': len(sl['cues'])})
    if ''.join(c['spoken'] for c in all_cues) != global_text:
        sys.exit('cue text differs from TTS text')
    for i, c in enumerate(all_cues):
        c['start'] = starts[c['char_idx']]
    for i, c in enumerate(all_cues):
        c['end'] = all_cues[i + 1]['start'] if i + 1 < len(all_cues) else total
    for i, sl in enumerate(slides):
        sl['start'] = 0.0 if i == 0 else all_cues[sl['first']]['start']
    for i, sl in enumerate(slides):
        sl['end'] = slides[i + 1]['start'] if i + 1 < len(slides) else total
        sl['dur'] = sl['end'] - sl['start']
        sl['cues'] = []
        for j in range(sl['first'], sl['first'] + sl['count']):
            c = all_cues[j]
            e = all_cues[j + 1]['start'] if j + 1 < len(all_cues) else total
            if j >= sl['first'] + sl['count'] - 1:
                e = sl['end']
            sl['cues'].append({'text': c['text'], 's': int(round((c['start'] - sl['start']) * 1000)),
                               'e': int(round((e - sl['start']) * 1000))})

    music = []
    selp = base / 'audio' / 'music_selection.json'
    if selp.exists():
        sel = json.loads(selp.read_text(encoding='utf-8'))
        tr = sel.get('track', {})
        music = [{
            'title': tr.get('title', ''), 'artist': tr.get('artist', ''),
            'license': tr.get('license', ''), 'attribution': sel.get('attribution', ''),
            'attribution_music': sel.get('attribution_music', ''),
        }]
    timeline = {
        'total_ms': int(round(total * 1000)),
        'voice_end_ms': int(round(voice_end * 1000)),
        'lead_in_ms': int(round(LEAD * 1000)), 'tail_ms': int(round(TAIL * 1000)),
        'sample_rate': sr, 'music': music,
        'voice_chunks': [{'n': m['n'], 'offset': round(o, 3), 'duration': round(m['duration'], 3),
                          'gap_after': round(m['gap_after'], 3), 'text': m['text']}
                         for m, o in zip(chunks, offsets)],
        'slides': [{'n': s['n'], 'start': round(s['start'], 3), 'end': round(s['end'], 3),
                    'dur': round(s['dur'], 3), 'cues': s['cues']} for s in slides],
    }
    (base / 'audio' / 'timeline.json').write_text(
        json.dumps(timeline, ensure_ascii=False, indent=1), encoding='utf-8')

    wavs = []
    for m in chunks:
        tmp = base / 'audio' / f'chunk_{m["n"]:02d}_48k.wav'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', m['mp3'], '-ar', str(sr),
                        '-ac', '2', '-c:a', 'pcm_s16le', str(tmp)], check=True)
        sr_, data = wavfile.read(tmp)
        wavs.append(data.astype(np.int16))
    parts = [np.zeros((int(round(LEAD * sr)), 2), dtype=np.int16)]
    for idx, (m, data) in enumerate(zip(chunks, wavs)):
        parts.append(data)
        if idx < len(chunks) - 1:
            parts.append(np.zeros((int(round(m['gap_after'] * sr)), 2), dtype=np.int16))
    parts.append(np.zeros((int(round(TAIL * sr)), 2), dtype=np.int16))
    full = np.concatenate(parts, axis=0)
    expected = int(round(total * sr))
    full = full[:expected] if len(full) > expected else np.concatenate(
        [full, np.zeros((expected - len(full), 2), dtype=np.int16)], axis=0)
    wavfile.write(base / 'audio' / 'voice_full.wav', sr, full)
    print('total', round(total, 2), 'voice_end', round(voice_end, 2),
          'slides', [(s['n'], round(s['start'], 2), round(s['dur'], 2), len(s['cues'])) for s in slides],
          'cues', len(all_cues))


if __name__ == '__main__':
    main()
