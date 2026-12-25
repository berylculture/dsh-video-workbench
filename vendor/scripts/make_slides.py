#!/usr/bin/env python3
"""Split narration paragraphs into slide cue lists.

Run from the project directory:
  python3 <skill>/scripts/make_slides.py --script 口播稿.txt \
      --groups slides_groups.json --out slides.json

groups JSON format: {"groups": [[1],[2],[3],[4,5],[6,7],[8,9],[10]]}
Paragraph numbers are 1-based. If --groups is absent, each paragraph is a slide.
Cue strings must, when stripped of punctuation, match the TTS text exactly.
"""
import argparse, json, pathlib, re


def width(s):
    return sum(1.0 if '\u4e00' <= c <= '\u9fff' else (0.55 if c.isascii() else 0.7) for c in s)


def split_sentence(s):
    if width(s) <= 21:
        return [s.strip()]
    parts = re.findall(r'[^，；：]+[，；：]?', s)
    cues, cur = [], ''
    for p in parts:
        if cur and width(cur + p) > 21:
            cues.append(cur.strip()); cur = p
        else:
            cur += p
    if cur.strip():
        cues.append(cur.strip())
    return cues


def split_para(p):
    cues = []
    for s in re.findall(r'[^。！？]+[。！？]?', p):
        if s.strip():
            cues += split_sentence(s.strip())
    return cues


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='.')
    ap.add_argument('--script', default='口播稿.txt')
    ap.add_argument('--groups', default='slides_groups.json')
    ap.add_argument('--out', default='slides.json')
    args = ap.parse_args()
    base = pathlib.Path(args.base).resolve()
    text = (base / args.script).read_text(encoding='utf-8').strip()
    paras = [p.strip() for p in re.split(r'\n\s*\n', text) if p.strip()]
    groups = [[i + 1] for i in range(len(paras))]
    gp = base / args.groups
    if gp.exists():
        raw = json.loads(gp.read_text(encoding='utf-8'))
        groups = raw.get('groups', raw) if isinstance(raw, dict) else raw
    slides = []
    for sn, idxs in enumerate(groups, 1):
        cues = []
        for i in idxs:
            cues += split_para(paras[int(i) - 1])
        # merge very short cues (e.g. "有。") into the next cue in the same slide
        merged = []
        i = 0
        while i < len(cues):
            if width(cues[i]) <= 2 and i + 1 < len(cues):
                merged.append(cues[i] + cues[i + 1])
                i += 2
            else:
                merged.append(cues[i])
                i += 1
        slides.append({'n': sn, 'title': '', 'cues': merged})
    (base / args.out).write_text(json.dumps(slides, ensure_ascii=False, indent=1), encoding='utf-8')
    for s in slides:
        print('SLIDE', s['n'])
        for c in s['cues']:
            print('  ', len(c), round(width(c), 1), repr(c))

    def spoken(s):
        s = re.sub(r'<[^>]+>', '', s)
        return re.sub(r'[^\u4e00-\u9fa5A-Za-z0-9]', '', s)

    a = ''.join(spoken(c) for s in slides for c in s['cues'])
    b = ''.join(spoken(p) for p in paras)
    print('MATCH', a == b, 'cues', sum(len(s['cues']) for s in slides), 'chars', len(a))
    if a != b:
        for i, (x, y) in enumerate(zip(a, b)):
            if x != y:
                print('diff', i, repr(a[i:i+30]), repr(b[i:i+30])); break


if __name__ == '__main__':
    main()
