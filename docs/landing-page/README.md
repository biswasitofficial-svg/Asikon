# Asikon public landing page

This folder is kept separate from the student application.

- `index.html` is the public bilingual landing-page source.
- `about-static/` contains its images, scripts, fonts, React runtime and the Android APK download.
- Vercel project root remains `docs/`; `docs/vercel.json` runs `npm run build -- --landing`.
- The landing build packages the student app at `/student.html` to preserve existing authentication/recovery links.
- The Cloudflare production workflow does not deploy this folder. Cloudflare serves only the student app.

Do not copy landing-page media into the student app's Cloudflare bundle, except for the single APK file needed by the stable app download route.
