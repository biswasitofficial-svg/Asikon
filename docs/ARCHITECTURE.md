# Asikon hosting architecture

## Current production

| Component | Responsibility |
|---|---|
| Cloudflare student Worker | Serves the app shell and authenticated `/api/*` on `asikon.asikon.workers.dev`. |
| Vercel | Serves the public landing page, the stable Android download, and a compatibility student entry for existing app and auth links. |
| Supabase | Provides authentication and the existing Asikon tables, policies and RPCs. |
| AI and voice | The student Worker has a Workers AI binding and the existing Gemini/Groq configuration. The optional OpenAI Realtime voice endpoint uses a server-side secret. |
| Android | The student APK wraps the web app in a WebView. It restricts native controls to the origin compiled into the APK. |
| Research | Python datasets, experiment code and artifacts are maintained separately. The browser research workspace displays aggregate and synthetic evidence. |

## Prepared Cloudflare production topology

| Public hostname | Cloudflare route |
|---|---|
| `asikon.com` | Public landing page and Android download |
| `www.asikon.com` | Redirects public landing entry URLs to `asikon.com` |
| `app.asikon.com` | Student app, research workspace and `/api/*` |

The two Workers share the routing entry, build tooling and source assets. The student build carries the APK for existing downloads. The landing build uses the same site assets as the temporary Vercel fallback. The custom landing routes app entry links to the student Worker. The legacy Cloudflare landing retains its student entry and forwards its same-origin API through a Worker service binding. [Build](build.mjs) · [Worker](student-app/worker.mjs)

The checked-in Workers configuration keeps workers.dev enabled. The custom-domain routes are commented until Cloudflare activates the zone. After attaching and verifying the routes, switch `customDomainsEnabled` to `true` in the shared public configuration and rebuild. Landing links, canonical metadata, generated QR codes, Worker redirects and newly built Android wrappers use that configuration. The PWA manifest keeps same-origin start URLs and scope so existing installs keep their app identity. [Domain configuration](domains.json)

Old public landing visits move to the canonical site on cutover. The Vercel fallback handles the root redirect in the browser after recognizing legacy auth callbacks and app entry fragments. APK download URLs continue to serve the same artifact. The old student Worker hostname continues serving its app, API and auth callbacks because existing APKs embed that origin and use its local session storage. A current APK update can introduce the new origin after testing sign-in and recovery there. [Deployment guide](DEPLOYMENT.md#domain-setup)

## Deprecated Vercel adapters

The project-root `docs/api/` compatibility shims, the implementation in `docs/student-app/api/`, and the helpers in `docs/student-app/lib/` are deprecated. The old `docs/lib/` location was moved under `student-app/`. Retain these files and the temporary Vercel fallback until all of the following pass:

- Cloudflare DNS activation and TLS on the apex, www and app. Verify redirects, stable download links and deployed asset versions.
- Auth confirmation, recovery, sign-out and API parity using disposable test accounts on the custom app domain. Verify account isolation and secret handling.
- Existing APK and PWA launch on the workers.dev origin and newly signed APK launch on the custom app origin. Confirm both share the expected Supabase account data after sign-in.
- Review traffic and compatibility needs for Vercel `/student`, emailed auth callbacks, public QR links and the APK URL. Keep any redirect needed by published links before retiring the fallback.
