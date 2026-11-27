/**
 * A1 Swaara Web — InnerTube backend (zero dependencies)
 * Serves the static client and proxies YouTube's InnerTube API with
 * normalization + gentle caching. Playback uses the YouTube IFrame API
 * client-side; this server only handles metadata & search.
 */
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), 'public');
const PORT = Number(process.env.PORT || 8090);
const HOST = process.env.HOST || '0.0.0.0';

import { apiSearch, apiHome, apiBrowse, apiMoods, apiNext, apiSuggest, apiVisionFeed, apiVisionSearch, apiVisionNext } from './api/_innertube.mjs';

/* ── routing ─────────────────────────────────────────────── */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.mp4': 'video/mp4',
};
const sendJson = (res, status, data) => {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
};
const sendText = (res, status, text, type = 'text/plain; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type });
  res.end(text);
};
async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const file = normalize(join(ROOT, rel));
  if (!file.startsWith(ROOT)) return sendText(res, 403, 'Forbidden');
  try {
    const s = await stat(file);
    if (s.isDirectory()) throw new Error('dir');
    const ext = extname(file).toLowerCase();
    const fingerprinted = /[?&]v=/.test(req.url) || /[?&]v=/.test(pathname);
    const noCache = ext === '.html' || pathname.endsWith('/sw.js');
    const cacheCtl = noCache ? 'no-cache' : fingerprinted ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
    const etag = `W/"${Math.floor(s.mtimeMs)}-${s.size}"`;
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').map((t) => t.trim()).includes(etag)) {
      res.writeHead(304, { 'Cache-Control': cacheCtl, 'ETag': etag });
      return res.end();
    }
    // gzip text payloads ≥ 1 KB when the client accepts it
    const acceptsGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
    const textExts = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg', '.webmanifest', '.xml', '.txt']);
    const raw = await readFile(file);
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': cacheCtl,
      'ETag': etag,
      'Vary': 'Accept-Encoding',
    };
    if (acceptsGzip && textExts.has(ext) && raw.length >= 1024) {
      const gz = gzipSync(raw, { level: 6 });
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = gz.length;
      res.writeHead(200, headers);
      return res.end(gz);
    }
    headers['Content-Length'] = raw.length;
    res.writeHead(200, headers);
    res.end(raw);
  } catch {
    // SPA fallback
    try {
      const html = await readFile(join(ROOT, 'index.html'));
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
      res.end(html);
    } catch {
      sendText(res, 404, 'Not found');
    }
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const { pathname } = url;
    if (pathname === '/api/search') return sendJson(res, 200, await apiSearch(url));
    if (pathname === '/api/home') return sendJson(res, 200, await apiHome());
    if (pathname === '/api/browse') return sendJson(res, 200, await apiBrowse(url));
    if (pathname === '/api/moods') return sendJson(res, 200, await apiMoods());
    if (pathname === '/api/next') return sendJson(res, 200, await apiNext(url));
    if (pathname === '/api/suggest') return sendJson(res, 200, await apiSuggest(url));
    if (pathname === '/api/vision/feed') return sendJson(res, 200, await apiVisionFeed(url));
    if (pathname === '/api/vision/search') return sendJson(res, 200, await apiVisionSearch(url));
    if (pathname === '/api/vision/next') return sendJson(res, 200, await apiVisionNext(url));
    if (pathname === '/api/health') return sendJson(res, 200, { ok: true, service: 'swaara-web', time: Date.now() });
    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error('[api]', err);
    return sendJson(res, 502, { error: String(err?.message || err) });
  }
});
server.listen(PORT, HOST, () => {
  console.log(`A1 Swaara Web — InnerTube backend on http://${HOST}:${PORT}`);
});
