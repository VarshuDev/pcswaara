/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · API layer — talks to the local InnerTube proxy
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.api = {
  async _get(path, params = {}) {
    const qs = new URLSearchParams(params);
    const res = await fetch(`${path}?${qs}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.error) throw new Error(json.error);
    return json;
  },
  home: () => SWAARA.api._get('/api/home'),
  search: (q, tab = 'songs') => SWAARA.api._get('/api/search', { q, tab }),
  suggest: (q) => SWAARA.api._get('/api/suggest', { q }),
  browse: (id, extra = {}) => SWAARA.api._get('/api/browse', { id, ...extra }),
  moods: () => SWAARA.api._get('/api/moods'),
  next: (videoId, playlistId) => SWAARA.api._get('/api/next', playlistId ? { videoId, playlistId } : { videoId }),
};

/* Curated client-side rows layered on top of InnerTube discovery —
   every tile plays through InnerTube / IFrame, no hand-rolled catalog. */
SWAARA.clientRows = {
  trending: { title: 'Trending in India', kicker: 'MAXIMUM RELEVANCE · IN', query: 'trending india 2025', tab: 'songs', mode: 'list' },
  lofi: { title: 'Lo-Fi & Chill', kicker: 'LATE NIGHT FREQUENCY', query: 'lofi chill study beats', tab: 'songs', mode: 'list' },
};
