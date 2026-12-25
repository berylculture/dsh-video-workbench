#!/usr/bin/env python3
"""Generate a short mp3 preview of a cloned voice through OpenRouter / Fish Audio."""
import base64
import json
import os
import pathlib
import requests
import sys


def main():
    if len(sys.argv) < 4:
        raise SystemExit("usage: voice_preview.py <voice-dir> <text> <out.mp3>")
    voice_dir = pathlib.Path(sys.argv[1])
    text = sys.argv[2]
    out = pathlib.Path(sys.argv[3])
    key = os.environ.get('OPENROUTER_API_KEY')
    if not key:
        raise SystemExit('OPENROUTER_API_KEY is not set')
    vf = json.loads((voice_dir / 'voice.json').read_text(encoding='utf-8'))
    reference = (voice_dir / vf.get('reference', 'reference.wav')).read_bytes()
    payload = {
        'model': vf.get('model', 'fish-audio/s3-pro:free'),
        'input': text,
        'response_format': 'mp3',
        'speed': float(vf.get('speed', 0.94)),
        'timestamp_granularities': ['word'],
        'input_references': [
            {'type': 'input_audio', 'input_audio': {'data': 'data:audio/wav;base64,' + base64.b64encode(reference).decode('ascii')}},
            {'type': 'text', 'text': vf.get('reference_transcript', '')},
        ],
    }
    response = requests.post(
        'https://openrouter.ai/api/v1/audio/speech',
        headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'},
        json=payload,
        timeout=240,
    )
    if response.status_code != 200:
        raise SystemExit(f'TTS {response.status_code}: {response.text[:600]}')
    try:
        data = response.json()
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(base64.b64decode(data['audio']))
    except Exception as error:
        raise SystemExit(f'TTS response was not valid audio JSON: {error}')
    print(json.dumps({'out': str(out), 'bytes': out.stat().st_size}, ensure_ascii=False))


if __name__ == '__main__':
    main()
