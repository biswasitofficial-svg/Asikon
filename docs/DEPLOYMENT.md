# Asikon web preview

This directory is a self-contained static website. Serve it over HTTPS (GitHub Pages or Vercel) or locally using `python -m http.server 8000 --directory docs` from the repository root.

The compressed model exports are produced by `python scripts/export_web_models.py` from the six model artifacts. Browser inference is tested against 48 synthetic feature vectors with all three estimators by `node tests/web_models.test.mjs`. Gzip DecompressionStream requires a current browser. Study notes, model inputs and preferences remain device-local. The voice prompt reader uses the browser speech synthesis; it is not OpenAI Realtime. No participant enrollment, remote teacher access, background push notification or cloud synchronization is implemented here.

For production research deployment, see [the private backend instructions](../pilot/README.md).
