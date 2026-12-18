# Asikon Bengali CPU voice pilot

This optional, independent service turns new Bengali **question text** into MP3 audio. It does not accept or transcribe recordings. The approved sample clips are separate; they are not reused as answers to dynamic text.

## Setup

1. On a trusted CPU host install eSpeak NG (with Bengali data) and FFmpeg. Create a Python environment and install numpy, onnxruntime and sherpa-onnx (versions exercised: 2.5.5, 1.32.0 and 2.0.4 respectively; Python 3.12). Keep downloads outside the repository.
2. For মীনু, use [Xeven7/tiny-swara](https://huggingface.co/Xeven7/tiny-swara/tree/9432a340c46249c8acae4ff4b062d46b9cbd1991), revision `9432a340c46249c8acae4ff4b062d46b9cbd1991`. Include inference.py, config.json, inventory.json, lexicon.json, tiny_voca, and onnx/tiny-swara-int8.onnx. Review the upstream Python code before installing, and check the INT8 file SHA-256 `f3080233715cf22ebf519cfc1f81a8ebe4c937c0cdce0285b2cf51998c64eabb`. Model Apache-2.0, Rasa data CC BY 4.0.
3. For নীলা, use [Bolo SYSPIN Bengali female](https://huggingface.co/codebucketsolutions/bolo-syspin-bengali-female/tree/c344ee1197e62d6be373cb9e14634a94931bdf12), revision `c344ee1197e62d6be373cb9e14634a94931bdf12`. Include model.onnx and tokens.txt. Model MIT, SYSPIN data CC BY 4.0.
4. Set `ASIKON_MEENU_DIR` and `ASIKON_NILA_DIR` to those asset directories. Set a random 32+ ASCII-character `ASIKON_TTS_TOKEN` through your secret manager, never in a file tracked by Git. Start with `python service.py`; the server only binds `127.0.0.1:8711` (override port via `ASIKON_TTS_PORT`). Run `python -B -m unittest -v` to exercise contract and auth tests.

Optional account-scoped pilot: set `ASIKON_TTS_AUTH_MODE=supabase-test`, `ASIKON_SUPABASE_PROJECT_REF`, and `ASIKON_SUPABASE_PUBLISHABLE_KEY` (never use the service-role key). Set one permitted, confirmed test user via `ASIKON_TTS_TEST_USER_ID` or `ASIKON_TTS_TEST_EMAIL_SHA256` (lowercase, trimmed email encoded UTF-8). In this mode authenticate with the student's existing Supabase bearer JWT. The service checks the originating project directly, with redirects blocked, and does not store tokens. Keep test mode separate from any future general student deployment.

Call `POST /v1/synthesize` with `Authorization: Bearer <token>`, `Content-Type: application/json`, and `{"voice":"meenu","text":"আপনি আজ কী শিখেছেন?"}`. Valid voice IDs: `meenu`, `nila`. Request text max 600 characters. Successful response: `audio/mpeg`, up to 512 KiB, non-cacheable. No question or request data is intentionally logged/stored. Voice modes should fall back gracefully if synthesis is unavailable and should wait for successful playback completion before listening.

Loopback HTTP is a single-CPU-worker pilot, not a standalone public production server. If bridged, terminate authenticated HTTPS in a managed gateway, limit to this route with abuse protection and quotas, deny unrelated routes, and forward only question text (never full conversation/recordings). Do not turn a temporary tunnel into a durable release. Load, latency, broad account access, and a real Android call need separate verification.

## Temporary outbound-only Android pilot

The optional Worker Durable Object relay avoids publishing a server port. Its queue holds at most two questions in memory for 15 seconds and writes no question, answer, token or audio to persistent storage. The signed-in pilot learner must opt into the call and pass the existing call-turn reservation. The short-lived CPU runner claims a job over authenticated HTTPS, produces the chosen voice, and returns only MP3. It receives question text and a job ID, not the learner's token, answers or microphone audio. The relay is not intended as production infrastructure.

To configure, set an expiry in `ASIKON_SELFHOST_TTS_UNTIL` and the hash of a random 32-byte hex runner secret in `ASIKON_SPEECH_RUNNER_SHA256`. Install the CPU dependencies/models above and launch `relay_runner.py` with the plaintext secret only in `ASIKON_SPEECH_RUNNER_TOKEN`, and matching expiry epoch in `ASIKON_SPEECH_RUNNER_DEADLINE_EPOCH`. The secret must not go in Git, the browser or a user message. The process exits at the deadline or if disabled. A successful temporary pilot does not imply uptime or a stable production host.
