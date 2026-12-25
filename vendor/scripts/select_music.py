#!/usr/bin/env python3
"""Select a track from music_library.json using music_brief.json and music_history.json.
Usage:
  python3 select_music.py --brief audio/music_brief.json --out audio/music_selection.json [--commit] [--track aphelion]
"""
import argparse, json, pathlib

SK_ROOT = pathlib.Path(__file__).resolve().parent.parent

def overlap(a, b):
    a, b = set(a), set(b)
    return len(a & b) / max(1, len(a))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--brief', required=True)
    ap.add_argument('--library', default=str(SK_ROOT/'music_library.json'))
    ap.add_argument('--history', default=str(SK_ROOT/'music_history.json'))
    ap.add_argument('--out', default='audio/music_selection.json')
    ap.add_argument('--track', default='', help='force a library id')
    ap.add_argument('--commit', action='store_true')
    args = ap.parse_args()
    brief = json.loads(pathlib.Path(args.brief).read_text(encoding='utf-8'))
    lib = json.loads(pathlib.Path(args.library).read_text(encoding='utf-8'))['tracks']
    hist = {'account': '不上班的产品经理', 'used': []}
    hp = pathlib.Path(args.history)
    if hp.exists():
        hist = json.loads(hp.read_text(encoding='utf-8'))
    used_ids = [u.get('id') for u in hist.get('used', [])]
    tags = brief.get('mood_tags', [])
    avg = sum(s.get('energy', 50) for s in brief.get('sections', [])) / max(1, len(brief.get('sections', [])))
    tempo = brief.get('tempo_range', [100, 130])
    candidates = []
    for tr in lib:
        if args.track and tr['id'] != args.track:
            continue
        tag_score = overlap(tags, tr.get('tags', []))
        energy_score = max(0, 1 - abs(tr.get('energy', 5) * 10 - avg) / 100)
        t = tr.get('tempo', [100, 130])
        tempo_score = max(0, 1 - abs((t[0]+t[1])/2 - (tempo[0]+tempo[1])/2) / 60)
        used = tr['id'] in used_ids
        score = tag_score * 55 + energy_score * 25 + tempo_score * 20
        if used: score -= 80
        if hist.get('used') and hist['used'][-1].get('id') == tr['id']: score -= 25
        candidates.append((score, tr, used, tag_score, energy_score, tempo_score))
    if not candidates:
        raise SystemExit('no candidate: check --track / library')
    candidates.sort(key=lambda x: -x[0])
    score, tr, used, ts, es, tps = candidates[0]
    reason = f"mood overlap {ts:.2f}; energy fit {es:.2f}; tempo fit {tps:.2f}; already_used={used}"
    selection = {
        'mode': 'library',
        'track': tr,
        'score': round(score, 2),
        'reason': reason,
        'brief': brief,
        'alternatives': [{'id': c[1]['id'], 'title': c[1]['title'], 'score': round(c[0], 2), 'used': c[2], 'reason': f'mood {c[3]:.2f}; energy {c[4]:.2f}; tempo {c[5]:.2f}'} for c in candidates[1:4]],
        'attribution': tr.get('attribution'),
        'attribution_music': tr.get('attribution_music'),
    }
    pathlib.Path(args.out).write_text(json.dumps(selection, ensure_ascii=False, indent=1), encoding='utf-8')
    print('selected', tr['id'], tr['title'], 'score', round(score, 2), 'reason', reason)
    if args.commit:
        hist.setdefault('used', []).append({'id': tr['id'], 'title': tr['title'], 'date': 'auto', 'project': ''})
        hp.write_text(json.dumps(hist, ensure_ascii=False, indent=1), encoding='utf-8')
        print('history updated', args.history)

if __name__ == '__main__':
    main()
