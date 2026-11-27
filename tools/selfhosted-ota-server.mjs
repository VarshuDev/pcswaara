/**
 * A1 Swaara — Standalone Self-Hosted OTA Update Server
 * Zero-dependency Node.js HTTP server supporting HTTP Range requests,
 * blockmaps, sha512 verification files, and web dashboard.
 *
 * Usage:
 *   node tools/selfhosted-ota-server.mjs [port] [distDirectory]
 *   Default port: 3000
 *   Default dir: ./dist
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.argv[2] || process.env.OTA_PORT || 3000);
const HOST = process.env.OTA_HOST || '0.0.0.0';
const DIST_DIR = resolve(process.argv[3] || process.env.OTA_DIR || join(__dirname, '../dist'));

const MIME_MAP = {
  '.yml': 'text/yaml; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.exe': 'application/vnd.microsoft.portable-executable',
  '.blockmap': 'application/octet-stream',
  '.zip': 'application/zip',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

function sendDashboard(res, files, port) {
  const fileRows = files
    .map((f) => {
      const mb = (f.size / (1024 * 1024)).toFixed(2);
      const isExe = f.name.endsWith('.exe');
      const isYml = f.name.endsWith('.yml');
      const badge = isExe ? 'INSTALLER' : isYml ? 'UPDATE MANIFEST' : 'METADATA';
      const color = isExe ? '#FA243C' : isYml ? '#34C759' : '#0A84FF';
      return `
      <tr>
        <td style="padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.08);"><a href="/updates/${encodeURIComponent(f.name)}" download style="color:#FFF;text-decoration:none;font-weight:600;">${f.name}</a></td>
        <td style="padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.08);"><span style="background:${color}22;color:${color};font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px;">${badge}</span></td>
        <td style="padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.08);color:rgba(255,255,255,0.6);">${mb} MB</td>
        <td style="padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.08);color:rgba(255,255,255,0.4);">${new Date(f.mtime).toLocaleString()}</td>
      </tr>
    `;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>A1 Swaara — Self-Hosted OTA Update Server</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { background: #0D0D10; color: #F5F5F7; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 40px 20px; display: flex; justify-content: center; }
    .wrap { max-width: 860px; width: 100%; }
    .card { background: #18181C; border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 28px; margin-bottom: 24px; box-shadow: 0 16px 40px rgba(0,0,0,0.5); }
    h1 { margin: 0 0 8px; font-size: 26px; font-weight: 800; color: #fff; }
    p { color: rgba(255,255,255,0.65); line-height: 1.5; margin: 0 0 18px; }
    .url-box { background: rgba(250,36,60,0.1); border: 1px solid rgba(250,36,60,0.3); border-radius: 10px; padding: 12px 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    code { font-family: ui-monospace, Menlo, Consolas, monospace; color: #FF8FA0; font-size: 14px; word-break: break-all; }
    table { width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; }
    th { padding: 12px 14px; border-bottom: 1px solid rgba(255,255,255,0.15); color: rgba(255,255,255,0.4); font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
        <div style="width:14px;height:14px;border-radius:50%;background:#34C759;box-shadow:0 0 10px #34C759;"></div>
        <span style="font-size:12px;font-weight:700;color:#34C759;text-transform:uppercase;letter-spacing:0.1em;">OTA Server Online</span>
      </div>
      <h1>A1 Swaara OTA Update Server</h1>
      <p>This server serves OTA update packages (<code>latest.yml</code>, <code>.exe</code>, and <code>.blockmap</code>) with full HTTP Range request support for instant client auto-updates.</p>
      
      <div style="margin-bottom:8px;font-size:12px;font-weight:600;color:rgba(255,255,255,0.8);">Enter this URL into A1 Swaara Settings &gt; "Self-Hosted OTA Server URL":</div>
      <div class="url-box">
        <code id="feedUrl">http://localhost:${port}/updates</code>
      </div>
    </div>

    <div class="card">
      <h2 style="margin:0 0 16px;font-size:18px;font-weight:700;">Hosted Update Artifacts in <code>${DIST_DIR}</code></h2>
      ${
        files.length === 0
          ? '<p style="color:rgba(255,255,255,0.4);margin:0;">No build artifacts found yet. Run <code>npm run dist</code> to build the Windows installer and update manifests.</p>'
          : `<table>
              <thead>
                <tr>
                  <th>File</th>
                  <th>Type</th>
                  <th>Size</th>
                  <th>Last Modified</th>
                </tr>
              </thead>
              <tbody>
                ${fileRows}
              </tbody>
            </table>`
      }
    </div>
  </div>
</body>
</html>`;

  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
  });
  res.end(html);
}

function handleStaticFile(req, res, filePath) {
  if (!existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 Not Found');
  }

  const stat = statSync(filePath);
  if (stat.isDirectory()) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('403 Forbidden');
  }

  const ext = extname(filePath).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  const range = req.headers.range;

  const defaultHeaders = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Range, Content-Type, Accept',
    'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
  };

  // Support HTTP Range requests (required for electron-builder blockmap differential downloads)
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;

    if (start >= stat.size || end >= stat.size || start > end) {
      res.writeHead(416, {
        ...defaultHeaders,
        'Content-Range': `bytes */${stat.size}`,
      });
      return res.end();
    }

    const chunksize = end - start + 1;
    const stream = createReadStream(filePath, { start, end });

    res.writeHead(206, {
      ...defaultHeaders,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': chunksize,
    });
    return stream.pipe(res);
  }

  // Full file response
  res.writeHead(200, {
    ...defaultHeaders,
    'Content-Length': stat.size,
  });
  createReadStream(filePath).pipe(res);
}

const server = createServer((req, res) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, Content-Type, Accept',
      'Access-Control-Max-Age': '86400',
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  // Health check
  if (pathname === '/health' || pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return res.end(JSON.stringify({ ok: true, service: 'a1-swaara-ota-server', time: Date.now() }));
  }

  // Dashboard at /
  if (pathname === '/' || pathname === '/dashboard') {
    let files = [];
    if (existsSync(DIST_DIR)) {
      try {
        files = readdirSync(DIST_DIR)
          .filter((f) => f.endsWith('.exe') || f.endsWith('.yml') || f.endsWith('.blockmap') || f.endsWith('.zip'))
          .map((f) => {
            const s = statSync(join(DIST_DIR, f));
            return { name: f, size: s.size, mtime: s.mtimeMs };
          })
          .sort((a, b) => b.mtime - a.mtime);
      } catch (e) {
        console.error('Error reading dist directory:', e);
      }
    }
    return sendDashboard(res, files, PORT);
  }

  // Handle files under /updates/ or direct root requests (e.g. /latest.yml or /updates/latest.yml)
  let targetFileName = pathname;
  if (targetFileName.startsWith('/updates/')) {
    targetFileName = targetFileName.replace(/^\/updates\//, '');
  } else if (targetFileName.startsWith('/')) {
    targetFileName = targetFileName.slice(1);
  }

  const filePath = resolve(DIST_DIR, targetFileName);
  // Prevent directory traversal
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  return handleStaticFile(req, res, filePath);
});

server.listen(PORT, HOST, () => {
  console.log(`\n======================================================`);
  console.log(`🚀 A1 Swaara Self-Hosted OTA Server is RUNNING!`);
  console.log(`📡 URL:       http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`📦 Feed URL:  http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/updates`);
  console.log(`📁 Directory: ${DIST_DIR}`);
  console.log(`======================================================\n`);
});
