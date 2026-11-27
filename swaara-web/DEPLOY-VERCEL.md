# A1 Swaara Web → Vercel

Free hosting with HTTPS (auto TLS + `*.vercel.app` domain + custom domains) — ideal for the iPhone PWA, since Add-to-Home-Screen requires HTTPS.

## Architecture on Vercel

Same behavior as the self-hosted Node server, split three ways:

| Piece | Path | What it does |
|---|---|---|
| Static site | `public/` (via `outputDirectory`) | HTML/CSS/JS/fonts/icons/splash — CDN-cached globally |
| Serverless API | `api/[...path].js` | All `/api/*` routes — Node runtime, zero deps |
| Shared core | `api/_innertube.mjs` | The exact same InnerTube normalization + TTL cache `serve.mjs` uses — no drift between local and Vercel |

Zero build step, zero framework, zero paid features.

## Deploy — option A (GitHub, recommended)

1. Push this repo to GitHub.
2. vercel.com → **Add New… → Project** → import the repo.
3. Framework preset: **Other**. Build command: leave empty. Output directory: `public` (already in `vercel.json`).
4. Deploy. That's it — `https://<project>.vercel.app` is live with HTTPS.

## Deploy — option B (CLI)

```bash
npm i -g vercel
vercel login        # opens a browser URL, paste the code shown in your terminal
cd swaara-web
vercel              # first run links a project
vercel --prod       # production deploy
```

## After deploy

- **iPhone:** open `https://<project>.vercel.app` in Safari → Share → **Add to Home Screen**. Full-screen, offline-capable (service worker), status-bar styled — the whole iOS PWA work ships with it.
- **Custom domain:** Vercel → Project → Settings → Domains → add; records via your registrar. HTTPS is automatic.
- **Redeploys:** every push to `main` redeploys. Bump the `?v=` counter in `index.html`, `sw.js` (`swaara-shell-vN`) and `/tmp` tooling together when you change CSS/JS — same ritual as before.

## Honest limits on serverless

- **Cold starts** — first `/api/*` hit after idle may take ~1s; cached responses (10 min TTL) absorb repeat hits. The PWA precaches the shell, so music UI stays instant.
- **In-memory cache is per-instance** — on Vercel it resets on cold start; fine for an InnerTube front-end (upstream is the bottleneck and it's cached well enough). For multi-instance consistency, swap the `cache` Map in `api/_innertube.mjs` for Vercel KV/Redis — one-file change.
- **No catch-all rewrite by design.** The app has zero client-side **paths** (hash-free `data-view` switching), so `/` + static files + `/api/*` cover everything. A greedy `/(.*)` → `index.html` rewrite is applied **before** the auto-generated `/api/:path*` route and would swallow the API as HTML (verified by test — removed it). Unknown paths return Vercel's 404, which is correct for this app.
- **Local build verified end-to-end** (`.vercel/output`): function `api/[...path].js` on `nodejs26.x`, `/api/*` routed ahead of any static fallthrough, asset cache headers intact. Live anonymous deploy sanity-checked with curl: `/api/health` → `application/json`, `/api/search` and `/api/home` → real InnerTube JSON, `/` → `text/html`, `sw.js` correct MIME.
- **Payload limits** — serverless responses are capped (4.5 MB on Hobby); InnerTube shelves are ≤ ~100 KB, so you're miles away.
- Hobby plan is for personal projects; it's free, HTTPS included, no credit card.

## Troubleshooting — CLI auth on the claimed project

The claimed project lives under the **team scope** (`varshudev-projects`, `Hobby` plan, CLI orgId `team_…`). A token created with **Personal account** scope can authenticate `whoami`/`projects list` but will fail at deploy/link time (`Not authorized … scope "varshudev-projects"` / `No teams available`). Create the token with the **varshudev-projects team** selected as scope (or Full Account), and deploy with `--scope varshudev-projects`. `vercel login` (browser device flow) also works when run interactively.
