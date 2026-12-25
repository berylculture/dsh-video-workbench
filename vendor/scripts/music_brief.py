#!/usr/bin/env python3
"""Read narration + timeline and output a music brief.
Usage:
  python3 music_brief.py --script 口播稿.txt --timeline audio/timeline.json --out audio/music_brief.json
"""
import argparse, json, pathlib, re

CATS = {
    'urgent': ['受限','鸿沟','差距','碾压','必须','立刻','巨大','危机','焦虑','恐慌','极限','追赶','失控','警告','危险','生死','卡脖子'],
    'dark': ['嘲讽','误区','神化','盲目','不行','失败','骗','割','没有','不能','质疑','嘲笑','扎心','悲观','泡沫','虚火'],
    'analytical': ['理性','本质','逻辑','结构','因果','基础','系统','机制','原理','验证','对比','事实','数据','路径','拆解','边界'],
    'reflective': ['其实','也许','不必','慢','沉下心','耐心','选择','你来定','评论区','方向','长期','地基','积累','演进'],
    'uplift': ['机会','未来','希望','突破','起飞','开源','生态','进步','自信','可能性','乐观','追赶','创新'],
}

def counts(text):
    return {k: sum(text.count(w) for w in ws) for k, ws in CATS.items()}

def score_cat(counts, n):
    return {k: round(v / max(1, n) * 1000, 1) for k, v in counts.items()}

def section_energy(text, n):
    c = counts(text)
    q = text.count('？') + text.count('?')
    ex = text.count('！') + text.count('!')
    rain = c['urgent'] * 16 + c['dark'] * 10 + ex * 6 + q * 2 - c['reflective'] * 7
    return int(max(0, min(100, 38 + rain / max(1, n) * 120)))

def top_labels(c):
    return [k for k, v in sorted(c.items(), key=lambda kv: -kv[1])[:3] if v > 0]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--script', required=True)
    ap.add_argument('--timeline', default='')
    ap.add_argument('--out', default='audio/music_brief.json')
    args = ap.parse_args()
    raw = pathlib.Path(args.script).read_text(encoding='utf-8')
    raw = raw.split('附录')[0]
    raw = re.sub(r'^#.*$', '', raw, flags=re.M)
    n = len(re.findall(r'[\u4e00-\u9fa5A-Za-z0-9]', raw))
    c = counts(raw)
    scores = score_cat(c, n)
    overall = section_energy(raw, n)
    # pick tempo from dominant categories
    ranked = sorted(scores.items(), key=lambda kv: -kv[1])
    dom = ranked[0][0] if ranked and ranked[0][1] > 0 else 'analytical'
    if dom == 'urgent': tempo = [130, 150]
    elif dom == 'reflective': tempo = [80, 100]
    elif dom == 'uplift': tempo = [110, 130]
    elif dom == 'dark': tempo = [110, 135]
    else: tempo = [100, 120]
    moods = top_labels(scores)
    if 'cinematic' not in moods: moods.append('cinematic')
    sections = []
    if args.timeline and pathlib.Path(args.timeline).exists():
        tl = json.loads(pathlib.Path(args.timeline).read_text(encoding='utf-8'))
        for sl in tl['slides']:
            txt = ' '.join(cue['text'] for cue in sl['cues'])
            sections.append({'label': sl.get('title') or f"section {sl['n']}", 'start': sl['start'], 'end': sl['end'], 'energy': section_energy(txt, max(1, len(txt)))})
        total = tl['total_ms'] / 1000
    else:
        paras = [p for p in re.split(r'\n\s*\n', raw) if p.strip()]
        total = 180.0
        acc = 0.0
        for i, p in enumerate(paras, 1):
            d = total * max(1, len(p)) / max(1, sum(len(x) for x in paras))
            sections.append({'label': f'section {i}', 'start': round(acc, 2), 'end': round(acc + d, 2), 'energy': section_energy(p, max(1, len(p)))})
            acc += d
    out = {
        'total': round(total, 2),
        'mood_tags': moods,
        'mood_scores': scores,
        'overall_energy': overall,
        'tempo_range': tempo,
        'key': 'D minor',
        'instrumentation': ['sub bass', 'synth pulse', 'orchestral strings', 'hybrid percussion', 'risers'],
        'sections': sections,
        'music_mode': 'library_then_reuse_or_user_track',
        'notes': 'Pick an unused track matching mood/energy/tempo; do not default to Red. If user provides a track, honor it. Replace attribution in release copy and video metadata.'
    }
    pathlib.Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    print('wrote', args.out, 'moods', moods, 'tempo', tempo, 'energy', overall)

if __name__ == '__main__':
    main()
