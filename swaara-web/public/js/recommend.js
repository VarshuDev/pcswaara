/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · Swaara Graph — on-device taste engine
   Signals: plays (×2), minutes, likes (+4), skips (−2), novelty boost.
   Candidates from InnerTube (/search, /next radio); ranked locally.
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.reco = {
  /** weighted artist affinity map: name → score */
  _affinity() {
    const s = SWAARA.store.stats || {};
    const aff = {};
    const add = (artist, w) => {
      if (!artist) return;
      for (const a of String(artist).split(/,\s*/).map((x) => x.trim()).filter(Boolean)) {
        aff[a] = (aff[a] || 0) + w;
      }
    };
    for (const [a, c] of Object.entries(s.artistCounts || {})) add(a, c * 2);
    for (const e of Object.values(s.trackCounts || {})) add(e.track?.artist, e.count * 1.5);
    for (const t of Object.values(SWAARA.store.liked || {})) add(t.artist, 4);
    for (const [a, c] of Object.entries(s.skipCounts || {})) add(a, -c * 2);
    return aff;
  },

  topArtists(n = 5) {
    return Object.entries(this._affinity()).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
  },

  /** Rank candidate tracks: affinity + like match + novelty − repeats + jitter */
  async rankTracks(candidates, { limit = 12 } = {}) {
    const aff = this._affinity();
    const played = new Set(Object.keys(SWAARA.store.stats.trackCounts || {}));
    const liked = new Set(Object.keys(SWAARA.store.liked || {}));
    const seen = new Set();
    return (candidates || [])
      .filter((t) => t && t.id && t.kind === 'track' && !seen.has(t.id) && seen.add(t.id))
      .map((t) => {
        const arts = String(t.artist || '').split(/,\s*/).map((a) => a.trim());
        let w = 0;
        for (const a of arts) w += aff[a] || 0;
        if (liked.has(t.id)) w += 8;
        w += played.has(t.id) ? -3 : 2.5;      // novelty boost, repeat penalty
        w += Math.random() * 1.5;               // serendipity jitter
        return { t, w };
      })
      .sort((a, b) => b.w - a.w)
      .slice(0, limit)
      .map((x) => x.t);
  },

  /** "Because you played X" — the actual InnerTube radio mix around the
      most-played track (RDAMVM<videoId>), filtered against repeat-offender. */
  async becauseYouPlayed() {
    const e = Object.values(SWAARA.store.stats.trackCounts || {}).sort((a, b) => b.count - a.count)[0];
    if (!e?.track?.id) return null;
    try {
      const data = await SWAARA.api.next(e.track.id, 'RDAMVM' + e.track.id);
      const tracks = (data.tracks || []).filter((t) => t.id && t.id !== e.track.id).slice(0, 12);
      return tracks.length ? { seed: e.track, tracks } : null;
    } catch { return null; }
  },

  /** "For You" — candidates pulled live for the top-3 affinity artists,
      ranked by affinity + novelty + like overlap. */
  async forYou() {
    const arts = this.topArtists(3);
    if (!arts.length) return null;
    const res = await Promise.all(arts.map(([a]) => SWAARA.api.search(a, 'songs').catch(() => null)));
    const cands = res.flatMap((r) => (r?.items || []).filter((t) => t.kind === 'track'));
    if (cands.length < 4) return null;
    return this.rankTracks(cands, { limit: 12 });
  },

  /** Greeting + identity line for the billboard */
  greeting() {
    const h = new Date().getHours();
    if (h < 5) return 'Late night frequency';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 21) return 'Good evening';
    return 'Late night frequency';
  },
};
