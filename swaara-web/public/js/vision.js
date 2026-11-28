/* ══════════════════════════════════════════════════════════════════
   A1 SWAARA · VISION — the whole of YouTube, inside the app.
   Crimson-nebula theme · fully separate app mode (body.app-vision).
   Data: unofficial InnerTube (WEB client) via /api/vision/* — same
   zero-key pipeline as the music side. Streams stay on YouTube.
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.vision = (function () {
  const $ = (id) => document.getElementById(id);
  const FEED_TTL = 4 * 60 * 1000;
  const CHIPS = [
    { kind: 'all', label: 'All' },
    { kind: 'news', label: 'Pulse' },
    { kind: 'music', label: 'Fresh' },
    { kind: 'gaming', label: 'Gaming' },
    { kind: 'tech', label: 'Tech' },
    { kind: 'live', label: 'Live' },
    { kind: 'learn', label: 'Learn' },
  ];
  const SIDEBAR_KIND = { all: 'all', news: 'news', music: 'music', gaming: 'gaming', tech: 'tech', live: 'live', learn: 'learn' };

  let appMode = 'music';
  let feedKind = 'all';
  let searchQuery = '';
  const cache = new Map();   // key → { at, items }
  let ytPlayer = null;
  let playerBooting = null;
  let currentVideo = null;
  let upNext = [];
  let lastGridItems = [];
  let marqueeTimer = null;

  /* ambient marquee: the feed itself, letterboxed like a 2.39 print */
  function startMarquee(items) {
    const screen = $('visionMarquee');
    if (!screen) return;
    const stills = (items || []).filter((v) => v && v.thumb).slice(0, 8);
    if (!stills.length) return;
    const cap = $('visionMarqueeCap'), no = $('visionMarqueeNo'), rail = $('visionRailTitle'), meta = $('visionHeroMeta');
    if (meta) meta.textContent = stills.length + ' fresh on the wire · screened daily';
    screen.querySelectorAll('.vision-still').forEach((n) => n.remove());
    const anchor = screen.querySelector('.vision-bar-top');
    const imgs = stills.map((v) => {
      const img = document.createElement('img');
      img.className = 'vision-still';
      img.alt = '';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = v.thumb;
      screen.insertBefore(img, anchor);
      return img;
    });
    let idx = 0;
    const show = (i) => {
      imgs.forEach((img, k) => img.classList.toggle('is-active', k === i));
      const v = stills[i];
      if (no) no.textContent = String(i + 1).padStart(2, '0');
      if (cap) cap.textContent = (v.title || '').slice(0, 88);
      if (rail) rail.textContent = v.title || '';
    };
    show(0);
    window.clearInterval(marqueeTimer);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      marqueeTimer = window.setInterval(() => { idx = (idx + 1) % imgs.length; show(idx); }, 4600);
    }
  }
  let failedIds = new Set();
  let embedFails = 0;
  let eqBars = 22;

  const escapeHtml = (s) => (SWAARA.escapeHtml ? SWAARA.escapeHtml(s) : String(s || ''));
  const isVision = () => appMode === 'vision';

  /* ════════════ app mode switching ════════════ */
  function syncToggleUI() {
    document.querySelectorAll('#appModeToggle .app-mode-opt').forEach((btn) => {
      const on = btn.dataset.appmode === appMode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const toggle = $('appModeToggle');
    if (toggle) toggle.dataset.mode = appMode;
  }

  function pauseMusic() {
    try {
      const p = SWAARA.player;
      const eng = p && p._activeEngine && p._activeEngine();
      if (eng && p._stateOf && p._stateOf(eng) === 1) p.togglePlay();
    } catch (e) { /* never let audio housekeeping crash the UI */ }
  }

  function pauseVisionVideo() {
    try { ytPlayer && ytPlayer.pauseVideo && ytPlayer.pauseVideo(); } catch (e) {}
    syncPbPauseUI(0);
  }

  function setAppMode(next, opts) {
    const silent = opts && opts.silent;
    next = next === 'vision' ? 'vision' : 'music';
    const changed = next !== appMode;
    if (!changed && !silent) return;
    appMode = next;
    document.body.classList.toggle('app-vision', isVision());
    document.body.dataset.appMode = appMode;
    try { SWAARA.store.setSetting('appMode', appMode); } catch (e) {}
    const sub = $('logoSub');
    if (sub) sub.textContent = isVision() ? 'THE YOUTUBE ENGINE' : 'SOVEREIGN SOUND ENGINE';
    const searchInput = $('globalSearch');
    if (searchInput) searchInput.placeholder = isVision() ? 'Search YouTube — anything, everywhere…' : 'Search songs, artists, albums…';
    syncToggleUI();

    if (isVision()) {
      pauseMusic();
      if (SWAARA.router && SWAARA.router.current !== 'vision') SWAARA.router.go('vision');
      if (!cache.has('all')) loadFeed('all');
    } else {
      pauseVisionVideo();
      if (SWAARA.router) SWAARA.router.go('home');
    }
    if (!silent && changed) {
      if (SWAARA.modeSwitch && SWAARA.modeSwitch.burst) SWAARA.modeSwitch.burst(isVision() ? 'vision' : 'music');
      if (SWAARA.toast) SWAARA.toast(isVision() ? 'Vision mode — the whole of YouTube' : 'Music mode — sovereign sound', 'cyan');
    }
  }

  /* ════════════ data layer ════════════ */
  async function fetchFeed(kind) {
    const key = kind.startsWith('search:') ? kind : 'feed:' + kind;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < FEED_TTL) return hit.items;
    let items = [];
    if (kind.startsWith('search:')) {
      const q = kind.slice(7);
      const r = await fetch('/api/vision/search?q=' + encodeURIComponent(q));
      if (!r.ok) throw new Error('Search failed (' + r.status + ')');
      items = (await r.json()).items || [];
    } else {
      const r = await fetch('/api/vision/feed?kind=' + encodeURIComponent(kind));
      if (!r.ok) throw new Error('Feed failed (' + r.status + ')');
      items = (await r.json()).items || [];
    }
    cache.set(key, { at: Date.now(), items });
    return items;
  }

  /* ════════════ grid rendering ════════════ */
  const grid = () => $('visionGrid');

  function paintSkeleton(n = 12) {
    $('visionError').hidden = true;
    $('visionSearchNote').hidden = true;
    grid().innerHTML = Array.from({ length: n }, () =>
      '<div class="vision-card vision-skel" aria-hidden="true"><div class="vision-thumb-skel"></div><div class="vision-line w-75"></div><div class="vision-line w-45"></div></div>'
    ).join('');
  }

  function paintError(msg) {
    grid().innerHTML = '';
    const el = $('visionError');
    el.hidden = false;
    el.innerHTML = `<div class="vision-error-title">SIGNAL LOST</div><div class="vision-error-sub">${escapeHtml(msg)}</div><button class="vision-retry" id="visionRetryBtn">Retry the feed</button>`;
    const btn = $('visionRetryBtn');
    if (btn) btn.addEventListener('click', () => { cache.delete('feed:' + feedKind); loadFeed(feedKind); });
  }

  function cardNode(v, i) {
    const card = document.createElement('article');
    card.className = 'vision-card';
    card.style.setProperty('--i', (i % 12));
    const dur = v.durText || '';
    card.innerHTML = `
      <button class="vision-thumb-btn" aria-label="Play: ${escapeHtml(v.title)}">
        <img class="vision-thumb" loading="lazy" alt="" src="${escapeHtml(v.thumb)}" />
        ${v.live ? '<span class="vision-live-badge">LIVE</span>' : dur ? `<span class="vision-dur">${escapeHtml(dur)}</span>` : ''}
        <span class="vision-play-sigil"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.2 6.6v10.8c0 1.2 1.3 1.95 2.3 1.3l8.4-5.4a1.55 1.55 0 0 0 0-2.6l-8.4-5.4a1.55 1.55 0 0 0-2.3 1.3Z"/></svg></span>
      </button>
      <div class="vision-card-meta">
        <div class="vision-card-avatar" aria-hidden="true">${escapeHtml(((v.channel || 'S').trim().charAt(0) || 'S').toUpperCase())}</div>
        <div class="vision-card-text">
          <div class="vision-card-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
          <div class="vision-card-sub">${escapeHtml(v.channel || 'Unknown channel')}</div>
          <div class="vision-card-sub vision-card-stats">${escapeHtml([v.views, v.published].filter(Boolean).join(' · '))}</div>
        </div>
      </div>`;
    card.querySelector('.vision-thumb-btn').addEventListener('click', () => openWatch(v));
    return card;
  }

  function renderGrid(items) {
    lastGridItems = items.slice();
    if (!String(feedKind || '').startsWith('search:')) startMarquee(items);
    const host = grid();
    host.innerHTML = '';
    if (!items.length) {
      const el = $('visionError');
      el.hidden = false;
      el.innerHTML = '<div class="vision-error-title">DEAD AIR</div><div class="vision-error-sub">Nothing on this channel right now. Try another signal.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    items.forEach((v, i) => frag.appendChild(cardNode(v, i)));
    host.appendChild(frag);
  }

  async function loadFeed(kind) {
    feedKind = kind;
    // sync chips + sidebar
    document.querySelectorAll('#visionChips .vision-chip').forEach((c) => {
      const on = c.dataset.kind === kind;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.vision-side-item').forEach((b) => b.classList.toggle('is-active', b.dataset.vfeed === kind));
    if (kind.startsWith('search:')) {
      $('visionSearchNote').hidden = false;
      $('visionSearchNote').innerHTML = `Results for “${escapeHtml(kind.slice(7))}”<button class="vision-searchclear" id="visionSearchClear">Clear ×</button>`;
      const clearBtn = $('visionSearchClear');
      if (clearBtn) clearBtn.addEventListener('click', () => setFeed('all'));
    } else {
      $('visionSearchNote').hidden = true;
    }
    paintSkeleton(12);
    try {
      const items = await fetchFeed(kind);
      // a newer request may have superseded us
      const current = feedKind === kind;
      if (current) renderGrid(items);
    } catch (err) {
      if (feedKind === kind) paintError(err.message || String(err));
    }
  }

  function setFeed(kind) { loadFeed(kind); }

  /* ════════════ watch view ════════════ */
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const withVT = (fn) => {
    if (document.startViewTransition && !reduceMotion()) {
      try {
        const t = document.startViewTransition(fn);
        // starting a second transition skips the first — swallow the rejection
        if (t.ready) t.ready.catch(() => {});
        if (t.finished) t.finished.catch(() => {});
        if (t.updateCallbackDone) t.updateCallbackDone.catch(() => {});
        return;
      } catch (e) { /* fall through to direct call */ }
    }
    fn();
  };
  function showWatch() { withVT(() => { $('visionHome').hidden = true; const w = $('visionWatch'); w.hidden = false; $('visionScroll').scrollTop = 0; }); }
  function showHome() { withVT(() => { const w = $('visionWatch'); w.hidden = true; $('visionHome').hidden = false; $('visionScroll').scrollTop = 0; }); }

  /* silent-refusal watchdog — YouTube sometimes shows its own
     "This video is unavailable" screen WITHOUT firing onError. If the
     video never leaves the unstarted state, treat it as refused and skip. */
  let embedWatchdog = null;
  function armWatchdog() {
    window.clearTimeout(embedWatchdog);
    embedWatchdog = window.setTimeout(() => {
      if (!ytPlayer || !ytPlayer.getPlayerState) return;
      let s = -1;
      try { s = ytPlayer.getPlayerState(); } catch (e) { s = -1; }
      if (s === -1) handlePlayerError({ data: 150 }); // never started → treat as embed-refused
    }, 7000);
  }

  function ensurePlayer() {
    if (ytPlayer) return Promise.resolve(ytPlayer);
    if (playerBooting) return playerBooting;
    playerBooting = new Promise((resolve, reject) => {
      let tries = 0;
      const boot = () => {
        if (window.YT && window.YT.Player) {
          try {
            ytPlayer = new YT.Player('yt-vision', {
              videoId: currentVideo ? currentVideo.videoId : undefined,
              playerVars: { autoplay: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, playsinline: 1, origin: window.location.origin },
              events: {
                onReady: () => resolve(ytPlayer),
                onStateChange: (e) => {
                  if (e.data === 1) { embedFails = 0; window.clearTimeout(embedWatchdog); } // actually playing → reset
                  syncPbPauseUI(e.data);
                },
                onError: (e) => handlePlayerError(e),
              },
            });
          } catch (err) { reject(err); }
          return;
        }
        if (++tries < 48) { setTimeout(boot, 250); return; }
        reject(new Error('YouTube API never woke up — network?'));
      };
      boot();
    });
    return playerBooting;
  }

  function handlePlayerError(e) {
    const code = e && e.data;
    const embeddable = code === 2 || code === 5 || code === 100 || code === 101 || code === 150 || code === 152;
    if (currentVideo) failedIds.add(currentVideo.videoId);
    window.clearTimeout(embedWatchdog);
    if (embeddable && embedFails < 4) {
      const rail = upNext.length ? upNext : lastGridItems;
      const next = rail.find((n) => n && n.videoId && !failedIds.has(n.videoId));
      if (next) {
        embedFails++;
        if (SWAARA.toast) SWAARA.toast('This one refuses embeds — skipping', 'red');
        window.setTimeout(() => openWatch(next), 1300);
        return;
      }
    }
    paintWatchError('YouTube blocked the last few embeds in a row. “Open on YouTube” always works.');
  }

  function paintWatchError(msg) {
    const stage = $('visionStage');
    stage.innerHTML = `<div class="vision-stage-error"><div class="vision-error-title">EMBED REFUSED</div><div class="vision-error-sub">${escapeHtml(msg)}</div></div>`;
  }

  function syncPbPauseUI(state) {
    const btn = $('visionPbPause');
    const playing = state === 1;
    if (btn) {
      btn.setAttribute('aria-pressed', String(playing));
      const p = btn.querySelector('.ic-play'), pa = btn.querySelector('.ic-pause');
      if (p && pa) { p.style.display = playing ? 'none' : ''; pa.style.display = playing ? '' : 'none'; }
    }
    const eq = $('visionEqBars');
    if (eq) eq.classList.toggle('is-live', playing);
  }

  function openWatch(v) {
    currentVideo = v;
    upNext = [];
    pauseMusic();
    showWatch();
    // instant meta so the page never flashes empty
    $('visionTitle').textContent = v.title || '';
    $('visionChannel').textContent = v.channel || '';
    $('visionAvatar').textContent = ((v.channel || 'S').trim().charAt(0) || 'S').toUpperCase();
    $('visionViews').textContent = [v.views, v.published].filter(Boolean).join(' · ');
    $('visionOpenYt').href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.videoId);
    $('visionDesc').textContent = v.description || '';
    $('visionDesc').hidden = !v.description;
    $('visionPbTitle').textContent = v.title || '';
    $('visionPbChannel').textContent = v.channel || '';
    $('visionPbArt').src = v.thumb || '';
    // ambient backdrop — the video's own artwork blurred behind the stage
    const ambient = $('visionAmbient');
    if (ambient) ambient.style.backgroundImage = v.thumb ? `url('${v.thumb.replace(/'/g, '')}')` : '';
    // channel avatar — real logo when the API hands us one, letter otherwise
    const avImg = $('visionAvatarImg');
    if (avImg) { avImg.hidden = true; avImg.onerror = () => { avImg.hidden = true; $('visionAvatar').hidden = false; }; }
    $('visionAvatar').hidden = false;
    // restore #yt-vision if it was replaced by an error pane
    const stage = $('visionStage');
    if (!stage.querySelector('#yt-vision')) stage.innerHTML = '<div id="yt-vision"></div>';
    // up next rail
    const nextHost = $('visionNextGrid');
    nextHost.innerHTML = Array.from({ length: 8 }, () => '<div class="vision-card vision-skel vision-next-skel"><div class="vision-thumb-skel"></div><div class="vision-line w-75"></div></div>').join('');
    fetch('/api/vision/next?videoId=' + encodeURIComponent(v.videoId))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('next(' + r.status + ')'))))
      .then((d) => {
        upNext = d.items || [];
        if (d.description) { $('visionDesc').textContent = d.description; $('visionDesc').hidden = false; }
        if (d.views) $('visionViews').textContent = [d.views, d.published || v.published].filter(Boolean).join(' · ');
        if (d.avatar && avImg) {
          avImg.src = d.avatar;
          avImg.onload = () => { avImg.hidden = false; $('visionAvatar').hidden = true; };
        }
        nextHost.innerHTML = '';
        (d.items || []).slice(0, 12).forEach((it, i) => nextHost.appendChild(cardNode(it, i)));
        if (!(d.items || []).length) nextHost.innerHTML = '<div class="vision-empty">Up next went quiet — rare, but it happens.</div>';
      })
      .catch(() => { nextHost.innerHTML = '<div class="vision-empty">Up next is unavailable for this one.</div>'; });
    // player
    ensurePlayer()
      .then((player) => {
        if (player && player.loadVideoById) {
          player.loadVideoById(v.videoId);
          armWatchdog();
        }
      })
      .catch((err) => paintWatchError(err.message || String(err)));
  }

  function closeWatch() { pauseVisionVideo(); showHome(); }

  /* ════════════ chips & sidebar ════════════ */
  function paintChips() {
    $('visionChips').innerHTML = CHIPS.map((c) =>
      `<button class="vision-chip" role="tab" data-kind="${c.kind}" aria-selected="${c.kind === feedKind}">${escapeHtml(c.label)}</button>`
    ).join('');
    $('visionChips').querySelectorAll('.vision-chip').forEach((chip) => {
      chip.addEventListener('click', () => setFeed(chip.dataset.kind));
    });
  }

  function paintEqBars() {
    const eq = $('visionEqBars');
    if (!eq) return;
    let html = '<b class="vision-eq-label">SWAARA<br/>VISION</b><span class="vision-eq-wave">';
    for (let i = 0; i < eqBars; i++) {
      const h = 22 + Math.round(14 * Math.abs(Math.sin(i * 1.7)) + 6 * Math.abs(Math.sin(i * 0.6 + 1)));
      html += `<span class="eq-bar" style="--h:${h}px;--d:${(i * 73) % 420}ms;--t:${900 + (i * 137) % 700}ms"></span>`;
    }
    eq.innerHTML = html + '</span>';
  }

  /* ════════════ init ════════════ */
  function init() {
    paintChips();
    paintEqBars();

    // master toggle in the topbar
    document.querySelectorAll('#appModeToggle .app-mode-opt').forEach((btn) => {
      btn.addEventListener('click', () => setAppMode(btn.dataset.appmode));
    });

    // vision sidebar sections
    document.querySelectorAll('.vision-side-item').forEach((b) => {
      b.addEventListener('click', () => setFeed(b.dataset.vfeed));
    });

    // watch chrome
    $('visionBackBtn').addEventListener('click', closeWatch);
    $('visionPbPause').addEventListener('click', () => {
      if (!ytPlayer || !ytPlayer.getPlayerState) return;
      const s = ytPlayer.getPlayerState();
      if (s === 1) ytPlayer.pauseVideo(); else ytPlayer.playVideo();
    });
    $('visionExitBtn').addEventListener('click', () => setAppMode('music'));

    // fork the global search into vision search while in vision mode
    const input = $('globalSearch');
    if (input) {
      const handler = (e) => {
        if (!isVision()) return;
        if (e.key === 'Enter') {
          const q = input.value.trim(); if (!q) return;
          e.preventDefault(); e.stopImmediatePropagation();
          $('suggestPop')?.classList.remove('open');
          $('visionSearchNote') && (searchQuery = q);
          showHome();
          setFeed('search:' + q);
          input.blur();
        } else if (e.key === 'Escape') { input.blur(); $('suggestPop')?.classList.remove('open'); }
      };
      input.addEventListener('keydown', handler, true); // capture — beats the music router
    }

    // Esc leaves the watch view (capture, before the app-wide handler)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isVision() && !$('visionWatch').hidden) {
        e.stopImmediatePropagation();
        closeWatch();
      }
    }, true);

    // restore persisted app mode silently (default: music)
    let saved = 'music';
    try { saved = SWAARA.store.settings.appMode || 'music'; } catch (e) {}
    if (saved === 'vision') setAppMode('vision', { silent: true });
    syncToggleUI();
  }

  return {
    init,
    setAppMode,
    toggle() { setAppMode(isVision() ? 'music' : 'vision'); },
    togglePlay() {
      if (!ytPlayer || !ytPlayer.getPlayerState) return;
      try { const s = ytPlayer.getPlayerState(); if (s === 1) ytPlayer.pauseVideo(); else ytPlayer.playVideo(); } catch (e) {}
    },
    isVision,
    setFeed,
    openWatch,
    closeWatch,
    pauseVisionVideo,
  };
})();

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => SWAARA.vision.init());
else SWAARA.vision.init();
