"""Private loopback Bengali TTS inference for the Asikon Worker."""
import hashlib
import hmac
import io
import json
import os
import subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import re
from urllib.request import Request, HTTPRedirectHandler, build_opener
from uuid import UUID
import sys
import wave

VOICES = {"meenu", "nila"}
MAX_BODY = 8192
MAX_TEXT = 600
MAX_AUDIO = 512 * 1024


class BengaliTTS:
    def __init__(self, meenu_dir, nila_dir):
        import numpy as np
        import onnxruntime as ort
        import sherpa_onnx as sherpa
        ort.disable_telemetry_events()
        self.np = np
        sys.path.insert(0, str(meenu_dir))
        try:
            from inference import TinySwara
            self.meenu = TinySwara(voice="BF")
        finally:
            sys.path.remove(str(meenu_dir))
        self.nila = sherpa.OfflineTts(sherpa.OfflineTtsConfig(
            model=sherpa.OfflineTtsModelConfig(
                vits=sherpa.OfflineTtsVitsModelConfig(
                    model=str(nila_dir / "model.onnx"), tokens=str(nila_dir / "tokens.txt"),
                    noise_scale=0.667, noise_scale_w=0.8, length_scale=1.0),
                provider="cpu", num_threads=2),
            max_num_sentences=1))

    def synthesize(self, voice, text):
        if voice == "meenu":
            samples = self.np.concatenate(list(self.meenu.stream(text)))
            rate = 24000
        else:
            audio = self.nila.generate(text, sid=0, speed=1.0)
            samples, rate = self.np.asarray(audio.samples), audio.sample_rate
        if not samples.size or not 0 < samples.size <= rate * 90 or not self.np.isfinite(samples).all():
            raise ValueError("Invalid synthesized audio")
        pcm = (self.np.clip(samples, -1, 1) * 32767).astype("<i2")
        out = io.BytesIO()
        with wave.open(out, "wb") as wav:
            wav.setparams((1, 2, rate, 0, "NONE", "not compressed"))
            wav.writeframes(pcm.tobytes())
        return subprocess.run(
            ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-i", "pipe:0",
             "-f", "mp3", "-b:a", "32k", "pipe:1"],
            input=out.getvalue(), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            check=True, timeout=10,
        ).stdout


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def supabase_authorizer(project_ref, anon_key, test_user_id=None, opener=None, test_email_sha256=None):
    if not re.fullmatch(r"[a-z0-9]{20}", project_ref):
        raise ValueError("Invalid Supabase project reference")
    permitted_id = UUID(test_user_id) if test_user_id else None
    if test_email_sha256 and not re.fullmatch(r"[a-f0-9]{64}", test_email_sha256):
        raise ValueError("Invalid test account email fingerprint")
    if not permitted_id and not test_email_sha256:
        raise ValueError("A test account UUID or email fingerprint is required")
    url = f"https://{project_ref}.supabase.co/auth/v1/user"
    opener = opener or build_opener(NoRedirect())

    def authorized(header):
        if not re.fullmatch(rb"Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", header) or len(header) > 4096:
            return False
        try:
            request = Request(url, headers={"Authorization": header.decode("ascii"), "apikey": anon_key})
            with opener.open(request, timeout=3) as response:
                user = json.loads(response.read(16385))
            if not user.get("email_confirmed_at"):
                return False
            if permitted_id and UUID(user["id"]) == permitted_id:
                return True
            if test_email_sha256 and isinstance(user.get("email"), str):
                fingerprint = hashlib.sha256(user["email"].strip().lower().encode("utf-8")).hexdigest()
                return hmac.compare_digest(fingerprint, test_email_sha256)
            return False
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            return False

    return authorized


def token_authorizer(token):
    if len(token) < 32 or not token.isascii():
        raise ValueError("A private bearer token of at least 32 ASCII characters is required")
    expected = ("Bearer " + token).encode("ascii")

    return lambda header: hmac.compare_digest(header, expected)


def handler(engine, authorize):
    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            self.request.settimeout(5)
            super().setup()

        def log_message(self, *_):
            pass  # Never log question text, learner data, or authorization secrets.

        def respond(self, status, media_type, body):
            self.send_response(status)
            self.send_header("Content-Type", media_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)

        def fail(self, status, code):
            self.respond(status, "application/json", json.dumps({"error": code}).encode())

        def do_POST(self):
            if self.path != "/v1/synthesize":
                return self.fail(404, "not_found")
            auth = self.headers.get("Authorization", "").encode("latin1")
            if not authorize(auth):
                return self.fail(401, "unauthorized")
            if self.headers.get_content_type() != "application/json":
                return self.fail(415, "invalid_content_type")
            if self.headers.get("Transfer-Encoding") or len(self.headers.get_all("Content-Length", [])) != 1:
                return self.fail(400, "invalid_length")
            try:
                size = int(self.headers["Content-Length"])
            except ValueError:
                return self.fail(400, "invalid_length")
            if not 0 < size <= MAX_BODY:
                return self.fail(413, "body_size")
            try:
                body = json.loads(self.rfile.read(size).decode("utf-8"))
            except (ValueError, TimeoutError, RecursionError):
                return self.fail(400, "invalid_json")
            if not isinstance(body, dict) or set(body) != {"voice", "text"}:
                return self.fail(400, "invalid_fields")
            voice, text = body["voice"], body["text"]
            if not isinstance(voice, str) or voice not in VOICES:
                return self.fail(400, "invalid_voice")
            if not isinstance(text, str) or not 0 < len(text.strip()) <= MAX_TEXT or any(
                ord(ch) < 32 and ch not in "\n\t\r" or 0xD800 <= ord(ch) <= 0xDFFF for ch in text
            ):
                return self.fail(400, "invalid_text")
            try:
                mp3 = engine.synthesize(voice, text.strip())
                if not 0 < len(mp3) <= MAX_AUDIO:
                    raise ValueError("Invalid audio size")
            except Exception:
                return self.fail(503, "synthesis_unavailable")
            return self.respond(200, "audio/mpeg", mp3)

    return Handler


if __name__ == "__main__":
    mode = os.environ.get("ASIKON_TTS_AUTH_MODE", "token")
    if mode == "token":
        authorize = token_authorizer(os.environ["ASIKON_TTS_TOKEN"])
    elif mode == "supabase-test":
        authorize = supabase_authorizer(os.environ["ASIKON_SUPABASE_PROJECT_REF"],
                                         os.environ["ASIKON_SUPABASE_PUBLISHABLE_KEY"],
                                         os.environ.get("ASIKON_TTS_TEST_USER_ID"),
                                         test_email_sha256=os.environ.get("ASIKON_TTS_TEST_EMAIL_SHA256"))
    else:
        raise SystemExit("Unknown ASIKON_TTS_AUTH_MODE")
    tts = BengaliTTS(Path(os.environ["ASIKON_MEENU_DIR"]).resolve(),
                     Path(os.environ["ASIKON_NILA_DIR"]).resolve())
    with HTTPServer(("127.0.0.1", int(os.environ.get("ASIKON_TTS_PORT", "8711"))),
                    handler(tts, authorize)) as server:
        server.serve_forever()
