# Asikon web demo

The English three-screen Asikon UI is restored from the original published site source, commit `e15b2c7aef4d2c7c42ae46fd273429695b704b7d`. Man Pro is a visual reference only. Relative asset paths support both Vercel and GitHub Pages.

Serve locally: `python -m http.server 8000 --directory docs`. Test with `node tests/original_web_demo.test.mjs` and `node tests/web_models.test.mjs` from the repository root.

Vercel: root directory `docs`, Other framework, no build command, static files served from the root. GitHub Pages: branch main, folder /docs. The production URL is https://asikon.vercel.app/.

Public demo only: local browser data, curated practice, study notes, 14/28-day Logistic Regression estimates and in-app reminders while open. No live voice, teacher portal, participant enrollment, or background push. The six original trained OULAD models and associated research outputs remain in the repository. Existing browser model exports and parity tests are retained even though the original UI uses Logistic Regression. Do not collect real learner records here. The private research pilot is documented in ../pilot/README.md.

The separate Research Workspace at /research.html retains all original student navigation and adds nine research views. It reads existing aggregate evaluation outputs and runs all three OULAD classifiers from the same saved exports. See [RESEARCH_WORKSPACE.md](RESEARCH_WORKSPACE.md) for scope and checks.
