#!/usr/bin/env python3
"""Generate a plain-text SRT from the video timeline.json."""
import argparse, json, pathlib, re, html

def fmt(t):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}'

def plain(s):
    s = re.sub(r'<[^>]+>', '', s)
    return html.unescape(s).strip()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--timeline', default='audio/timeline.json')
    ap.add_argument('--out', default='字幕-全片.srt')
    args = ap.parse_args()
    t = json.loads(pathlib.Path(args.timeline).read_text(encoding='utf-8'))
    lines = []
    n = 0
    for sl in t['slides']:
        for c in sl['cues']:
            n += 1
            a = sl['start'] + c['s'] / 1000
            b = sl['start'] + c['e'] / 1000
            lines += [str(n), f'{fmt(a)} --> {fmt(b)}', plain(c['text']), '']
    pathlib.Path(args.out).write_text('\n'.join(lines), encoding='utf-8')
    print('wrote', args.out, n, 'cues')

if __name__ == '__main__':
    main()
