#!/usr/bin/env python3
"""Download the selected track into audio/music/ and convert to 48k stereo wav.
Usage: python3 fetch_music.py --selection audio/music_selection.json --out-dir audio/music
"""
import argparse, json, pathlib, subprocess, urllib.request

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--selection', required=True)
    ap.add_argument('--out-dir', default='audio/music')
    args = ap.parse_args()
    sel = json.loads(pathlib.Path(args.selection).read_text(encoding='utf-8'))
    tr = sel['track']
    out = pathlib.Path(args.out_dir); out.mkdir(parents=True, exist_ok=True)
    mp3 = out / (tr['id'] + '.mp3')
    wav = out / (tr['id'] + '.wav')
    if not mp3.exists():
        print('downloading', tr['audio_url'])
        req = urllib.request.Request(tr['audio_url'], headers={
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
            'Accept': '*/*',
            'Referer': 'https://www.scottbuckley.com.au/library/',
        })
        with urllib.request.urlopen(req, timeout=180) as r, open(mp3, 'wb') as f:
            f.write(r.read())
    if not wav.exists():
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(mp3),'-ar','48000','-ac','2','-c:a','pcm_s16le',str(wav)], check=True)
    print('ready', wav)
    print('attribution:', sel.get('attribution'))

if __name__ == '__main__':
    main()
