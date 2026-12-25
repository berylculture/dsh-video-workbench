#!/usr/bin/env python3
"""Build a contact sheet from the project frames and timeline."""
import argparse
import json
import math
import pathlib
from PIL import Image, ImageDraw, ImageFont


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='.')
    ap.add_argument('--frames', default='frames/full')
    ap.add_argument('--timeline', default='audio/timeline.json')
    ap.add_argument('--out', default='out/contact-sheet.jpg')
    ap.add_argument('--cols', type=int, default=0)
    args = ap.parse_args()
    base = pathlib.Path(args.base).resolve()
    timeline = json.loads((base / args.timeline).read_text(encoding='utf-8'))
    slides = timeline.get('slides', [])
    if not slides:
        raise SystemExit('timeline contains no slides')
    cols = args.cols or (4 if len(slides) <= 12 else 6)
    rows = math.ceil(len(slides) / cols)
    width = 1080
    cell_w = width // cols
    cell_h = round(cell_w * 16 / 9)
    sheet = Image.new('RGB', (width, rows * cell_h), (10, 20, 38))
    draw = ImageDraw.Draw(sheet)
    for i, slide in enumerate(slides):
        t = (slide['start'] + slide['end']) / 2
        frame = base / args.frames / f'f_{round(t * 30):05d}.png'
        if not frame.exists():
            continue
        image = Image.open(frame).convert('RGB').resize((cell_w, cell_h), Image.LANCZOS)
        x = (i % cols) * cell_w
        y = (i // cols) * cell_h
        sheet.paste(image, (x, y))
        draw.rectangle((x + 8, y + 8, x + 46, y + 36), fill=(8, 19, 40))
        draw.text((x + 16, y + 12), str(i + 1).zfill(2), fill=(240, 247, 255))
    out = base / args.out
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, quality=93, optimize=True)
    print('CONTACT_SHEET', out, sheet.size)


if __name__ == '__main__':
    main()
