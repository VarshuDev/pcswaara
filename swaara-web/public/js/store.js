/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · Store — sovereign localStorage library
   Keys: swaara.liked · swaara.playlists · swaara.history · swaara.settings · swaara.stats
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};
const LS = { liked: 'swaara.liked', playlists: 'swaara.playlists', history: 'swaara.history', settings: 'swaara.settings', stats: 'swaara.stats' };
const load = (k, fb) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch { return fb; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('storage full', e); } };

SWAARA.store = {
  liked: load(LS.liked, {}),
  playlists: load(LS.playlists, []),
  history: load(LS.history, []),
  stats: Object.assign({ plays: 0, minutes: 0, artistCounts: {}, trackCounts: {}, skipCounts: {} }, load(LS.stats, {})),
  settings: Object.assign(
    { accent: 'holo', theme: 'dark', amoled: false, crossfade: 0, volume: 80, muted: false, speed: 1, playbackRate: 1, queueOpen: true, shuffle: false, repeat: 'off', sleepTimerId: null, sleepEndsAt: 0 },
    load(LS.settings, {})
  ),
  _emit(name) { document.dispatchEvent(new CustomEvent('swaara:' + name)); },

  /* ── likes ── */
  isLiked(id) { return Boolean(this.liked[id]); },
  toggleLike(track) {
    if (!track?.id) return false;
    if (this.liked[track.id]) { delete this.liked[track.id]; save(LS.liked, this.liked); this._emit('liked'); return false; }
    this.liked[track.id] = { ...track, likedAt: Date.now() };
    save(LS.liked, this.liked); this._emit('liked'); return true;
  },
  likedList() { return Object.values(this.liked).sort((a, b) => (b.likedAt || 0) - (a.likedAt || 0)); },

  /* ── playlists ── */
  createPlaylist(name, firstTrack = null) {
    const pl = { id: 'pl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: name.trim() || 'My Playlist', createdAt: Date.now(), trackIds: [], tracks: {} };
    if (firstTrack?.id) { pl.trackIds.push(firstTrack.id); pl.tracks[firstTrack.id] = firstTrack; }
    this.playlists.unshift(pl); save(LS.playlists, this.playlists); this._emit('playlists'); return pl;
  },
  renamePlaylist(id, name) {
    const pl = this.playlists.find((p) => p.id === id); if (pl && name.trim()) { pl.name = name.trim(); save(LS.playlists, this.playlists); this._emit('playlists'); }
  },
  deletePlaylist(id) { this.playlists = this.playlists.filter((p) => p.id !== id); save(LS.playlists, this.playlists); this._emit('playlists'); },
  addToPlaylist(id, track) {
    const pl = this.playlists.find((p) => p.id === id); if (!pl || !track?.id) return { ok: false, reason: 'missing' };
    if (pl.trackIds.includes(track.id)) return { ok: false, reason: 'duplicate' };
    pl.trackIds.push(track.id); pl.tracks[track.id] = track;
    save(LS.playlists, this.playlists); this._emit('playlists'); return { ok: true };
  },
  removeFromPlaylist(id, trackId) {
    const pl = this.playlists.find((p) => p.id === id); if (!pl) return;
    pl.trackIds = pl.trackIds.filter((t) => t !== trackId); delete pl.tracks[trackId];
    save(LS.playlists, this.playlists); this._emit('playlists');
  },
  playlistTracks(id) { const pl = this.playlists.find((p) => p.id === id); return pl ? pl.trackIds.map((t) => pl.tracks[t]).filter(Boolean) : []; },

  /* ── history & stats ── */
  logPlay(track, msPlayed) {
    if (!track?.id) return;
    this.history.unshift({ ...track, playedAt: Date.now() });
    if (this.history.length > 300) this.history.length = 300;
    const mins = Math.max(1, Math.round((msPlayed || 0) / 60000));
    this.stats.plays += 1; this.stats.minutes += mins;
    this.stats.trackCounts[track.id] = this.stats.trackCounts[track.id] || { track, count: 0, ms: 0 };
    this.stats.trackCounts[track.id].count += 1; this.stats.trackCounts[track.id].ms += msPlayed || 0; this.stats.trackCounts[track.id].track = track;
    for (const a of (track.artist || '').split(/,\s*/).filter(Boolean)) {
      this.stats.artistCounts[a] = (this.stats.artistCounts[a] || 0) + 1;
    }
    save(LS.history, this.history); save(LS.stats, this.stats); this._emit('stats');
  },
  logSkip(track) {
    if (!track?.artist) return;
    this.stats.skipCounts = this.stats.skipCounts || {};
    for (const a of String(track.artist).split(/,\s*/).map((x) => x.trim()).filter(Boolean)) {
      this.stats.skipCounts[a] = (this.stats.skipCounts[a] || 0) + 1;
    }
    save(LS.stats, this.stats); this._emit('stats');
  },
  clearHistory() { this.history = []; this.stats = { plays: 0, minutes: 0, artistCounts: {}, trackCounts: {}, skipCounts: {} }; save(LS.history, this.history); save(LS.stats, this.stats); this._emit('stats'); },
  topArtists(n = 5) { return Object.entries(this.stats.artistCounts).sort((a, b) => b[1] - a[1]).slice(0, n); },
  topTracks(n = 8) { return Object.values(this.stats.trackCounts).sort((a, b) => b.count - a.count).slice(0, n); },

  /* ── settings ── */
  setSetting(k, v) { this.settings[k] = v; save(LS.settings, this.settings); this._emit('settings'); },
  resetSettings() { this.settings = { accent: 'holo', theme: 'dark', amoled: false, crossfade: 0, volume: 80, muted: false, playbackRate: 1, queueOpen: true, shuffle: false, repeat: 'off' }; save(LS.settings, this.settings); this._emit('settings'); },

  /* ── export / import ── */
  exportAll() {
    return JSON.stringify({ app: 'a1-swaara-web', version: 1, exportedAt: Date.now(), liked: this.liked, playlists: this.playlists, history: this.history, stats: this.stats, settings: this.settings }, null, 2);
  },
  importAll(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    if (data?.liked) { this.liked = { ...data.liked, ...this.liked }; save(LS.liked, this.liked); }
    if (Array.isArray(data?.playlists)) {
      const have = new Set(this.playlists.map((p) => p.id));
      this.playlists = [...data.playlists.filter((p) => !have.has(p.id)), ...this.playlists];
      save(LS.playlists, this.playlists);
    }
    if (Array.isArray(data?.history)) { const seen = new Set(this.history.map((h) => h.playedAt + h.id)); this.history = [...data.history.filter((h) => !seen.has(h.playedAt + h.id)), ...this.history].sort((a, b) => b.playedAt - a.playedAt).slice(0, 300); save(LS.history, this.history); }
    if (data?.stats && (data.stats.plays > this.stats.plays)) { this.stats = data.stats; save(LS.stats, this.stats); }
    this._emit('liked'); this._emit('playlists'); this._emit('stats');
    return true;
  },
};

/* apply settings on boot */
const bootTheme = SWAARA.store.settings.theme === 'dark' ? 'dark' : 'light';
document.body?.setAttribute('data-accent', SWAARA.store.settings.accent);
document.body?.setAttribute('data-theme', bootTheme);
if (SWAARA.store.settings.amoled && bootTheme === 'dark') document.body?.classList.add('amoled');
