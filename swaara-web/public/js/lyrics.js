/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · Lyrics — LRCLIB synced karaoke (keyless, open)
   https://lrclib.net — /api/get (exact) with /api/search fallback
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.lyrics = {
  currentKey: null,
  lines: [],               // [{ t: seconds, text }]
  activeIndex: -1,
  mode: 'idle',            // idle | loading | synced | plain | none
  cache: new Map(),

  init() {
    document.addEventListener('swaara:trackchange', (e) => this.load(e.detail));
    document.addEventListener('swaara:tick', (e) => this.update(e.detail.position));
  },

  parseLRC(lrc) {
    const out = [];
    for (const raw of String(lrc || '').split('\n')) {
      const m = raw.match(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]\s*(.*)/);
      if (!m) continue;
      const min = +m[1], sec = +m[2], frac = m[3] ? +('0.' + m[3].padEnd(3, '0')) : 0;
      const text = m[4].trim();
      if (text) out.push({ t: min * 60 + sec + frac, text });
    }
    return out.sort((a, b) => a.t - b.t);
  },
  parsePlain(plain) {
    return String(plain || '').split('\n').map((l) => l.trim()).filter(Boolean).map((text) => ({ t: null, text }));
  },

  async load(track) {
    const key = `${track.artist}|${track.title}`.toLowerCase();
    this.currentKey = key;
    this.activeIndex = -1;
    this._setLoading(track);
    if (this.cache.has(key)) { this._apply(track, this.cache.get(key)); return; }

    const artist = (track.artist || '').split(',')[0].trim();
    const title = track.title || '';
    const q = encodeURIComponent;
    const tryJson = async (url) => { try { const r = await fetch(url, { headers: { Accept: 'application/json' } }); if (!r.ok) return null; return await r.json(); } catch { return null; } };

    let data = await tryJson(`https://lrclib.net/api/get?artist_name=${q(artist)}&track_name=${q(title)}&duration=${Math.round(track.dur || 0)}`);
    if (!data || (!data.syncedLyrics && !data.plainLyrics)) {
      const search = await tryJson(`https://lrclib.net/api/search?artist_name=${q(artist)}&track_name=${q(title)}`);
      if (Array.isArray(search) && search.length) {
        data = search.find((s) => s.syncedLyrics) || search[0];
      }
    }
    if (this.currentKey !== key) return; // user skipped meanwhile
    const payload = data ? { synced: !!data.syncedLyrics, lrc: data.syncedLyrics || null, plain: data.plainLyrics || null, source: data.source || 'lrclib.net' } : null;
    this.cache.set(key, payload);
    this._apply(track, payload);
  },

  _setLoading(track) {
    const host = document.getElementById('lyricsScroll');
    this.mode = 'loading';
    host.innerHTML = `<div class="lyrics-empty"><div class="lyrics-empty-glyph spin">${SWAARA.icon('music')}</div><p>Fetching lyrics for<br><strong style="color:var(--text)">${SWAARA.escapeHtml(track.title)}</strong>…</p></div>`;
  },

  _apply(track, payload) {
    const host = document.getElementById('lyricsScroll');
    if (!payload) {
      this.mode = 'none'; this.lines = [];
      host.innerHTML = `<div class="lyrics-empty"><div class="lyrics-empty-glyph">${SWAARA.icon('music')}</div><h3 style="color:var(--muted);font-size:15px">No lyrics found</h3><p>LRCLIB doesn't know this one yet — instrumental, live cut, or brand new single?</p></div><div class="lyrics-source">Source: <a href="https://lrclib.net" target="_blank" rel="noopener">lrclib.net</a></div>`;
      return;
    }
    if (payload.synced) {
      this.mode = 'synced';
      this.lines = this.parseLRC(payload.lrc);
      host.innerHTML = this.lines.map((l, i) => `<div class="lyric-line" data-i="${i}" data-t="${l.t}" role="button" tabindex="0">${SWAARA.escapeHtml(l.text)}</div>`).join('')
        + `<div class="lyrics-source">Synced via <a href="https://lrclib.net" target="_blank" rel="noopener">lrclib.net</a> · tap any line to seek</div>`;
      host.querySelectorAll('.lyric-line').forEach((el) => {
        const seek = () => SWAARA.player.seekSeconds(Number(el.dataset.t));
        el.addEventListener('click', seek);
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') seek(); });
      });
      this.update(SWAARA.player.position || 0);
    } else {
      this.mode = 'plain'; this.lines = this.parsePlain(payload.plain);
      host.innerHTML = `<div class="lyrics-plain">${SWAARA.escapeHtml(payload.plain || '')}</div><div class="lyrics-source">Plain text via <a href="https://lrclib.net" target="_blank" rel="noopener">lrclib.net</a> · no timestamps for this one</div>`;
    }
  },

  update(position) {
    if (this.mode !== 'synced' || !this.lines.length) return;
    let idx = -1;
    // binary search: last line with t <= position
    let lo = 0, hi = this.lines.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (this.lines[mid].t <= position + 0.15) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
    if (idx === this.activeIndex) return;
    const host = document.getElementById('lyricsScroll');
    const prev = host.querySelector('.lyric-line.is-active'); if (prev) prev.classList.remove('is-active');
    host.querySelectorAll('.lyric-line').forEach((el, i) => el.classList.toggle('is-done', i < idx));
    if (idx >= 0) {
      const el = host.querySelector(`.lyric-line[data-i="${idx}"]`);
      if (el) {
        el.classList.add('is-active');
        // keep active line vertically centered, without jerk when user scrolled manually
        const target = el.offsetTop - host.clientHeight / 2 + el.clientHeight / 2;
        try { host.scrollTo({ top: target, behavior: 'smooth' }); } catch { host.scrollTop = target; }
      }
    }
    this.activeIndex = idx;
  },
};
