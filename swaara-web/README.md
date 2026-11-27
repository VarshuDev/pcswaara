# A1 Swaara Web · Music Red

The sovereign, ad-free **PC-first** music web app — the complete A→Z Swaara experience in a single page, powered by the **InnerTube** graph (no API keys, no account, no subscriptions), a cinematic **Apple Music** aesthetic (Music Red, SF system type, light + dark appearances), and a real dual-engine player with crossfade.

![A1 Swaara Web](public/assets/hero-liquid-chrome.jpg)

## Quick start

```bash
node serve.mjs           # zero dependencies, Node ≥ 18
# → A1 Swaara Web on http://localhost:8090
```

Open **http://localhost:8090** in a desktop browser. That's it — search, play, lyrics, like, build playlists.

> Env knobs: `PORT` (default 8090), `HOST` (default `0.0.0.0`), `INNERTUBE_API_KEY` (override the auto-discovered public key).

## What's inside

| Area | What you get |
|---|---|
| **Home** | Billboard hero with generative mix; live InnerTube shelves — trending, Lo-Fi/chill, song mixes & community playlists (gl=IN) |
| **Search** | 5 live tabs — Songs · Videos · Albums · Artists · Playlists — with suggestions (`/` to focus), recent chips and full keyboard nav |
| **Playback** | Dual hidden YouTube engines with **quantized crossfade**, gapless-feel transitions, shuffle / repeat-off-all-one, playback speed (0.75–2×), sleep timer |
| **Queue** | Real *Up Next* from InnerTube `/next`, click-to-jump, remove, clear, current-track highlight |
| **Lyrics** | **LRCLIB** synced karaoke — line-by-line auto-scroll, tap any line to seek, plain-text fallback, attribution |
| **Library** | Likes · Playlists (create / rename / delete / add-remove) · History — all sovereign `localStorage`, with **Export / Import JSON** |
| **Aura Stats** | Minutes, plays, unique tracks, top tracks & artists (device-local, no telemetry) |
| **Design** | Apple Music reskin — Music Red (#FA243C), SF system type, inset grouped lists, iOS-green switches, light + dark appearances with a Settings toggle, red “Liked Songs” hero, pure-black dark mode, AMOLED mode, 5 accent hues |
| **PC-first** | Sidebar nav, three-column stage, right Lyrics/Queue panel, full keyboard map, hover-reveal track actions, context menu ("More actions" → add to queue, play next, like, add to playlist, open artist, copy link) |

## Keyboard map

`/` or `Ctrl/Cmd+K` search · `Space` play/pause · `N` next · `P` previous · `L` like · `Shift+S` shuffle · `R` repeat · `Q` queue · `Shift+L` lyrics · `F` fullscreen Now Spinning · `↑`/`↓` volume · `Esc` close overlays/popovers

## Architecture

```
Browser ──► Node server (this repo, zero deps)
              ├─ GET  /              → SPA (public/)
              ├─ GET  /api/home      → InnerTube browse (normalized shelves)
              ├─ GET  /api/search    → InnerTube search (+params per tab)
              ├─ GET  /api/suggest   → InnerTube get_search_suggestions
              ├─ GET  /api/browse    → Album/playlist (tracks+header) & artist pages
              └─ GET  /api/next      → Up-Next queue
           ──► youtube.com/iframe_api (playback, client-side)
           ──► lrclib.net (lyrics, client-side, CORS-open)
           ──► i.ytimg.com / yt3.googleusercontent.com (artwork CDN)
```

InnerTube has **no CORS headers**, so the browser can't call it directly — `serve.mjs` is a same-origin proxy that adds the public WEB_REMIX client context, a 10-minute TTL in-memory cache, and normalizes raw renderers into clean JSON (`track`, `card`). Playback *streams* are intentionally delegated to the **YouTube IFrame Player API** (their terms + our IP situation mean `/player` GETs come back `LOGIN_REQUIRED`); a side benefit: the visitor's own browser, region and session handle the actual audio.

The InnerTube API key is the same **public** key shipped inside youtube.com's page — it is discovered at runtime (`INNERTUBE_API_KEY` env wins if present). No private credentials anywhere.

## Files

```
serve.mjs               zero-dependency Node proxy + static host
public/index.html       SPA shell (sidebar · stage · right panel · player · overlay)
public/css/app.css      Apple Music design system ("Music Red", dual appearance) (PC-first, responsive floors)
public/js/lib.js        icons · formatting · toasts · context menu · track rows
public/js/api.js        proxy client
public/js/store.js      likes / playlists / history / stats / settings (export-import)
public/js/player.js     dual-engine crossfade player + queue + transport
public/js/lyrics.js     LRCLIB sync engine
public/js/views.js      router + Home/Search/Library/Stats/Settings/Detail views
public/js/app.js        boot · keyboard · ambient canvas · popovers
public/assets/hero-liquid-chrome.jpg
```

## Notes & honest limits

- **Embedding-restricted videos** can't play anywhere (IFrame API is the law) — the player auto-skips them with a toast.
- Home shelves for signed-out clients vary per request; the layout adapts to whatever shelves InnerTube serves (mixes/quick-picks/community/charts).
- Lyrics coverage depends on LRCLIB (community database); instrumentals and very fresh releases may miss.
- Want it on your phone? The responsive floor works, but the design is tuned for ≥ 1280px with a mouse. **iPhone:** shipped as a PWA (Add to Home Screen) and as a Capacitor shell distributed via AltStore/SideStore — see `IOS-BUILD.md`.

## Deploy

- **Self-host (Node 18+):** `node serve.mjs` — static client + InnerTube proxy with gzip/ETag/304 on :8090.
- **Vercel:** zero-config static + serverless (`vercel.json` + `api/[...path].js` + shared `api/_innertube.mjs`). See `DEPLOY-VERCEL.md`.
- **Free domain:** `swaara.is-a.dev` / `a1swaara.js.org` / `swaara.devs.li` all verified available 2026-11-24 — see `DEPLOY-DOMAIN.md` (order of operations matters: claim Vercel first, then DNS).
- **iPhone:** HTTPS host (Vercel or your domain) → Safari → Share → **Add to Home Screen** — full PWA with offline shell.

## Dev

Syntax: `node --check` every file. Behavioral smoke tests: jsdom + a running server (see commit history). No build step, no bundler, no framework — open it, read it, hack it.

**GPLv3** · Sibling to [VarshuDev/A1Swaara](https://github.com/VarshuDev/A1Swaara) (Android) — same soul, different body. iOS shell lives in `mobile/` (Capacitor + AltStore/SideStore, unsigned IPA via `.github/workflows/ios-ipa.yml`).
