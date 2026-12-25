#!/usr/bin/env python3
"""Local Mandarin transcription for an uploaded reference voice."""
import json
import os
import sys

import whisper


def main():
    if len(sys.argv) < 2:
        raise SystemExit("usage: transcribe.py <audio-file>")
    model_name = os.environ.get("VW_WHISPER_MODEL", "small")
    model = whisper.load_model(model_name)
    result = model.transcribe(sys.argv[1], language="zh", fp16=False, verbose=False)
    text = (result.get("text") or "").strip()
    print(json.dumps({"text": text, "model": model_name}, ensure_ascii=False))


if __name__ == "__main__":
    main()
