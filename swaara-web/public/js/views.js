/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · Views & Router — SPA screens over InnerTube data
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.router = {
  current: 'home',
  stack: [],
  forwardStack: [],
  _currentPayload: null,

  updateNavButtons() {
    const backBtn = document.getElementById('navBackBtn');
    const fwdBtn = document.getElementById('navForwardBtn');
    if (backBtn) backBtn.disabled = this.stack.length === 0;
    if (fwdBtn) fwdBtn.disabled = this.forwardStack.length === 0;
  },

  back() {
    if (!this.stack.length) return;
    const prev = this.stack.pop();
    this.forwardStack.push({ name: this.current, payload: this._currentPayload });
    this.go(prev.name, prev.payload, { push: false });
  },

  forward() {
    if (!this.forwardStack.length) return;
    const next = this.forwardStack.pop();
    this.stack.push({ name: this.current, payload: this._currentPayload });
    this.go(next.name, next.payload, { push: false });
  },

  go(name, payload = null, { push = true } = {}) {
    const views = document.querySelectorAll('.view');
    views.forEach((v) => v.classList.toggle('is-active', v.dataset.view === name));
    document.querySelectorAll('.side-item[data-route]').forEach((b) => {
      const on = b.dataset.route === name;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const crumb = document.getElementById('crumbLabel');
    if (crumb) crumb.innerHTML = `<span class="crumb-dot"></span>${name.charAt(0).toUpperCase() + name.slice(1)}`;
    if (push && this.current && this.current !== name) {
      this.stack.push({ name: this.current, payload: this._currentPayload });
      this.forwardStack = [];
    }
    this._currentPayload = payload;
    this.current = name;
    this.updateNavButtons();
    const top = document.querySelector(`.view.is-active`);
    if (top) top.scrollTop = 0;
    if (name === 'home') SWAARA.views.renderHome();
    if (name === 'library') SWAARA.views.renderLibrary();
    if (name === 'stats') SWAARA.views.renderStats();
    if (name === 'moods') {
      if (typeof SWAARA.views.renderMoods === 'function') { SWAARA.views.renderMoods(); }
      else { const h = document.getElementById('moodGrid'); if (h) h.innerHTML = '<div class="mood-fail"><div class="mood-fail-title">BROWSE NEEDS A REFRESH</div><div class="mood-fail-sub">Cached assets are stale — hard reload the page (Ctrl+Shift+R).</div></div>'; if (SWAARA.toast) SWAARA.toast('Browse assets were cached — hard reload', 'error'); }
    }
    if (name === 'detail' && payload) SWAARA.views.renderDetail(payload);
    if (name === 'search' && payload?.query) { document.getElementById('globalSearch').value = payload.query; SWAARA.views.runSearch(payload.query, payload.tab || 'songs'); }
  },
};

SWAARA.views = {
  homeLoaded: false,
  searchQuery: '',
  searchTab: 'songs',
  libraryTab: 'liked',

  /* ── HOME ────────────────────────────────────────────── */
  async renderHome() {
    if (this.homeLoaded) return;
    this.homeLoaded = true;
    this._seen = new Set(); // cross-row dedupe — no song repeats across Home shelves
    const loadRow = async (id, fetcher, emptyMsg) => {
      const host = document.getElementById(id);
      host.innerHTML = Array.from({ length: 8 }, () => '<div class="skel-card" aria-hidden="true"></div>').join('');
      try {
        const items = await fetcher();
        host.innerHTML = '';
        if (!items.length) { host.innerHTML = `<div class="skeleton-row">${emptyMsg}</div>`; return items; }
        for (let i = 0; i < items.length; i++) host.appendChild(this.cardFor(items[i], items, i));
        return items;
      } catch (err) {
        console.warn('row failed', id, err);
        host.innerHTML = `<div class="skeleton-row">Unreachable — check backend (${SWAARA.escapeHtml(err.message || String(err))})</div>`;
        return [];
      }
    };

    // Billboard = first track mix from search
    const billboard = document.getElementById('billboardPlay');
    let billboardTracks = [];
    const plays = SWAARA.store.stats.plays || 0;
    const topArtist = SWAARA.reco?.topArtists(1)?.[0];
    SWAARA.api.search('latest hindi bollywood songs 2026', 'songs').then((d) => {
      billboardTracks = (d.items || []).filter((t) => t.kind === 'track').slice(0, 20);
      billboardTracks.forEach((t) => this._noteSeen(t));
      const bb = billboardTracks[0];
      if (bb) {
        document.getElementById('billboardTitle').innerHTML = plays > 0 ? 'YOUR<br><span class="text-outline">SOUND.</span>' : 'SOUND<br><span class="text-outline">SO LOUD.</span>';
        document.getElementById('billboardSub').textContent = plays > 0
          ? `${SWAARA.reco.greeting()} — ${SWAARA.store.stats.minutes} minutes deep${topArtist ? ` · ${topArtist[0]} running the show` : ''}. This mix is tuned to your taste graph.`
          : `Now boarding: “${bb.title}” and 19 more sovereign picks — straight from the InnerTube graph.`;
        document.getElementById('billboardPlayLabel').textContent = plays > 0 ? 'Resume my mix' : 'Play my mix';
      }
    }).catch(() => {});
    billboard.addEventListener('click', () => {
      if (billboardTracks.length) SWAARA.player.playContext(billboardTracks, 0, 'billboard');
      else SWAARA.toast('Mix still warming up — try again in a second', 'cyan');
    });
    document.getElementById('billboardExplore').addEventListener('click', () => {
      document.getElementById('rowTrending')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    // Swaara Graph — personal shelves (progressive enhancement on local history)
    if (!this._personalRendered) {
      this._personalRendered = true;
      this.renderRepeatRow();
      this.renderBecauseRow();
      this.renderForYouRow();
    }

    // Rows — all through the proxy (same-origin, CORS-safe)
    loadRow('rowTrending', async () => {
      const d = await SWAARA.api.search('trending hindi bollywood songs 2026', 'songs');
      return this._take((d.items || []).filter((t) => t.kind === 'track'), 12);
    }, 'Charts are quiet — try search');
    loadRow('rowLofi', async () => {
      const d = await SWAARA.api.search('lofi chill study beats', 'songs');
      return this._take((d.items || []).filter((t) => t.kind === 'track'), 12);
    }, 'Tape still warming…');
    loadRow('rowFresh', async () => {
      const d = await SWAARA.api.search('latest hindi songs 2026', 'songs');
      return this._take((d.items || []).filter((t) => t.kind === 'track'), 12);
    }, 'Fresh ink still drying…');
    loadRow('rowPunjabi', async () => {
      const d = await SWAARA.api.search('trending punjabi songs 2026', 'songs');
      return this._take((d.items || []).filter((t) => t.kind === 'track'), 12);
    }, 'Punjab stream is quiet…');
    loadRow('rowIndie', async () => {
      const d = await SWAARA.api.search('indie hindi alternative songs', 'songs');
      return this._take((d.items || []).filter((t) => t.kind === 'track'), 12);
    }, 'Tape still warming…');

    // Backend home shelves → mixes + community rows
    SWAARA.api.home().then((d) => {
      const mixesRow = document.getElementById('rowMixes');
      const commRow = document.getElementById('rowCommunity');
      const all = (d.sections || []);
      const mixes = all.find((s) => /mix|quick pick|for you|throwback/i.test(s.title)) || all[0];
      const comm = all.find((s) => /playlist|trending|community|chart/i.test(s.title)) || all[1] || all[0];
      if (mixes?.items?.length) {
        mixesRow.innerHTML = '';
        this._take(mixes.items, 12).forEach((t) => mixesRow.appendChild(this.cardFor(t)));
      } else {
        // fallback: albums of trending artists
        SWAARA.api.search('arrahman', 'albums').then((r) => {
          mixesRow.innerHTML = '';
          (r.items || []).slice(0, 12).forEach((t) => mixesRow.appendChild(this.cardFor(t)));
        }).catch(() => (mixesRow.innerHTML = '<div class="skeleton-row">Mixes unavailable offline</div>'));
      }
      if (comm?.items?.length) {
        commRow.innerHTML = '';
        comm.items.slice(0, 12).forEach((t) => commRow.appendChild(this.cardFor(t)));
      } else {
        SWAARA.api.search('bollywood hits playlist', 'playlists').then((r) => {
          commRow.innerHTML = '';
          (r.items || []).slice(0, 12).forEach((t) => commRow.appendChild(this.cardFor(t)));
        }).catch(() => (commRow.innerHTML = '<div class="skeleton-row">Community offline</div>'));
      }
    }).catch(() => {
      document.getElementById('rowMixes').innerHTML = '<div class="skeleton-row">Backend unreachable — start the backend</div>';
      document.getElementById('rowCommunity').innerHTML = '<div class="skeleton-row">Backend unreachable — start the backend</div>';
    });

    this._bindSeeAll();
  },

  _bindSeeAll() {
    document.querySelectorAll('[data-goto-search]').forEach((b) => {
      b.addEventListener('click', () => SWAARA.router.go('search', { query: b.dataset.gotoSearch, tab: 'songs' }));
    });
  },

  /* ── personal shelves (Swaara Graph) ── */
  renderRepeatRow() {
    const entries = Object.values(SWAARA.store.stats.trackCounts || {}).sort((a, b) => b.count - a.count).slice(0, 12);
    if (!entries.length) return;
    const tracks = this._take(entries.map((e) => e.track).filter(Boolean), 12);
    if (!tracks.length) return;
    const row = document.getElementById('rowOnRepeat');
    row.innerHTML = '';
    tracks.forEach((t, i) => row.appendChild(this.cardFor(t, tracks, i)));
    document.getElementById('shelfRepeat').hidden = false;
  },
  async renderBecauseRow() {
    try {
      const res = await SWAARA.reco?.becauseYouPlayed();
      if (!res) return;
      document.getElementById('becauseKicker').textContent = `BECAUSE YOU PLAYED “${String(res.seed.title || '').slice(0, 46).toUpperCase()}”`;
      const tracks = this._take(res.tracks || [], 12);
      if (!tracks.length) return;
      const row = document.getElementById('rowBecauseYouPlayed');
      row.innerHTML = '';
      tracks.forEach((t, i) => row.appendChild(this.cardFor(t, tracks, i)));
      document.getElementById('shelfBecause').hidden = false;
    } catch (e) { console.warn('[swaara] because-row failed', e); }
  },
  async renderForYouRow() {
    try {
      const raw = await SWAARA.reco?.forYou();
      const ranked = this._take(raw || [], 12);
      if (!ranked?.length) return;
      const row = document.getElementById('rowForYou');
      row.innerHTML = '';
      ranked.forEach((t, i) => row.appendChild(this.cardFor(t, ranked, i)));
      document.getElementById('shelfForYou').hidden = false;
    } catch (e) { console.warn('[swaara] foryou-row failed', e); }
  },

  /* ── Home dedupe helpers ───────────────────────────── */
  _noteSeen(t) {
    if (!t) return;
    const id = t.videoId || t.id;
    if (id) this._seen.add('id:' + id);
    const title = String(t.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const artist = String(t.artist || t.sub || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (title) { this._seen.add('k:' + title + '|' + artist); this._seen.add('t:' + title); }
  },
  _take(items, n = 12) {
    if (!this._seen) this._seen = new Set();
    const out = [];
    for (const t of items || []) {
      if (out.length >= n) break;
      const id = t.videoId || t.id;
      const title = String(t.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const artist = String(t.artist || t.sub || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const idk = id ? 'id:' + id : null;
      const key = title ? 'k:' + title + '|' + artist : null;
      const titleOnly = title ? 't:' + title : null;
      if ((idk && this._seen.has(idk)) || (key && this._seen.has(key)) || (titleOnly && this._seen.has(titleOnly))) continue;
      if (idk) this._seen.add(idk);
      if (key) this._seen.add(key);
      if (titleOnly) this._seen.add(titleOnly);
      out.push(t);
    }
    return out;
  },

  cardFor(item, ctxItems = null, ctxIndex = 0) {
    if (item.kind === 'track') {
      const card = SWAARA.el(`<button class="track-card" style="--i:${ctxIndex}" aria-label="Play ${SWAARA.escapeHtml(item.title)} by ${SWAARA.escapeHtml(item.artist)}">
        <span class="track-card-art"><img src="${SWAARA.escapeHtml(item.art)}" alt="" loading="lazy" onerror="this.style.opacity='.15'"/><span class="track-card-play">${SWAARA.icon('play')}</span></span>
        <span class="track-card-title">${SWAARA.escapeHtml(item.title)}</span>
        <span class="track-card-sub">${SWAARA.escapeHtml(item.artist)}</span>
      </button>`);
      card.addEventListener('click', () => {
        if (ctxItems && ctxItems.length) { const trackItems = ctxItems.filter(t => t.kind === 'track'); SWAARA.player.playContext(trackItems, Math.max(0, trackItems.indexOf(item)), 'row'); }
        else SWAARA.player.playContext([item], 0, 'single');
      });
      return card;
    }
    const isRound = item.cardType === 'artist';
    const badge = item.cardType === 'album' ? 'ALBUM' : item.cardType === 'playlist' ? 'Playlist' : item.cardType === 'artist' ? 'Artist' : 'MIX';
    const tile = SWAARA.el(`<button class="card-tile ${isRound ? 'is-round' : ''}" style="--i:0" aria-label="Open ${SWAARA.escapeHtml(item.title)}">
      <span class="card-tile-badge">${badge}</span>
      <img class="card-tile-art" src="${SWAARA.escapeHtml(item.art)}" alt="" loading="lazy" decoding="async" width="172" height="172" onerror="this.style.opacity='.15'"/>
      <span class="card-tile-title">${SWAARA.escapeHtml(item.title)}</span>
      <span class="card-tile-sub">${SWAARA.escapeHtml(item.sub || '')}</span>
    </button>`);
    tile.addEventListener('click', () => {
      if (item.cardType === 'artist') return SWAARA.router.go('detail', { type: 'artist', id: item.id });
      SWAARA.router.go('detail', { type: item.cardType || 'album', id: item.id });
    });
    return tile;
  },


  /* ── SEARCH ──────────────────────────────────────────── */
  bindSearch() {
    document.querySelectorAll('#searchTabs .search-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#searchTabs .search-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
        this.searchTab = btn.dataset.tab;
        if (this.searchQuery) this.runSearch(this.searchQuery, this.searchTab);
      });
    });
    document.getElementById('recentSearchChips').innerHTML = ['arijit singh', 'arrahman', 'apna bana le', 'lofi mix', 'shreya ghoshal', 'trending india']
      .map((q) => `<button class="see-all" style="color:var(--cyan);border:1px solid rgba(32,207,255,.35);padding:8px 14px;border-radius:100px" data-q="${q}">${q}</button>`).join('');
    document.getElementById('recentSearchChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]'); if (!b) return;
      document.getElementById('globalSearch').value = b.dataset.q;
      SWAARA.views.runSearch(b.dataset.q, this.searchTab);
    });
  },

  async runSearch(q, tab = this.searchTab) {
    this.searchQuery = q.trim();
    this.searchTab = tab;
    if (!this.searchQuery) return;
    const host = document.getElementById('searchResults');
    host.innerHTML = `<div class="skeleton-row">Scouring the Swaaragraph for “${SWAARA.escapeHtml(this.searchQuery)}”…</div>`;
    try {
      const data = await SWAARA.api.search(this.searchQuery, tab);
      const items = data.items || [];
      document.getElementById('searchTabs').querySelectorAll('.search-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
      if (!items.length) { host.innerHTML = '<div class="empty-state"><h2>Nothing found</h2><p>YouTube Music has nothing for that. Check spelling or try the other tabs.</p></div>'; return; }
      let html = `<div class="result-count">${items.length} results · “${SWAARA.escapeHtml(this.searchQuery)}” · ${tab.toUpperCase()}</div>`;
      if (tab === 'songs' || tab === 'videos') {
        const list = SWAARA.renderTrackList(items.filter((t) => t.kind === 'track'), {
          onPlay: (t, i, arr) => SWAARA.player.playContext(arr, i, 'search:' + this.searchQuery),
          onLike: (t, row) => { const on = SWAARA.store.toggleLike(t); if (on && row) SWAARA.burst(row.querySelector('[data-act="like"]'), 8); },
          onCtx: (t, x, y) => SWAARA.showCtx(x, y, SWAARA.trackRowContextItems(t)),
        });
        host.innerHTML = html;
        host.appendChild(list);
      } else {
        host.innerHTML = html + `<div class="search-empty-grid">${items.map((it) => this._cardHTML(it)).join('')}</div>`;
        host.querySelectorAll('[data-card-id]').forEach((el) => el.addEventListener('click', () => {
          const id = el.dataset.cardId; const type = el.dataset.cardType || 'album';
          SWAARA.router.go('detail', { type, id });
        }));
      }
    } catch (err) {
      host.innerHTML = `<div class="empty-state"><h2>The graph hiccuped</h2><p>${SWAARA.escapeHtml(err.message || String(err))}. Is the server running and online?</p></div>`;
    }
  },

  _cardHTML(item, i = 0) {
    const isRound = item.cardType === 'artist';
    return `<button class="card-tile ${isRound ? 'is-round' : ''}" style="--i:${i % 10}" data-card-id="${SWAARA.escapeHtml(item.id || '')}" data-card-type="${SWAARA.escapeHtml(item.cardType || 'album')}">
      <img class="card-tile-art" src="${SWAARA.escapeHtml(item.art)}" alt="" loading="lazy" decoding="async" width="172" height="172" onerror="this.style.opacity='.15'"/>
      <span class="card-tile-title">${SWAARA.escapeHtml(item.title)}</span>
      <span class="card-tile-sub">${SWAARA.escapeHtml(item.sub || '')}</span>
    </button>`;
  },

  /* ── BROWSE (moods & genres) ─────────────────────────── */
  moodsLoaded: false,
  async renderMoods() {
    if (this.moodsLoaded) return;
    const moodHost = document.getElementById('moodGrid');
    const genreHost = document.getElementById('genreGrid');
    if (!moodHost) return;
    moodHost.innerHTML = Array.from({ length: 6 }, () => '<div class="skel-tile"></div>').join('');
    genreHost.innerHTML = Array.from({ length: 8 }, () => '<div class="skel-tile"></div>').join('');
    try {
      const d = await SWAARA.api.moods();
      this.moodsLoaded = true;
      moodHost.innerHTML = '';
      genreHost.innerHTML = '';
      const tiles = (list, host) => list.forEach((m, i) => {
        const t = SWAARA.el('<button class="mood-tile" style="--stripe:' + SWAARA.escapeHtml(m.color) + ';--i:' + i + '" aria-label="Open ' + SWAARA.escapeHtml(m.title) + ' playlists"><span class="mood-tile-title">' + SWAARA.escapeHtml(m.title) + '</span><span class="mood-tile-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></button>');
        t.addEventListener('click', () => SWAARA.router.go('detail', { type: 'mood', id: 'FEmusic_moods_and_genres_category', params: m.params, title: m.title, color: m.color }));
        host.appendChild(t);
      });
      tiles(d.moods || [], moodHost);
      tiles(d.genres || [], genreHost);
    } catch (err) {
      this.moodsLoaded = false;
      moodHost.innerHTML = '<div class="mood-fail"><div class="mood-fail-title">THE GRID DIDN’T LOAD</div><div class="mood-fail-sub">' + SWAARA.escapeHtml(err.message || String(err)) + '</div><button class="btn-ghost btn-sm mood-retry" id="moodRetryBtn">Retry the grid</button></div>';
      genreHost.innerHTML = '';
      const btn = moodHost.querySelector('#moodRetryBtn');
      if (btn) btn.addEventListener('click', () => this.renderMoods());
    }
  },

  _renderMood(host, d) {
    const rails = (d.sections || []).map((sec) => {
      const cards = sec.items.map((it, i) => this._cardHTML(it, i)).join('');
      return '<div class="section-head"><div class="section-title"><small>Deep cut</small>' + SWAARA.escapeHtml(sec.title) + '</div></div><div class="hscroll mood-rail">' + cards + '</div>';
    }).join('');
    host.innerHTML = '<div class="mood-hero" style="--stripe:' + SWAARA.escapeHtml(d.color || '#FA243C') + '"><div class="mood-hero-inner"><span class="billboard-tag" style="background:rgba(0,0,0,.35);color:#fff">Curated for you</span><h1 class="mood-hero-title">' + SWAARA.escapeHtml(d.title) + '</h1><p class="mood-hero-sub">' + SWAARA.escapeHtml(d.sub || '') + '</p></div></div>' + rails + '<div class="scroll-pad"></div>';
    host.querySelectorAll('[data-card-id]').forEach((el) => el.addEventListener('click', () => {
      SWAARA.router.go('detail', { type: el.dataset.cardType || 'playlist', id: el.dataset.cardId });
    }));
  },

  /* ── LIBRARY ─────────────────────────────────────────── */
  bindLibrary() {
    document.querySelectorAll('#libraryTabs .library-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#libraryTabs .library-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
        this.libraryTab = btn.dataset.libtab;
        this.renderLibraryPanel();
      });
    });
    document.getElementById('newPlaylistSideBtn').addEventListener('click', () => {
      const name = prompt('Name your playlist:', 'My Vibe');
      if (name) { const pl = SWAARA.store.createPlaylist(name); SWAARA.toast(`“${pl.name}” created`); }
    });
    document.addEventListener('swaara:liked', () => this._syncLibraryCounts());
    document.addEventListener('swaara:playlists', () => { this._syncLibraryCounts(); this._renderSidePlaylists(); if (this.libraryTab === 'playlists') this.renderLibraryPanel(); });
    document.addEventListener('swaara:stats', () => this._syncLibraryCounts());
  },
  _syncLibraryCounts() {
    const set = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = SWAARA.fmtCompact(v); };
    set('libLikedCount', Object.keys(SWAARA.store.liked).length);
    set('libPlaylistCount', SWAARA.store.playlists.length);
    set('libMinutes', SWAARA.store.stats.minutes || 0);
  },
  _renderSidePlaylists() {
    const host = document.getElementById('sidePlaylists');
    host.innerHTML = '';
    const pls = SWAARA.store.playlists.slice(0, 14);
    if (!pls.length) { host.innerHTML = '<div style="padding:10px 12px;font-size:10px;color:var(--faint);letter-spacing:.06em">No playlists yet — hit + to conjure one.</div>'; return; }
    for (const pl of pls) {
      const btn = SWAARA.el(`<button class="side-playlist" aria-label="Open playlist ${SWAARA.escapeHtml(pl.name)}"><span class="side-playlist-art">${SWAARA.icon('music')}</span><span class="side-playlist-name">${SWAARA.escapeHtml(pl.name)}</span></button>`);
      btn.addEventListener('click', () => SWAARA.router.go('detail', { type: 'local-playlist', id: pl.id }));
      host.appendChild(btn);
    }
  },
  renderLibrary() {
    this._syncLibraryCounts();
    this._renderSidePlaylists();
    this.renderLibraryPanel();
  },
  renderLibraryPanel() {
    const host = document.getElementById('libraryPanel');
    const tab = this.libraryTab;
    if (tab === 'liked') {
      const liked = SWAARA.store.likedList();
      if (!liked.length) { host.innerHTML = '<div class="library-empty"><h3>Nothing liked yet</h3><p>Tap the heart on any track — your vault fills itself.</p></div>'; return; }
      host.innerHTML = `<div class="result-count">${liked.length} LIKED SONGS · STORED ON THIS DEVICE</div>`;
      host.appendChild(SWAARA.renderTrackList(liked, {
        onPlay: (t, i, arr) => SWAARA.player.playContext(arr, i, 'liked'),
        onLike: (t) => SWAARA.store.toggleLike(t),
        onCtx: (t, x, y) => SWAARA.showCtx(x, y, SWAARA.trackRowContextItems(t)),
      }));
      return;
    }
    if (tab === 'playlists') {
      host.innerHTML = `<div class="playlist-grid" id="playlistGrid"></div>`;
      const grid = host.querySelector('#playlistGrid');
      const newTile = SWAARA.el(`<button class="new-playlist-tile" aria-label="Create playlist">${SWAARA.icon('plus')}<span style="font-size:9px;letter-spacing:.25em;text-transform:uppercase;font-weight:700">New Playlist</span></button>`);
      newTile.addEventListener('click', () => { const name = prompt('Name your playlist:', 'Late Night Drive'); if (name) SWAARA.store.createPlaylist(name); });
      grid.appendChild(newTile);
      for (const pl of SWAARA.store.playlists) {
        const count = pl.trackIds.length;
        const tile = SWAARA.el(`<button class="card-tile" aria-label="Open playlist ${SWAARA.escapeHtml(pl.name)}">
          <span class="card-tile-badge">Playlist</span>
          <span class="card-tile-art" style="display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 38% 35%,#FF6B81,#D70015 58%,#2A0008);color:#fff">${SWAARA.icon('music')}</span>
          <span class="card-tile-title">${SWAARA.escapeHtml(pl.name)}</span>
          <span class="card-tile-sub">${count} ${count === 1 ? 'track' : 'tracks'}</span>
        </button>`);
        tile.addEventListener('click', () => SWAARA.router.go('detail', { type: 'local-playlist', id: pl.id }));
        grid.appendChild(tile);
      }
      return;
    }
    if (tab === 'history') {
      if (!SWAARA.store.history.length) { host.innerHTML = '<div class="library-empty"><h3>History is clean</h3><p>Play something — your trail will be written here.</p></div>'; return; }
      host.innerHTML = `<div class="result-count">${SWAARA.store.history.length} RECENT PLAYS</div>`;
      host.appendChild(SWAARA.renderTrackList(SWAARA.store.history, {
        onPlay: (t, i, arr) => SWAARA.player.playContext(arr, i, 'history'),
        onLike: (t) => SWAARA.store.toggleLike(t),
        onCtx: (t, x, y) => SWAARA.showCtx(x, y, SWAARA.trackRowContextItems(t)),
      }));
    }
  },

  /* ── STATS ───────────────────────────────────────────── */
  renderStats() {
    const s = SWAARA.store.stats;
    document.getElementById('statMinutes').textContent = SWAARA.fmtCompact(s.minutes || 0);
    document.getElementById('statPlays').textContent = SWAARA.fmtCompact(s.plays || 0);
    document.getElementById('statUnique').textContent = SWAARA.fmtCompact(Object.keys(s.trackCounts || {}).length);
    document.getElementById('statLiked').textContent = SWAARA.fmtCompact(Object.keys(SWAARA.store.liked).length);
    const empty = document.getElementById('statsEmpty');
    empty.hidden = (s.plays || 0) > 0;
    const renderTop = (hostId, entries, max) => {
      const host = document.getElementById(hostId);
      if (!entries.length) { host.innerHTML = '<div class="bar-row"><div class="bar-sub">Not enough plays yet.</div></div>'; return; }
      const top = Math.max(...entries.map(([, v]) => v.count ?? v));
      host.innerHTML = entries.map(([name, v]) => {
        const count = v.count ?? v;
        const sub = v.track ? v.track.artist : '';
        return `<div class="bar-row"><div style="min-width:0"><div class="bar-name">${SWAARA.escapeHtml(name)}</div>${sub ? `<div class="bar-sub">${SWAARA.escapeHtml(sub)}</div>` : ''}</div><div class="bar-track"><div class="bar-fill" style="width:${Math.round((count / top) * 100)}%"></div></div><div class="bar-num">${count}×</div></div>`;
      }).join('');
    };
    renderTop('topTracks', SWAARA.store.topTracks(8).map((e) => [e.track?.title || '—', e]), 8);
    renderTop('topArtists', SWAARA.store.topArtists(8), 8);
  },

  /* ── DETAIL (album / playlist / artist / local) ───────── */
  async renderDetail(payload) {
    const { type, id } = payload || {};
    const host = document.getElementById('detailScroll');
    host.innerHTML = `<div class="skeleton-row" style="padding:60px 0">Materializing…</div>`;

    if (type === 'local-playlist') {
      const pl = SWAARA.store.playlists.find((p) => p.id === id);
      if (!pl) { host.innerHTML = '<div class="empty-state"><h2>Playlist vanished</h2></div>'; return; }
      const tracks = SWAARA.store.playlistTracks(id);
      host.innerHTML = `
        <div class="detail-hero">
          <div class="detail-art" style="display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 38% 35%,#FF6B81,#D70015 58%,#2A0008);color:#fff;width:212px;height:212px">${SWAARA.icon('music')}</div>
          <div style="min-width:0">
            <span class="detail-kind">Playlist · On this device</span>
            <h1 class="detail-title">${SWAARA.escapeHtml(pl.name)}</h1>
            <div class="detail-sub">${tracks.length} tracks · created ${SWAARA.fmtDate(pl.createdAt)}</div>
            <div class="detail-actions">
              <button class="btn-holo" id="detailPlayAll">${SWAARA.icon('play')}Play all</button>
              <button class="btn-ghost" id="detailRenamePl">Rename</button>
              <button class="btn-ghost" id="detailDeletePl">Delete</button>
            </div>
          </div>
        </div>
        <div class="track-list-wrap" style="padding-bottom:30px"></div>`;
      host.querySelector('.track-list-wrap').appendChild(tracks.length
        ? SWAARA.renderTrackList(tracks, {
            onPlay: (t, i, arr) => SWAARA.player.playContext(arr, i, 'playlist:' + pl.id),
            onLike: (t, row) => { const on = SWAARA.store.toggleLike(t); if (on && row) SWAARA.burst(row.querySelector('[data-act="like"]'), 8); },
            onCtx: (t, x, y) => SWAARA.showCtx(x, y, [
              ...SWAARA.trackRowContextItems(t),
              { label: 'Remove from playlist', icon: 'trash', action: () => { SWAARA.store.removeFromPlaylist(pl.id, t.id); this.renderDetail({ type: 'local-playlist', id }); } },
            ]),
          })
        : '<div class="library-empty"><h3>Empty playlist</h3><p>Add tracks with the ＋ button on any row.</p></div>');
      host.querySelector('#detailPlayAll')?.addEventListener('click', () => tracks.length && SWAARA.player.playContext(tracks, 0, 'playlist:' + pl.id));
      host.querySelector('#detailDeletePl')?.addEventListener('click', () => { if (confirm(`Delete “${pl.name}”? This cannot be undone.`)) { SWAARA.store.deletePlaylist(pl.id); SWAARA.toast('Playlist deleted', 'red'); SWAARA.router.go('library'); } });
      host.querySelector('#detailRenamePl')?.addEventListener('click', () => { const name = prompt('New name:', pl.name); if (name && name.trim()) { SWAARA.store.renamePlaylist(pl.id, name); this.renderDetail({ type: 'local-playlist', id }); } });
      return;
    }

    try {
      const d = await SWAARA.api.browse(id, { params: payload?.params, title: payload?.title, color: payload?.color });
      if (d.kind === 'artist') return this._renderArtist(host, d);
      if (d.kind === 'mood') return this._renderMood(host, d);
      const playlistId = d.playlistId || (id.startsWith('VL') ? id.slice(2) : null);
      const tracks = (d.tracks || []).map((t) => ({ ...t, mixId: playlistId ? playlistId : t.mixId }));
      host.innerHTML = `
        <div class="detail-hero">
          <img class="detail-art" src="${SWAARA.escapeHtml(d.art)}" alt="" onerror="this.style.opacity='.2'"/>
          <div style="min-width:0">
            <span class="detail-kind">${d.kind === 'playlist' ? 'Playlist' : 'ALBUM'} · YOUTUBE MUSIC</span>
            <h1 class="detail-title">${SWAARA.escapeHtml(d.title)}</h1>
            <div class="detail-sub">${SWAARA.escapeHtml(d.sub || '')}</div>
            <div class="detail-actions">
              <button class="btn-holo" id="detailPlayAll">${SWAARA.icon('play')}Play all</button>
              <button class="btn-holo" id="detailShuffle" style="background:rgba(255,255,255,.08);color:#fff;box-shadow:none;animation:none;border:1px solid var(--line)">Shuffle</button>
            </div>
          </div>
        </div>
        <div class="track-list-wrap" style="padding-bottom:30px"></div>`;
      host.querySelector('.track-list-wrap').appendChild(SWAARA.renderTrackList(tracks, {
        onPlay: (t, i, arr) => SWAARA.player.playContext(arr, i, (d.kind || 'album') + ':' + id),
        onLike: (t) => SWAARA.store.toggleLike(t),
        onCtx: (t, x, y) => SWAARA.showCtx(x, y, SWAARA.trackRowContextItems(t)),
      }));
      host.querySelector('#detailPlayAll')?.addEventListener('click', () => tracks.length && SWAARA.player.playContext(tracks, 0, (d.kind || 'album') + ':' + id));
      host.querySelector('#detailShuffle')?.addEventListener('click', () => {
        if (!tracks.length) return;
        const shuffled = [...tracks].sort(() => Math.random() - 0.5);
        SWAARA.player.playContext(shuffled, 0, 'shuffle:' + id);
      });
    } catch (err) {
      host.innerHTML = `<div class="empty-state"><h2>Could not open this page</h2><p>${SWAARA.escapeHtml(err.message || String(err))}</p></div>`;
    }
  },

  _renderArtist(host, d) {
    const tracks = d.topSongs || [];
    host.innerHTML = `
      <div class="detail-hero">
        <img class="detail-art is-round" src="${SWAARA.escapeHtml(d.art)}" alt="" onerror="this.style.opacity='.2'"/>
        <div style="min-width:0">
          <span class="detail-kind">Artist · YouTube Music</span>
          <h1 class="detail-title">${SWAARA.escapeHtml(d.name)}</h1>
          <div class="detail-sub">${SWAARA.escapeHtml(d.sub || '')}</div>
          <div class="detail-actions">
            <button class="btn-holo" id="detailPlayAll">${SWAARA.icon('play')}Top songs</button>
          </div>
        </div>
      </div>
      <div class="section-title" style="margin:6px 0 12px"><small>Essentials</small>Top Songs</div>
      <div class="track-list-wrap" style="padding-bottom:6px"></div>
      <div class="section-title" style="margin:22px 0 12px"><small>Catalog</small>Albums &amp; Singles</div>
      <div class="playlist-grid" style="padding-bottom:34px" id="artistCatalog"></div>`;
    host.querySelector('.track-list-wrap').appendChild(SWAARA.renderTrackList(tracks, {
      onPlay: (t, i, arr) => SWAARA.player.playContext(arr, i, 'artist:' + d.id),
      onLike: (t) => SWAARA.store.toggleLike(t),
      onCtx: (t, x, y) => SWAARA.showCtx(x, y, SWAARA.trackRowContextItems(t)),
    }));
    const catalog = host.querySelector('#artistCatalog');
    const albums = [...(d.albums || []), ...(d.singles || [])];
    if (!albums.length) catalog.innerHTML = '<div class="bar-sub" style="padding:10px 0">No albums surfaced for this artist.</div>';
    for (const a of albums) {
      const t = SWAARA.el(`<button class="card-tile"><img class="card-tile-art" src="${SWAARA.escapeHtml(a.art)}" alt="" loading="lazy" onerror="this.style.opacity='.15'"/><span class="card-tile-title">${SWAARA.escapeHtml(a.title)}</span><span class="card-tile-sub">${SWAARA.escapeHtml(a.sub || '')}</span></button>`);
      t.addEventListener('click', () => SWAARA.router.go('detail', { type: 'album', id: a.id }));
      catalog.appendChild(t);
    }
    host.querySelector('#detailPlayAll')?.addEventListener('click', () => tracks.length && SWAARA.player.playContext(tracks, 0, 'artist:' + d.id));
  },
};
