/**
 * Vercel serverless entry — routes /api/* to the shared InnerTube core.
 * Static assets are served from /public (see vercel.json). Node.js runtime.
 */
import { apiSearch, apiHome, apiBrowse, apiMoods, apiNext, apiSuggest, apiVisionFeed, apiVisionSearch, apiVisionNext } from './_innertube.mjs';

const send = (res, status, data) => {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
};

export default async function handler(req, res) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const p = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
    switch (p) {
      case 'search': return send(res, 200, await apiSearch(url));
      case 'home':   return send(res, 200, await apiHome());
      case 'browse': return send(res, 200, await apiBrowse(url));
      case 'moods':  return send(res, 200, await apiMoods());
      case 'next':   return send(res, 200, await apiNext(url));
      case 'suggest':return send(res, 200, await apiSuggest(url));
      case 'vision/feed':  return send(res, 200, await apiVisionFeed(url));
      case 'vision/search':return send(res, 200, await apiVisionSearch(url));
      case 'vision/next': return send(res, 200, await apiVisionNext(url));
      case 'health': return send(res, 200, { ok: true, service: 'swaara-web', runtime: 'vercel', time: Date.now() });
      default:       return send(res, 404, { error: 'Unknown endpoint: /api/' + p });
    }
  } catch (err) {
    return send(res, 502, { error: String((err && err.message) || err) });
  }
}
