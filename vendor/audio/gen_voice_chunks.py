#!/usr/bin/env python3
"""Generate Fish Audio chunks + word timestamps for the project's narration.

Default: if voice/voice.json exists in the project, use stateless voice cloning
(the account's approved reference voice). Otherwise fall back to the fixed voice.

Run from the project directory:
  python3 <skill>/assets/audio/gen_voice_chunks.py --script 口播稿.txt

Options:
  --voice-config voice/voice.json   reference-audio clone config
  --no-voice-clone                  force the fixed voice ID (no references)
  --max-chars 55                    default for clone mode; 95 for fixed voice
"""
import argparse, base64, hashlib, json, os, pathlib, re, sys, time
import requests


def sentences(p):
    return [x.strip() for x in re.findall(r'[^。！？!?]+[。！？!?]?', p) if x.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='.', help='project directory (default: cwd)')
    ap.add_argument('--script', default='口播稿.txt')
    ap.add_argument('--out', default='audio/chunks')
    ap.add_argument('--pronounce', default='pronounce.json')
    ap.add_argument('--voice', default='d29ea222be234643841d769b9b6afc64')
    ap.add_argument('--model', default='fish-audio/s3-pro:free')
    ap.add_argument('--speed', type=float, default=0.92)
    ap.add_argument('--voice-config', default='voice/voice.json')
    ap.add_argument('--no-voice-clone', action='store_true')
    ap.add_argument('--max-chars', type=int, default=None)
    ap.add_argument('--force', action='store_true', help='ignore cached chunks')
    args = ap.parse_args()

    base = pathlib.Path(args.base).resolve()
    out = base / args.out
    out.mkdir(parents=True, exist_ok=True)
    script = (base / args.script).read_text(encoding='utf-8').strip()
    paras = [p.strip() for p in re.split(r'\n\s*\n', script) if p.strip()]

    pron = {}
    pronp = base / args.pronounce
    if pronp.exists():
        pron = json.loads(pronp.read_text(encoding='utf-8'))

    # ---- voice mode ----
    clone = False
    vc_path = base / args.voice_config
    vc = None
    ref_bytes = b''
    if not args.no_voice_clone and vc_path.exists():
        vc = json.loads(vc_path.read_text(encoding='utf-8'))
        ref_bytes = (vc_path.parent / vc['reference']).read_bytes()
        clone = True
    if clone:
        model = vc.get('model', args.model)
        speed = float(vc.get('speed', args.speed))
        max_chars = int(args.max_chars or vc.get('max_chars', 55))
        transcript = vc.get('reference_transcript', '')
        tp = vc.get('reference_transcript_file')
        if tp and (vc_path.parent / tp).exists():
            transcript = (vc_path.parent / tp).read_text(encoding='utf-8').strip()
        ref_b64 = base64.b64encode(ref_bytes).decode('ascii')
        voice_signature = 'clone:' + hashlib.sha256(
            ref_bytes + transcript.encode('utf-8') + (model + str(speed)).encode('utf-8')
        ).hexdigest()[:16]
        print('voice mode: clone', vc.get('name', vc_path), '| max_chars', max_chars, flush=True)
    else:
        model = args.model
        speed = args.speed
        max_chars = int(args.max_chars or 95)
        voice_signature = f'fixed:{model}:{args.voice}:{speed}'
        print('voice mode: fixed', args.voice, flush=True)

    # ---- chunking (short chunks for clone to reduce timbre drift) ----
    chunks = []
    for pi, p in enumerate(paras, 1):
        cur = ''
        for sent in sentences(p):
            if cur and len(cur) + len(sent) > max_chars:
                chunks.append({'para': pi, 'text': cur})
                cur = sent
            else:
                cur += sent
        if cur:
            chunks.append({'para': pi, 'text': cur})
    (base / 'audio').mkdir(exist_ok=True)
    (base / 'audio' / 'chunks.json').write_text(
        json.dumps(chunks, ensure_ascii=False, indent=1), encoding='utf-8')

    key = os.environ.get('OPENROUTER_API_KEY')
    if not key:
        sys.exit('OPENROUTER_API_KEY is not set')
    headers = {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}

    for i, ch in enumerate(chunks, 1):
        mp3 = out / f'chunk_{i:02d}.mp3'
        tsf = out / f'chunk_{i:02d}.timestamps.json'
        meta = out / f'chunk_{i:02d}.json'
        text = ch['text']
        for old, new in pron.items():
            text = text.replace(old, new)
        ch['tts_text'] = text
        ch['voice_signature'] = voice_signature
        ch['voice_mode'] = 'clone' if clone else 'fixed'
        if not args.force and mp3.exists() and tsf.exists() and meta.exists():
            try:
                old_meta = json.loads(meta.read_text(encoding='utf-8'))
                old_words = json.loads(tsf.read_text(encoding='utf-8'))
                if (old_meta.get('text') == ch['text']
                        and old_meta.get('voice_signature') == voice_signature
                        and old_words and old_words[-1]['end'] > 0):
                    print(f'{i:02d} cached', flush=True)
                    continue
            except Exception:
                pass

        payload = {
            'model': model,
            'input': text,
            'response_format': 'mp3',
            'speed': speed,
            'timestamp_granularities': ['word'],
        }
        if clone:
            payload['input_references'] = [
                {'type': 'input_audio', 'input_audio': {'data': 'data:audio/wav;base64,' + ref_b64}},
                {'type': 'text', 'text': transcript},
            ]
        else:
            payload['voice'] = args.voice

        ok = False
        for attempt in range(3):
            try:
                r = requests.post('https://openrouter.ai/api/v1/audio/speech',
                                  headers=headers, json=payload, timeout=300)
                print(f'{i:02d} attempt {attempt+1} -> {r.status_code} {len(r.content)} bytes', flush=True)
                if r.status_code == 200 and 'json' in (r.headers.get('content-type') or ''):
                    j = r.json()
                    mp3.write_bytes(base64.b64decode(j['audio']))
                    tsf.write_text(json.dumps(j['words'], ensure_ascii=False, indent=1), encoding='utf-8')
                    ok = True
                    break
                print(r.text[:500], flush=True)
            except Exception as e:
                print('ERR', repr(e), flush=True)
            time.sleep(3)
        if not ok:
            sys.exit(f'FAILED chunk {i}')
        meta.write_text(json.dumps(ch, ensure_ascii=False, indent=1), encoding='utf-8')
        time.sleep(0.3)

    (base / 'audio' / 'chunks.json').write_text(
        json.dumps(chunks, ensure_ascii=False, indent=1), encoding='utf-8')
    print('all done', len(chunks), flush=True)


if __name__ == '__main__':
    main()
