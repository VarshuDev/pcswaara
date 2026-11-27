/**
 * A1 Swaara Web — InnerTube shared core (zero dependencies)
 * Used by BOTH serve.mjs (local/self-hosted) and api/[...path].js (Vercel serverless).
 * Keep behavior byte-identical between the two runtimes.
 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

/* ── InnerTube client contexts ───────────────────────────── */
const CLIENTS = {
  music: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.00.00', hl: 'en', gl: 'IN' },
  web: { clientName: 'WEB', clientVersion: '2.20250114.01.00', hl: 'en', gl: 'IN' },
};

/* ── tiny TTL cache ──────────────────────────────────────── */
const cache = new Map(); // key → { at, ttl, value }
const CACHE_TTL = 10 * 60 * 1000;
function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > hit.ttl) { cache.delete(key); return null; }
  return hit.value;
}
function cacheSet(key, value, ttl = CACHE_TTL) {
  if (cache.size > 600) cache.clear();
  cache.set(key, { at: Date.now(), ttl, value });
}

/* ── upstream fetch helpers ──────────────────────────────── */
let API_KEY = process.env.INNERTUBE_API_KEY || '';
let apiKeyFetchedAt = 0;
async function getApiKey() {
  if (API_KEY && Date.now() - apiKeyFetchedAt < 6 * 3600e3) return API_KEY;
  const res = await fetch('https://www.youtube.com/', { headers: { 'User-Agent': UA } });
  const html = await res.text();
  const m = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
  if (!m) throw new Error('Could not locate INNERTUBE_API_KEY');
  API_KEY = m[1];
  apiKeyFetchedAt = Date.now();
  return API_KEY;
}
async function innertube(path, body, { host = 'https://music.youtube.com', client = 'music', ttl } = {}) {
  const key = await getApiKey();
  const payload = { context: { client: CLIENTS[client] }, ...body };
  const cacheKey = `${client}:${path}:${JSON.stringify(body)}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;
  const res = await fetch(`${host}/youtubei/v1/${path}?key=${key}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': UA,
      Origin: host,
      Referer: host + '/',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`InnerTube ${path} → HTTP ${res.status}`);
  const json = await res.json();
  if (ttl !== 0) cacheSet(cacheKey, json, ttl);
  return json;
}

/* ── normalization helpers ───────────────────────────────── */
const texts = (node) => {
  const out = [];
  const walk = (o) => {
    if (!o) return;
    if (Array.isArray(o)) return o.forEach(walk);
    if (typeof o !== 'object') return;
    if (typeof o.text === 'string') out.push(o.text);
    if (typeof o.simpleText === 'string') out.push(o.simpleText);
    for (const v of Object.values(o)) walk(v);
  };
  walk(node);
  return out.join('');
};
const joinRuns = (node) => texts(node);
const pickThumb = (thumbs) => {
  if (!thumbs?.length) return '';
  const best = thumbs.reduce((a, b) => ((b.width || 0) > (a.width || 0) ? b : a));
  return (best.url || '')
    .replace(/=w\d+-h\d+[^=]*$/, '=w544-h544-l90-rj')
    .replace(/=s\d+$/, '=s544');
};
const durationToSec = (text) => {
  if (!text) return 0;
  const parts = String(text).trim().split(':').map((n) => parseInt(n, 10));
  if (parts.some(Number.isNaN)) return 0;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
};
const findAll = (o, key, out = []) => {
  if (!o) return out;
  if (Array.isArray(o)) return o.forEach((v) => findAll(v, key, out)), out;
  if (typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      if (k === key) out.push(v);
      else findAll(v, key, out);
    }
  }
  return out;
};

/** Normalize a musicResponsiveListItemRenderer → track-ish or card object. */
function normalizeResponsiveItem(r, { allowCard = false } = {}) {
  const overlay = r?.overlay?.musicItemThumbnailOverlayRenderer;
  const playBtn = overlay?.content?.musicPlayButtonRenderer;
  const watchEp = playBtn?.playNavigationEndpoint?.watchEndpoint;
  const playlistEp = playBtn?.playNavigationEndpoint?.watchPlaylistEndpoint;
  const cols = r?.flexColumns || [];
  const col = (i) => cols[i]?.musicResponsiveListItemFlexColumnRenderer?.text;
  const c0 = col(0);
  const c1 = col(1);
  const c2 = col(2);

  // Title + primary navigation
  const titleRun = c0?.runs?.[0] || {};
  const nav = titleRun.navigationEndpoint || {};
  const browseId = nav.browseEndpoint?.browseId || null;
  const videoId = nav.watchEndpoint?.videoId || watchEp?.videoId || r?.playlistItemData?.videoId || null;

  // Second column: artists (channel browseIds), album (MPREb), duration, year
  const artistIds = [];
  let albumId = null;
  let album = null;
  let durText = null;
  if (c1?.runs) {
    for (const run of c1.runs) {
      const b = run.navigationEndpoint?.browseEndpoint?.browseId;
      if (b?.startsWith('UC')) artistIds.push(b);
      else if (b?.startsWith('MPRE')) { albumId = b; album = run.text; }
    }
    const flat = texts(c1);
    const m = flat.match(/(\d{1,2}:\d{2})(?!.*\d{1,2}:\d{2})/);
    if (m) durText = m[1];
  }
  const artist = (c1?.runs || [])
    .filter((run) => run.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('UC'))
    .map((run) => run.text)
    .join(', ') || texts(c1).split(' • ')[0] || '';

  const thumb = pickThumb(r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);
  const plays = texts(c2) || null;

  if (!videoId && (browseId || allowCard)) {
    // Card (album / artist / playlist)
    return {
      kind: 'card',
      id: browseId,
      cardType: browseId?.startsWith('MPRE') ? 'album'
        : browseId?.startsWith('MPR') ? 'artist'
        : browseId?.startsWith('VL') ? 'playlist'
        : browseId?.startsWith('UC') ? 'artist' : 'album',
      title: texts(c0),
      sub: texts(c1),
      art: thumb,
    };
  }
  if (!videoId) return null;
  return {
    kind: 'track',
    id: videoId,
    title: texts(c0),
    artist,
    artistIds,
    album,
    albumId,
    dur: durationToSec(durText),
    durText: durText || '',
    plays,
    art: thumb,
    mixId: watchEp?.playlistId || playlistEp?.playlistId || nav.watchEndpoint?.playlistId || null,
  };
}

function normalizeTwoRow(r) {
  const thumb = pickThumb(
    r?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails
  );
  const ep = r?.navigationEndpoint || r?.title?.runs?.[0]?.navigationEndpoint;
  const browseId = ep?.browseEndpoint?.browseId || null;
  const watchPl = ep?.watchPlaylistEndpoint?.playlistId || null;
  const isPlaylist = Boolean(browseId?.startsWith('VL') || watchPl);
  const id = (browseId || (watchPl ? `VL${watchPl}` : null));
  return {
    kind: 'card',
    id,
    cardType: isPlaylist ? 'playlist' : browseId?.startsWith('MPRE') ? 'album' : browseId?.startsWith('UC') ? 'artist' : 'playlist',
    title: texts(r?.title),
    sub: texts(r?.subtitle),
    art: thumb,
    playlistId: watchPl || (browseId?.startsWith('VL') ? browseId.slice(2) : null),
  };
}

/** Parse a twoColumn browse (album / playlist) into tracks + header. */
function normalizeBrowseDetail(id, json) {
  const contents = json?.contents?.twoColumnBrowseResultsRenderer;
  const headerRenderer =
    contents?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer ||
    contents?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicDetailHeaderRenderer ||
    {};
  const title = texts(headerRenderer?.title || headerRenderer?.header?.musicResponsiveHeaderRenderer?.title);
  const sub = texts(headerRenderer?.subtitle);
  const art = pickThumb(
    headerRenderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    headerRenderer?.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails
  );
  const shelfContents =
    findAll(json, 'musicPlaylistShelfRenderer')[0]?.contents ||
    findAll(json, 'musicShelfRenderer')[0]?.contents || [];
  const tracks = [];
  for (const item of shelfContents) {
    const r = item?.musicResponsiveListItemRenderer;
    if (!r) continue;
    const t = normalizeResponsiveItem(r);
    if (t?.kind === 'track') tracks.push(t);
  }
  const kind = id.startsWith('VL') || id.startsWith('PL') || id.startsWith('RDCL') ? 'playlist' : 'album';
  const playlistId = kind === 'playlist' ? (id.startsWith('VL') ? id.slice(2) : id) : null;
  return { kind, id, playlistId, title, sub, art, tracks };
}

function normalizeArtist(id, json) {
  const header =
    findAll(json, 'musicImmersiveHeaderRenderer')[0] ||
    findAll(json, 'musicVisualHeaderRenderer')[0] || {};
  const name = texts(header?.title);
  const sub = texts(header?.subscriptionButton?.subscribeButtonRenderer?.subscriberCountText) ||
              texts(header?.subtitle);
  const art = pickThumb(header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);
  const topShelf = findAll(json, 'musicShelfRenderer')[0];
  const topSongs = [];
  for (const item of topShelf?.contents || []) {
    const r = item?.musicResponsiveListItemRenderer;
    if (!r) continue;
    const t = normalizeResponsiveItem(r);
    if (t?.kind === 'track') topSongs.push(t);
  }
  const albums = [];
  const singles = [];
  for (const carousel of findAll(json, 'musicCarouselShelfRenderer')) {
    const shelfTitle = texts(carousel?.header?.musicCarouselShelfBasicHeaderRenderer?.title).toLowerCase();
    const target = shelfTitle.includes('single') || shelfTitle.includes('ep') ? singles : albums;
    for (const item of carousel?.contents || []) {
      const twoRow = item?.musicTwoRowItemRenderer;
      if (twoRow) {
        const card = normalizeTwoRow(twoRow);
        if (card.id) target.push(card);
      }
    }
  }
  return { kind: 'artist', id, name, sub, art, topSongs, albums, singles };
}

const SEARCH_PARAMS = {
  songs: 'EgWKAQIIAWoKEAoQCRADEAQQBQ%3D%3D',
  videos: 'EgWKAQIQAWoKEAoQCRAEEAQQBQ%3D%3D',
  albums: 'EgWKAQIYAWoKEAoQChADEAQQBQ%3D%3D',
  artists: 'EgWKAQIgAWoKEAoQChADEAQQBQ%3D%3D',
  playlists: 'EgWKAQIoAWoKEAoQCRADEAQQBQ%3D%3D',
};

export async function apiSearch(url) {
  const q = (url.searchParams.get('q') || '').trim();
  const tab = url.searchParams.get('tab') || 'songs';
  if (!q) return { query: q, tab, items: [] };
  const body = { query: q };
  if (SEARCH_PARAMS[tab]) body.params = decodeURIComponent(SEARCH_PARAMS[tab]);
  const json = await innertube('search', body, { ttl: 5 * 60e3 });
  const shelf =
    json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.[
      Object.keys(json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0] || {})[0]
    ];
  const items = [];
  for (const item of shelf?.contents || []) {
    const r = item?.musicResponsiveListItemRenderer || item?.musicTwoRowItemRenderer;
    if (!r) continue;
    const norm = item?.musicTwoRowItemRenderer ? normalizeTwoRow(r) : normalizeResponsiveItem(r, { allowCard: ['albums', 'artists', 'playlists'].includes(tab) });
    if (norm) items.push(norm);
  }
  return { query: q, tab, items };
}

export async function apiHome() {
  const json = await innertube('browse', { browseId: 'FEmusic_home' }, { ttl: 10 * 60e3 });
  const shelves = findAll(json, 'musicCarouselShelfRenderer');
  const sections = [];
  for (const shelf of shelves) {
    const title = texts(shelf?.header?.musicCarouselShelfBasicHeaderRenderer?.title);
    if (!title) continue;
    const items = [];
    for (const item of shelf?.contents || []) {
      if (item?.musicTwoRowItemRenderer) {
        const card = normalizeTwoRow(item.musicTwoRowItemRenderer);
        if (card.id) items.push(card);
      } else if (item?.musicResponsiveListItemRenderer) {
        const t = normalizeResponsiveItem(item.musicResponsiveListItemRenderer);
        if (t) items.push(t);
      }
    }
    if (items.length) sections.push({ title, items });
  }
  return { sections };
}

export async function apiMoods() {
  const json = await innertube('browse', { browseId: 'FEmusic_moods_and_genres' }, { ttl: 60 * 60e3 });
  const grids = findAll(json, 'gridRenderer');
  const toTile = (btn) => {
    const r = btn?.musicNavigationButtonRenderer;
    if (!r) return null;
    const title = texts(r?.buttonText);
    let raw = r?.solid?.leftStripeColor ?? r?.solid?.backgroundColor ?? 0;
    raw = (raw >>> 0); // signed int → unsigned
    const hex = '#' + (raw & 0xffffff).toString(16).padStart(6, '0');
    const params = r?.clickCommand?.browseEndpoint?.params || null;
    const browseId = r?.clickCommand?.browseEndpoint?.browseId || null;
    if (!title || !params) return null;
    return { title, color: hex, params, browseId };
  };
  const groups = grids.map((g) => (g?.items || []).map(toTile).filter(Boolean));
  const moods = groups[0] || [];
  const genres = groups.slice(1).flat();
  return { moods, genres };
}

function normalizeMoodPage(json, payload) {
  const sections = [];
  for (const carousel of findAll(json, 'musicCarouselShelfRenderer')) {
    const title = texts(carousel?.header?.musicCarouselShelfBasicHeaderRenderer?.title);
    if (!title) continue;
    const items = [];
    for (const item of carousel?.contents || []) {
      const twoRow = item?.musicTwoRowItemRenderer;
      if (twoRow) {
        const card = normalizeTwoRow(twoRow);
        if (card.id) items.push(card);
      }
    }
    if (items.length) sections.push({ title, items });
  }
  return { kind: 'mood', id: payload.id || 'mood', title: payload.title || 'Mood', color: payload.color || '#8B35FF', sub: `${sections.reduce((n, s) => n + s.items.length, 0)} curated mixes · stitched from the InnerTube graph`, sections };
}

export async function apiBrowse(url) {
  const id = (url.searchParams.get('id') || '').trim();
  const params = (url.searchParams.get('params') || '').trim();
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(id)) return { error: 'Invalid browse id' };
  if (params && !/^[A-Za-z0-9_=-]{4,200}$/.test(params)) return { error: 'Invalid params' };
  const body = params ? { browseId: id, params } : { browseId: id };
  const json = await innertube('browse', body, { ttl: 10 * 60e3 });
  if (id === 'FEmusic_moods_and_genres_category') {
    return normalizeMoodPage(json, { id, title: url.searchParams.get('title') || '', color: url.searchParams.get('color') || '' });
  }
  if (id.startsWith('UC') || id.startsWith('MPT')) return normalizeArtist(id, json);
  return normalizeBrowseDetail(id, json);
}

export async function apiNext(url) {
  const videoId = (url.searchParams.get('videoId') || '').trim();
  const playlistId = (url.searchParams.get('playlistId') || '').trim();
  if (!videoId) return { tracks: [] };
  const body = { videoId };
  if (playlistId) body.playlistId = playlistId;
  const json = await innertube('next', body, { ttl: 10 * 60e3 });
  const queuePanel = findAll(json, 'playlistPanelRenderer')[0];
  const tracks = [];
  for (const item of queuePanel?.contents || []) {
    const r = item?.playlistPanelVideoRenderer;
    if (!r || !r.videoId) continue;
    const artistRuns = (r.longBylineText?.runs || []).filter(
      (run) => run.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('UC')
    );
    tracks.push({
      kind: 'track',
      id: r.videoId,
      title: texts(r.title),
      artist: artistRuns.map((run) => run.text).join(', ') || texts(r.longBylineText).split(' • ')[0] || '',
      artistIds: artistRuns.map((run) => run.navigationEndpoint.browseEndpoint.browseId),
      dur: durationToSec(texts(r.lengthText)),
      durText: texts(r.lengthText),
      plays: null,
      art: pickThumb(r?.thumbnail?.thumbnails),
      mixId: null,
    });
  }
  return { tracks };
}

export async function apiSuggest(url) {
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return { suggestions: [] };
  const json = await innertube('music/get_search_suggestions', { input: q }, { ttl: 10 * 60e3 });
  const suggestions = [];
  for (const section of json?.contents || []) {
    const rows = section?.searchSuggestionsSectionRenderer?.contents || [];
    for (const row of rows) {
      const r = row?.searchSuggestionRenderer;
      if (r) suggestions.push(texts(r.suggestion));
    }
  }
  return { suggestions: [...new Set(suggestions)].slice(0, 10) };
}


/* ══════════════════════════════════════════════════════════════
   A1 SWAARA VISION — general YouTube (WEB client, not WEB_REMIX)
   Same unofficial InnerTube pipeline, zero keys, cached 10 min.
   ══════════════════════════════════════════════════════════════ */
const stripHtml = (s) =>
  String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

function normalizeVisionVideo(v) {
  if (!v || !v.videoId) return null;
  const overlay = (v.thumbnailOverlays || [])
    .map((o) => o?.thumbnailOverlayTimeStatusRenderer)
    .filter(Boolean)[0];
  const overlayText = overlay ? texts(overlay.text) : '';
  const live = /LIVE/i.test(overlayText);
  return {
    videoId: v.videoId,
    title: texts(v.title),
    channel: texts(v.ownerText) || texts(v.shortBylineText) || texts(v.longBylineText),
    views: (v.shortViewCountText?.runs || []).map((r) => r.text).join('') || texts(v.viewCountText),
    published: v?.publishedTimeText?.simpleText || '',
    duration: durationToSec(texts(v.lengthText)),
    durText: live ? 'LIVE' : texts(v.lengthText),
    live,
    thumb: `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`,
    description: v.descriptionSnippet ? stripHtml(texts(v.descriptionSnippet)) : '',
  };
}

function normalizeVisionLockup(l) {
  if (!l || !l.contentId) return null;
  const type = l.contentType || '';
  if (type && !/VIDEO/.test(type)) return null; // videos only — playlists/shorts/channels skipped
  const m = l?.metadata?.lockupMetadataViewModel || {};
  const rows = m?.metadata?.contentMetadataViewModel?.metadataRows || [];
  const rowText = (i) => (rows[i]?.metadataParts || []).map((p) => p?.text?.content || '').filter(Boolean);
  const badge =
    l?.contentImage?.thumbnailViewModel?.overlays?.[0]?.thumbnailBottomOverlayViewModel?.badges?.[0]
      ?.thumbnailBadgeViewModel;
  const dur = badge?.text || '';
  const live = /LIVE/i.test(dur);
  return {
    videoId: l.contentId,
    title: m?.title?.content || '',
    channel: rowText(0)[0] || '',
    views: rowText(1)[0] || '',
    published: rowText(1)[1] || '',
    duration: durationToSec(dur),
    durText: live ? 'LIVE' : dur,
    live,
    thumb: `https://i.ytimg.com/vi/${l.contentId}/mqdefault.jpg`,
    description: '',
  };
}

const VISION_FEEDS = {
  news:   { title: 'Pulse',       type: 'browse', browseId: 'FEnews_destination' },
  music:  { title: 'Fresh Music', type: 'search', query: 'latest official music video' },
  gaming: { title: 'Gaming',      type: 'search', query: 'gaming highlights live' },
  tech:   { title: 'Tech Radar',  type: 'search', query: 'tech news this week' },
  live:   { title: 'Live Now',    type: 'search', query: 'live broadcast' },
  learn:  { title: 'Learn',       type: 'search', query: 'best science explainer video' },
};

async function fetchVisionFeed(kind) {
  const def = VISION_FEEDS[kind];
  if (!def) return [];
  if (def.type === 'browse') {
    const json = await innertube('browse', { browseId: def.browseId }, { host: 'https://www.youtube.com', client: 'web', ttl: 10 * 60e3 });
    return findAll(json, 'videoRenderer').map(normalizeVisionVideo).filter((x) => x && x.title).slice(0, 48);
  }
  const json = await innertube('search', { query: def.query, params: 'EgIQAQ==' }, { host: 'https://www.youtube.com', client: 'web', ttl: 10 * 60e3 });
  return findAll(json, 'videoRenderer').map(normalizeVisionVideo).filter((x) => x && x.title).slice(0, 40);
}

export async function apiVisionFeed(url) {
  const kind = (url.searchParams.get('kind') || 'all').toLowerCase();
  if (kind === 'all') {
    const [news, music, tech] = await Promise.all([
      fetchVisionFeed('news').catch(() => []),
      fetchVisionFeed('music').catch(() => []),
      fetchVisionFeed('tech').catch(() => []),
    ]);
    const seen = new Set();
    const items = [];
    const push = (it) => { if (it && !seen.has(it.videoId)) { seen.add(it.videoId); items.push(it); } };
    // interleave so the first viewport mixes news, music, tech — never a wall of one
    const ni = news, mi = music, ti = tech;
    let i = 0, m = 0, t = 0;
    while (ni.length > i || mi.length > m || ti.length > t) {
      for (const k of [0, 1]) if (ni[i]) { push(ni[i++]); }
      if (mi[m] && (items.length % 5 < 3)) push(mi[m++]);
      if (ti[t] && items.length % 8 === 5) push(ti[t++]);
      if (items.length >= 60) break;
    }
    for (const it of [...ni.slice(i), ...mi.slice(m)]) push(it);
    return { kind, title: 'Your Daily Signal', items };
  }
  const items = await fetchVisionFeed(kind);
  return { kind, title: VISION_FEEDS[kind]?.title || 'Vision', items };
}

export async function apiVisionSearch(url) {
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return { query: q, items: [] };
  const json = await innertube('search', { query: q, params: 'EgIQAQ==' }, { host: 'https://www.youtube.com', client: 'web', ttl: 5 * 60e3 });
  const items = findAll(json, 'videoRenderer').map(normalizeVisionVideo).filter((x) => x && x.title).slice(0, 60);
  return { query: q, items };
}

export async function apiVisionNext(url) {
  const videoId = (url.searchParams.get('videoId') || '').trim();
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return { videoId: '', items: [] };
  const json = await innertube('next', { videoId }, { host: 'https://www.youtube.com', client: 'web', ttl: 10 * 60e3 });
  const prim = findAll(json, 'videoPrimaryInfoRenderer')[0];
  const sec = findAll(json, 'videoSecondaryInfoRenderer')[0];
  const cc = findAll(json, 'videoViewCountRenderer')[0];
  return {
    videoId,
    title: texts(prim?.title),
    views: cc ? texts(cc?.viewCount) : '',
    published: texts(prim?.dateText),
    channel: texts(sec?.owner?.videoOwnerRenderer?.title),
    avatar: sec?.owner?.videoOwnerRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url || '',
    description: sec?.attributedDescription?.content || texts(sec?.description) || '',
    items: findAll(json, 'lockupViewModel').map(normalizeVisionLockup).filter((x) => x && x.title).slice(0, 24),
  };
}
