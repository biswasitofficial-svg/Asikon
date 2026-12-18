"""Outbound-only bounded Asikon TTS pilot runner. Never opens a public port."""
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.request import Request, build_opener
from service import BengaliTTS, NoRedirect, VOICES, MAX_TEXT, MAX_AUDIO

BASE = "https://asikon.asikon.workers.dev/api/speech-runner"
KEY = os.environ["ASIKON_SPEECH_RUNNER_TOKEN"]
if not re.fullmatch(r"[a-f0-9]{64}", KEY):
    raise SystemExit("Invalid runner token.")
DEADLINE = float(os.environ["ASIKON_SPEECH_RUNNER_DEADLINE_EPOCH"])
OPENER = build_opener(NoRedirect())

def post(path, body=b"", kind="application/octet-stream", timeout=5):
    request = Request(BASE + path, data=body, method="POST",
                      headers={"Authorization": "Bearer " + KEY, "Content-Type": kind})
    with OPENER.open(request, timeout=timeout) as response:
        return response.status, response.read(8193)

def main():
    engine = BengaliTTS(Path(os.environ["ASIKON_MEENU_DIR"]).resolve(),
                        Path(os.environ["ASIKON_NILA_DIR"]).resolve())
    failures = 0
    while time.time() < DEADLINE:
        try:
            status, payload = post("/claim")
            failures = 0
            if status == 204:
                time.sleep(1.5)
                continue
            if status != 200 or len(payload) > 8192:
                break
            job = json.loads(payload)
            request_id, voice, text = job.get("id"), job.get("voice"), job.get("text")
            if not isinstance(request_id, str) or not re.fullmatch(r"[a-f0-9-]{36}", request_id):
                continue
            if voice not in VOICES or not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT:
                post("/fail/" + request_id)
                continue
            try:
                mp3 = engine.synthesize(voice, text)
                if not 0 < len(mp3) <= MAX_AUDIO:
                    raise ValueError("Invalid audio.")
                post("/deliver/" + request_id, mp3, kind="audio/mpeg")
            except Exception:
                try:
                    post("/fail/" + request_id)
                except Exception:
                    pass
        except HTTPError as exc:
            if exc.code in (401, 403, 404):
                break
            failures += 1
            time.sleep(min(8, 1.5 * failures))
        except Exception:
            failures += 1
            time.sleep(min(8, 1.5 * failures))
    print("Asikon runner stopped.", flush=True)

if __name__ == "__main__":
    main()
