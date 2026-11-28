/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · App — boot, chrome, keyboard, ambient engine
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.ui = {
  activePopover: null,

  toggleRightPanel(which) {
    const shell = document.querySelector('.app-shell');
    const panel = document.getElementById('rightPanel');
    const isClosed = shell.classList.toggle('rp-closed');
    document.getElementById('queueToggleBtn').classList.toggle('is-on', !isClosed && which !== 'lyrics');
    document.getElementById('lyricsToggleBtn').classList.toggle('is-on', !isClosed && which === 'lyrics');
    if (!isClosed && which) this.setRightPanelTab(which);
    SWAARA.store.setSetting('queueOpen', !isClosed);
  },
  setRightPanelTab(which) {
    document.querySelectorAll('.rp-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.rptab === which));
    document.querySelectorAll('.rp-pane').forEach((p) => p.classList.toggle('is-active', p.id === 'rp-' + which));
  },
  openNowPlaying() {
    document.getElementById('npOverlay').classList.add('open');
    document.getElementById('npOverlay').setAttribute('aria-hidden', 'false');
    document.body.classList.add('np-open');
  },
  closeNowPlaying() {
    document.getElementById('npOverlay').classList.remove('open');
    document.getElementById('npOverlay').setAttribute('aria-hidden', 'true');
    document.body.classList.remove('np-open');
  },

  /* ── popovers ── */
  togglePopover(id, anchor, html) {
    const pop = document.getElementById(id);
    if (this.activePopover === id && pop.classList.contains('open')) { this.closePopovers(); return; }
    this.closePopovers();
    pop.innerHTML = html;
    const rect = anchor.getBoundingClientRect();
    pop.style.left = 'auto'; pop.style.right = Math.max(12, window.innerWidth - rect.right - 8) + 'px';
    pop.style.top = (rect.top - 12 - pop.offsetHeight - 8) + 'px';
    // measure after render
    requestAnimationFrame(() => { pop.style.top = (rect.top - pop.offsetHeight - 10) + 'px'; });
    pop.classList.add('open');
    this.activePopover = id;
    // wire actions
    if (id === 'speedPop') {
      pop.querySelectorAll('.speed-option').forEach((b) => b.addEventListener('click', () => { SWAARA.player.setRate(Number(b.dataset.rate)); this.closePopovers(); }));
    } else if (id === 'sleepPop') {
      pop.querySelectorAll('.sleep-option').forEach((b) => b.addEventListener('click', () => this.setSleepTimer(Number(b.dataset.min))));
    }
  },
  closePopovers() { document.querySelectorAll('.atpl-pop.open,.sleep-pop.open,.speed-pop.open').forEach((p) => p.classList.remove('open')); this.activePopover = null; },

  setSleepTimer(min) {
    const prev = SWAARA.store.settings.sleepTimerId;
    if (prev) clearTimeout(prev);
    if (!min) { SWAARA.store.setSetting('sleepTimerId', null); SWAARA.store.setSetting('sleepEndsAt', 0); this.closePopovers(); SWAARA.toast('Sleep timer cancelled', 'cyan'); return; }
    const endsAt = Date.now() + min * 60000;
    const id = setTimeout(() => { SWAARA.player.togglePlay && SWAARA._activeEngine()?.pauseVideo?.(); SWAARA.player.engines[SWAARA.player.active]?.pauseVideo?.(); SWAARA.toast('Goodnight. Timer fade-out complete ☾'); SWAARA.store.setSetting('sleepTimerId', null); SWAARA.store.setSetting('sleepEndsAt', 0); }, min * 60000);
    SWAARA.store.setSetting('sleepTimerId', id);
    SWAARA.store.setSetting('sleepEndsAt', endsAt);
    this.closePopovers();
    SWAARA.toast(`Sleeping in ${min} minutes ☾`, 'cyan');
  },

  /* ── add to playlist popover ── */
  openAddToPlaylist(track) {
    const pop = document.getElementById('atplPop');
    const render = () => {
      const pls = SWAARA.store.playlists;
      pop.innerHTML = `<div class="atpl-title">Add “${SWAARA.escapeHtml((track.title || '').slice(0, 26))}” to…</div>`
        + (pls.length ? pls.map((pl) => `<button class="atpl-item" data-id="${SWAARA.escapeHtml(pl.id)}">${SWAARA.icon('music')}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${SWAARA.escapeHtml(pl.name)}</span></button>`).join('') : '<div class="bar-sub" style="padding:6px 4px">No playlists yet.</div>')
        + `<div class="atpl-new"><input id="atplNewName" type="text" placeholder="New playlist name…" maxlength="60" /><button id="atplCreateBtn">Create</button></div>`;
      pop.querySelectorAll('.atpl-item').forEach((b) => b.addEventListener('click', () => {
        const res = SWAARA.store.addToPlaylist(b.dataset.id, track);
        SWAARA.toast(res.ok ? 'Added to playlist' : res.reason === 'duplicate' ? 'Already in that playlist' : 'Could not add', res.ok ? 'green' : 'red');
        this.closePopovers();
      }));
      pop.querySelector('#atplCreateBtn').addEventListener('click', () => {
        const input = pop.querySelector('#atplNewName');
        const pl = SWAARA.store.createPlaylist(input.value || 'My Playlist', track);
        SWAARA.toast(`“${pl.name}” created with this track`);
        this.closePopovers();
      });
      pop.querySelector('#atplNewName').addEventListener('keydown', (e) => { if (e.key === 'Enter') pop.querySelector('#atplCreateBtn').click(); });
    };
    this.closePopovers();
    render();
    const r = document.getElementById('pbLike').getBoundingClientRect();
    pop.style.right = Math.max(12, window.innerWidth - 420) + 'px'; pop.style.left = 'auto';
    pop.style.bottom = (window.innerHeight - r.top + 74) + 'px'; pop.style.top = 'auto';
    pop.classList.add('open');
    this.activePopover = 'atplPop';
    setTimeout(() => pop.querySelector('#atplNewName')?.focus(), 30);
  },
};

SWAARA.boot = function () {
  const $ = (id) => document.getElementById(id);

  /* small screens: panel stays closed until explicitly toggled */
  if (document.documentElement.classList.contains('rp-boot-closed')) {
    const shell = document.querySelector('.app-shell');
    if (shell) shell.classList.add('rp-closed');
    document.documentElement.classList.remove('rp-boot-closed');
    const qb = $('queueToggleBtn'); if (qb) { qb.classList.remove('is-on'); qb.setAttribute('aria-pressed', 'false'); }
  }

  /* ── views wiring ── */
  const navBack = $('navBackBtn');
  if (navBack) navBack.addEventListener('click', () => SWAARA.router.back());
  const navFwd = $('navForwardBtn');
  if (navFwd) navFwd.addEventListener('click', () => SWAARA.router.forward());

  document.querySelectorAll('.side-item[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => SWAARA.router.go(btn.dataset.route));
  });
  $('logoHome').addEventListener('click', () => SWAARA.router.go('home'));
  $('logoHome').addEventListener('keydown', (e) => e.key === 'Enter' && SWAARA.router.go('home'));

  /* ── right panel tabs & close ── */
  document.querySelectorAll('.rp-tab').forEach((b) => b.addEventListener('click', () => SWAARA.ui.setRightPanelTab(b.dataset.rptab)));
  $('closeRightPanel').addEventListener('click', () => { document.querySelector('.app-shell').classList.add('rp-closed'); $('queueToggleBtn').classList.remove('is-on'); $('lyricsToggleBtn').classList.remove('is-on'); });

  /* ── popovers close on outside click / Escape ── */
  document.addEventListener('click', (e) => { if (!e.target.closest('.atpl-pop,.sleep-pop,.speed-pop,#speedBtn,#sleepBtn')) SWAARA.ui.closePopovers(); });

  /* ── global search ── */
  const input = $('globalSearch');
  const clearBtn = $('globalSearchClear');
  const suggest = $('suggestPop');
  const doSuggest = SWAARA.debounce(async () => {
    const q = input.value.trim();
    // never re-open over the results page after the user committed a search (Enter blurs the input)
    if (document.activeElement !== input) { suggest.classList.remove('open'); return; }
    suggest.classList.toggle('open', q.length > 1);
    if (q.length < 2) { suggest.innerHTML = ''; return; }
    try {
      const data = await SWAARA.api.suggest(q);
      const items = (data.suggestions || []).slice(0, 8);
      suggest.innerHTML = items.map((s) => `<button class="suggest-item" data-q="${SWAARA.escapeHtml(s)}">${SWAARA.icon('search')}${SWAARA.escapeHtml(s)}</button>`).join('');
      suggest.classList.toggle('open', items.length > 0);
    } catch { suggest.classList.remove('open'); }
  }, 220);
  input.addEventListener('input', () => {
    $('searchWrap').classList.toggle('has-text', input.value.length > 0);
    doSuggest();
  });
  input.addEventListener('blur', () => suggest.classList.remove('open'));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const q = input.value.trim(); if (!q) return;
      suggest.classList.remove('open');
      SWAARA.router.go('search', { query: q, tab: SWAARA.views.searchTab });
      input.blur();
    } else if (e.key === 'Escape') { input.blur(); suggest.classList.remove('open'); }
  });
  input.addEventListener('focus', () => { if (input.value.trim().length > 1) doSuggest(); });
  clearBtn.addEventListener('click', () => { input.value = ''; $('searchWrap').classList.remove('has-text'); suggest.classList.remove('open'); input.focus(); });
  suggest.addEventListener('click', (e) => {
    const b = e.target.closest('.suggest-item'); if (!b) return;
    input.value = b.dataset.q; $('searchWrap').classList.add('has-text'); suggest.classList.remove('open');
    SWAARA.router.go('search', { query: b.dataset.q, tab: 'songs' });
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search-wrap')) suggest.classList.remove('open'); });

  /* ── settings wiring ── */
  /* dark-only build — migrate any stored light preference exactly once */
  if (SWAARA.store.settings.theme !== 'dark') { SWAARA.store.setSetting('theme', 'dark'); }
  const applyTheme = () => {
    document.body.setAttribute('data-theme', 'dark');
    document.body.classList.toggle('amoled', SWAARA.store.settings.amoled);
  };
  applyTheme();
  const amoled = $('amoledToggle');
  amoled.classList.toggle('is-on', SWAARA.store.settings.amoled);
  amoled.setAttribute('aria-checked', String(SWAARA.store.settings.amoled));
  amoled.addEventListener('click', () => {
    const on = !SWAARA.store.settings.amoled;
    SWAARA.store.setSetting('amoled', on);
    document.body.classList.toggle('amoled', on);
    amoled.classList.toggle('is-on', on);
    amoled.setAttribute('aria-checked', String(on));
  });
  document.querySelectorAll('#accentRow .accent-dot').forEach((btn) => {
    btn.classList.toggle('is-on', btn.dataset.accent === SWAARA.store.settings.accent);
    btn.addEventListener('click', () => {
      SWAARA.store.setSetting('accent', btn.dataset.accent);
      document.body.setAttribute('data-accent', btn.dataset.accent);
      document.querySelectorAll('#accentRow .accent-dot').forEach((b) => b.classList.toggle('is-on', b === btn));
      SWAARA.toast('Accent updated');
    });
  });
  document.querySelectorAll('#crossfadeSeg .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-on', Number(btn.dataset.fade) === Number(SWAARA.store.settings.crossfade));
    btn.addEventListener('click', () => {
      SWAARA.player.setCrossfade(Number(btn.dataset.fade));
      document.querySelectorAll('#crossfadeSeg .seg-btn').forEach((b) => b.classList.toggle('is-on', b === btn));
    });
  });
  $('exportLibraryBtn').addEventListener('click', () => {
    const blob = new Blob([SWAARA.store.exportAll()], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'swaara-library-export.json' });
    a.click(); URL.revokeObjectURL(a.href);
    SWAARA.toast('Library exported');
  });
  $('importLibraryBtn').addEventListener('click', () => $('importLibraryInput').click());
  $('importLibraryInput').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { SWAARA.store.importAll(await file.text()); SWAARA.toast('Library merged'); SWAARA.views.renderLibrary(); }
    catch { SWAARA.toast('That file is not a Swaara export', 'red'); }
    e.target.value = '';
  });
  $('clearHistoryBtn').addEventListener('click', () => {
    if (confirm('Wipe local history & stats? Likes and playlists stay untouched.')) { SWAARA.store.clearHistory(); SWAARA.toast('History wiped', 'red'); }
  });

  /* ── now playing overlay interactions ── */
  $('npOverlay').addEventListener('click', (e) => { if (e.target === $('npOverlay')) SWAARA.ui.closeNowPlaying(); });

  /* ── global keyboard ── */
  document.addEventListener('keydown', (e) => {
    const inField = /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '');
    if (e.key === 'Escape') { SWAARA.ui.closePopovers(); SWAARA.ui.closeNowPlaying(); SWAARA.hideCtx?.(); return; }
    if (inField) return;
    const tag = e.key.toLowerCase();
    if ((e.altKey && e.key === 'ArrowLeft') || (e.ctrlKey && e.key === '[')) { e.preventDefault(); SWAARA.router.back(); return; }
    if ((e.altKey && e.key === 'ArrowRight') || (e.ctrlKey && e.key === ']')) { e.preventDefault(); SWAARA.router.forward(); return; }
    if ((e.ctrlKey || e.metaKey) && tag === 'f') { e.preventDefault(); $('globalSearch')?.focus(); $('globalSearch')?.select(); return; }
    if (e.key === '/' || (e.metaKey && tag === 'k')) { e.preventDefault(); $('globalSearch').focus(); $('globalSearch').select(); return; }
    if (tag === 'v') { e.preventDefault(); SWAARA.vision?.toggle(); return; }
    if (tag === ' ') { e.preventDefault(); if (SWAARA.vision && SWAARA.vision.isVision()) SWAARA.vision.togglePlay(); else SWAARA.player.togglePlay(); return; }
    if (tag === 'n') { SWAARA.player.next(true); return; }
    if (tag === 'p') { SWAARA.player.prev(); return; }
    if (tag === 'l') { SWAARA.player.current && SWAARA.store.toggleLike(SWAARA.player.current); return; }
    if (e.shiftKey && tag === 's') { SWAARA.player.toggleShuffle(); return; }
    if (tag === 'r') { SWAARA.player.cycleRepeat(); return; }
    if (tag === 'q') { SWAARA.ui.toggleRightPanel('queue'); return; }
    if (e.shiftKey && tag === 'l') { SWAARA.ui.toggleRightPanel('lyrics'); return; }
    if (tag === 'f') { SWAARA.ui.openNowPlaying(); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); SWAARA.player.setVolume(SWAARA.player.volume + 5); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); SWAARA.player.setVolume(SWAARA.player.volume - 5); return; }
  });

  /* ── 3D tilt on fullscreen artwork ── */
  const artWrap = document.querySelector('.np-overlay-art-wrap');
  const art = $('npOverlayArtwork');
  if (artWrap && art) {
    artWrap.addEventListener('pointermove', (e) => {
      const r = artWrap.getBoundingClientRect();
      const rx = ((e.clientY - r.top) / r.height - 0.5) * -16;
      const ry = ((e.clientX - r.left) / r.width - 0.5) * 18;
      art.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) scale(1.02)`;
    });
    artWrap.addEventListener('pointerleave', () => { art.style.transform = ''; });
  }

  /* ── holo scroll-progress hairline ── */
  const progressBar = document.getElementById('scrollProgressBar');
  const scrollContainerFor = (name) => document.querySelector(`.view[data-view="${name}"] .home-scroll, .view[data-view="${name}"] .search-scroll, .view[data-view="${name}"] .library-scroll, .view[data-view="${name}"] .stats-scroll, .view[data-view="${name}"] .settings-scroll, .view[data-view="${name}"] .detail-scroll, .view[data-view="${name}"] .moods-scroll, .view[data-view="${name}"] .colophon-scroll`);
  let boundScroller = null;
  const bindProgress = (name) => {
    const sc = scrollContainerFor(name);
    if (boundScroller === sc) { sc._progressHandler && sc._progressHandler(); return; }
    if (boundScroller) boundScroller.removeEventListener('scroll', boundScroller._progressHandler);
    if (!sc) return;
    const handler = () => {
      let top = sc.scrollTop, max = sc.scrollHeight - sc.clientHeight;
      if (max <= 0) { /* ≤900px: the document scrolls, not the container */
        top = window.scrollY || document.documentElement.scrollTop;
        max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      }
      if (progressBar) progressBar.style.width = (top / Math.max(1, max) * 100).toFixed(2) + '%';
    };
    sc._progressHandler = handler;
    sc.addEventListener('scroll', handler, { passive: true });
    window.addEventListener('scroll', handler, { passive: true });
    boundScroller = sc;
    handler();
  };
  bindProgress('home');
  const _go = SWAARA.router.go.bind(SWAARA.router);
  SWAARA.router.go = (name, payload, opts) => { _go(name, payload, opts); bindProgress(name); };

  /* ── hypertouch: cursor glow, magnetic buttons, hero parallax ── */
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (fine && !reduced) {
    const glow = document.getElementById('cursorGlow');
    let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy;
    window.addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    const drift = () => { gx += (tx - gx) * 0.12; gy += (ty - gy) * 0.12; if (glow) { glow.style.left = gx + 'px'; glow.style.top = gy + 'px'; } requestAnimationFrame(drift); };
    drift();

    // magnetic pull on the hero CTAs
    document.querySelectorAll('.btn-holo,.pb-play,.billboard-vinyl').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
        const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        el.style.transform = `translate(${dx * 14}px, ${dy * 12}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });

    // hero parallax — art and copy drift at different rates
    const bb = document.getElementById('billboard');
    const art = document.getElementById('billboardArt');
    const body = bb ? bb.querySelector('.billboard-body') : null;
    if (bb && art && body) {
      bb.addEventListener('pointermove', (e) => {
        const r = bb.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        art.style.transform = `scale(1.09) translate(${px * -16}px, ${py * -12}px)`;
        body.style.transform = `translate(${px * 14}px, ${py * 10}px)`;
      });
      bb.addEventListener('pointerleave', () => { art.style.transform = ''; body.style.transform = ''; });
    }
  }

  /* ── restore settings & initial render ── */
  const p = SWAARA.player;
  p.setVolume(SWAARA.store.settings.volume ?? 80);
  p.setCrossfade(SWAARA.store.settings.crossfade ?? 0);
  document.querySelectorAll('#speedLabel').forEach((n) => (n.textContent = `${SWAARA.store.settings.playbackRate || 1}×`));

  SWAARA.views.bindSearch();
  SWAARA.views.bindLibrary();
  SWAARA.lyrics.init();
  p.init();
  SWAARA.router.go('home', null, { push: false });

  /* ambient equalizer canvas (reactive rings + spectrum) */
  startAmbient();
};

/* ── ambient canvas: slow-rotating spectral halo ─────────────────── */
function startAmbient() {
  const canvas = document.getElementById('ambientCanvas');
  if (!canvas || getComputedStyle(canvas).display === 'none') return;
  if (!canvas || !canvas.getContext) return;
  let ctx = null;
  try { ctx = canvas.getContext('2d'); } catch { return; }
  if (!ctx) return;
  let w = 0, h = 0, raf = null;
  const resize = () => { w = canvas.width = innerWidth; h = canvas.height = innerHeight; };
  resize();
  window.addEventListener('resize', resize);

  const DPR = Math.min(2, window.devicePixelRatio || 1);
  const bars = 90;
  let t = 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const frame = () => {
    t += reduced ? 0.002 : 0.011;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5, cy = h * 0.42;
    const playing = SWAARA.player?.playing;
    const energy = playing ? 1 : 0.45;

    // faint constellation dots
    ctx.save();
    for (let i = 0; i < 46; i++) {
      const px = ((Math.sin(i * 127.1 + t * 0.18) * 0.5 + 0.5) * w + i * 137) % w;
      const py = (Math.cos(i * 311.7 + t * 0.14) * 0.5 + 0.5) * h * 0.8;
      const a = 0.05 + 0.08 * (0.5 + 0.5 * Math.sin(t * 1.7 + i));
      ctx.fillStyle = `rgba(233,206,147,${a})`;
      ctx.beginPath(); ctx.arc(px, py, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // radial spectrum ring behind hero
    ctx.save();
    ctx.translate(cx, cy);
    const baseR = Math.min(w, h) * 0.34;
    for (let i = 0; i < bars; i++) {
      const ang = (i / bars) * Math.PI * 2 + t * 0.12;
      const wave = Math.sin(i * 0.32 + t * 1.9) * 0.5 + Math.sin(i * 0.11 - t * 1.3) * 0.5;
      const len = (10 + (wave * 0.5 + 0.5) * 78) * energy;
      const hueShift = (i / bars) * 44;
      ctx.strokeStyle = `hsla(${34 + hueShift}, ${42 + wave * 14}%, ${56 + wave * 13}%, ${0.16 * energy + 0.045})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * baseR, Math.sin(ang) * baseR);
      ctx.lineTo(Math.cos(ang) * (baseR + len), Math.sin(ang) * (baseR + len));
      ctx.stroke();
    }
    ctx.restore();
    raf = requestAnimationFrame(frame);
  };
  frame();
  window.addEventListener('beforeunload', () => cancelAnimationFrame(raf));
}

// offline shell — only over real http(s), never inside the Capacitor shell
if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {}); });
  // When a fresh shell takes control, reload once so the page matches the SW that serves it.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    try { if (sessionStorage.getItem('swaara.swReloaded') === '1') return; sessionStorage.setItem('swaara.swReloaded', '1'); } catch (e) {}
    window.location.reload();
  });
}

document.addEventListener('DOMContentLoaded', () => SWAARA.boot());

/* ══ iOS PWA · standalone detection + "Add to Home Screen" hint ════════ */
(function iosPwa() {
  try {
    var standalone = (window.navigator.standalone === true) ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches);
    document.documentElement.classList.toggle('is-standalone', !!standalone);
    var ua = navigator.userAgent || '';
    var isiOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!isiOS || standalone) return;
    try { if (localStorage.getItem('swaara.iosInstall') === 'off') return; } catch (e) {}
    var share = '<svg class="ios-install-share" width="13" height="15" viewBox="0 0 13 15" fill="none" aria-hidden="true"><path d="M6.5 1v8.5M3.75 3.4L6.5 1l2.75 2.4" stroke="#FF8FA0" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.3 5.8v6.4A1.8 1.8 0 0 0 4.1 14h4.8a1.8 1.8 0 0 0 1.8-1.8V5.8" stroke="#FF8FA0" stroke-width="1.5" stroke-linecap="round"/></svg>';
    var banner = document.createElement('div');
    banner.className = 'ios-install';
    banner.setAttribute('role', 'status');
    banner.innerHTML =
      '<img class="ios-install-icon" src="/icons/icon-192.png" alt="" width="52" height="52" decoding="async" />' +
      '<span><span class="ios-install-title">A1 Swaara on your Home Screen</span>' +
      '<span class="ios-install-sub">Tap ' + share + ' <b>Share</b> then <b>Add to Home Screen</b> — full-screen, offline-ready, no browser chrome.</span></span>' +
      '<button class="ios-install-close" aria-label="Dismiss"><svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true"><path d="M3.5 3.5l8 8M11.5 3.5l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>';
    document.body.appendChild(banner);
    var t = setTimeout(function () { banner.classList.add('is-on'); }, 1800);
    banner.querySelector('.ios-install-close').addEventListener('click', function () {
      clearTimeout(t);
      banner.classList.remove('is-on');
      try { localStorage.setItem('swaara.iosInstall', 'off'); } catch (e) {}
      setTimeout(function () { if (banner.parentNode) banner.parentNode.removeChild(banner); }, 320);
    });
  } catch (e) { /* never break boot */ }
})();

/* ══ v14 · HYPERTOUCH 3D ═══════════════════════════════════════════════
   Spring-loaded press physics on every control, cursor-driven 3D tilt on
   cards & tiles, shock-ring halos on likes/plays, parallax on the hero
   billboard and the now-playing artwork. Transform/opacity only.        */
(function hyperTouch3D() {
  'use strict';
  try {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    var finePointer = window.matchMedia && window.matchMedia('(hover:hover) and (pointer:fine)').matches;
    var springSel = '.pb-btn,.icon-btn,.like-btn,.side-item,.seg-btn,.search-tab,.btn-ghost,.see-all';

    /* 1 — spring-loaded press pop, delegated so dynamic rows get it free */
    document.addEventListener('pointerdown', function (e) {
      var b = e.target && e.target.closest ? e.target.closest(springSel) : null;
      if (!b) return;
      b.classList.remove('press-pop'); void b.offsetWidth; b.classList.add('press-pop');
    }, true);
    document.addEventListener('animationend', function (e) {
      if (e.animationName === 'popPress' && e.target.classList) e.target.classList.remove('press-pop');
    });

    /* 2 — transport toggles flip in 3D when flipped on/off */
    ['shuffleBtn', 'repeatBtn', 'lyricsToggleBtn', 'queueToggleBtn', 'muteBtn'].forEach(function (id) {
      var n = document.getElementById(id); if (!n) return;
      var last = n.className;
      // normalize away the classes we add ourselves so our own flip churn
      // can never re-trigger the observer (infinite mutation loop = tab crash)
      var norm = function (c) { return String(c || '').replace(/\b(flip-in|press-pop|shocking|beat)\b/g, '').replace(/\s+/g, ' ').trim(); };
      new MutationObserver(function () {
        var cur = n.className;
        if (norm(cur) === norm(last)) { last = cur; return; }
        last = cur;
        n.classList.remove('flip-in'); void n.offsetWidth; n.classList.add('flip-in');
      }).observe(n, { attributes: true, attributeFilter: ['class'] });
    });

    /* shock ring helper — expanding halo emitted from a button */
    function shock(el) {
      try {
        var s = document.createElement('span');
        s.className = 'shock-ring'; s.setAttribute('aria-hidden', 'true');
        el.appendChild(s);
        setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 720);
      } catch (e) {}
    }

    /* 3 — likes: heartbeat + halo, however the like was triggered */
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.like-btn,[data-act="like"]') : null;
      if (!b) return;
      setTimeout(function () {
        var on = b.classList.contains('is-liked') || b.getAttribute('aria-pressed') === 'true';
        if (!on) return;
        b.classList.remove('beat'); void b.offsetWidth; b.classList.add('beat');
        shock(b);
      }, 0);
    }, true);

    /* play/pause: shockwave every toggle */
    var pp = document.getElementById('playPauseBtn');
    if (pp) pp.addEventListener('click', function () {
      pp.classList.remove('shocking'); void pp.offsetWidth; pp.classList.add('shocking');
    });

    if (finePointer) {
      /* 4 — cursor-tracked 3D tilt on cards & mood tiles */
      var tiltSel = '.track-card,.mood-tile';
      var current = null;
      var clearTilt = function (el) { if (el) { el.style.transform = ''; el.classList.remove('is-tilting'); } };
      document.addEventListener('pointermove', function (e) {
        var t = e.target && e.target.closest ? e.target.closest(tiltSel) : null;
        if (t !== current) { clearTilt(current); current = t; }
        if (current) {
          var r = current.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width - 0.5;
          var py = (e.clientY - r.top) / r.height - 0.5;
          current.style.transform = 'perspective(900px) rotateX(' + (-py * 13).toFixed(2) + 'deg) rotateY(' + (px * 15).toFixed(2) + 'deg) translateZ(16px)';
          current.classList.add('is-tilting');
        }
      }, { passive: true });
      document.addEventListener('pointerout', function (e) {
        if (current && (!e.relatedTarget || !current.contains(e.relatedTarget))) { clearTilt(current); current = null; }
      });
      document.addEventListener('pointercancel', function () { clearTilt(current); current = null; });

      /* 5 — hero billboard parallax */
      var stage = document.getElementById('stage');
      var bb = document.querySelector('.billboard');
      if (stage && bb) {
        stage.addEventListener('pointermove', function (e) {
          var r = stage.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width - 0.5;
          var py = (e.clientY - r.top) / r.height - 0.5;
          bb.style.transform = 'perspective(1500px) rotateY(' + (px * 4.2).toFixed(2) + 'deg) rotateX(' + (-py * 3.1).toFixed(2) + 'deg)';
        }, { passive: true });
        stage.addEventListener('pointerleave', function () { bb.style.transform = ''; });
      }

      /* 6 — now-playing artwork pushes toward the cursor in 3D */
      var overlay = document.getElementById('npOverlay');
      var art = document.getElementById('npOverlayArtwork');
      if (overlay && art) {
        overlay.addEventListener('pointermove', function (e) {
          var r = overlay.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width - 0.5;
          var py = (e.clientY - r.top) / r.height - 0.5;
          art.style.transform = 'perspective(1100px) translateZ(38px) rotateY(' + (px * 10).toFixed(2) + 'deg) rotateX(' + (-py * 8).toFixed(2) + 'deg)';
        }, { passive: true });
        overlay.addEventListener('pointerleave', function () { art.style.transform = ''; });
      }
    }
  } catch (e) { /* never break boot for motion */ }
})();

/* ══ v17 · WELCOME SPLASH — game-intro boot sequence ══════════════════ */
(function swaaraSplash() {
  try {
    var el = document.getElementById('splashScreen'); if (!el) return;
    var reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    var seen = false;
    try { seen = sessionStorage.getItem('swaara.splashSeen') === '1'; } catch (e) {}
    var done = false;
    var finish = function () {
      if (done) return; done = true;
      try { sessionStorage.setItem('swaara.splashSeen', '1'); } catch (e) {}
      el.classList.add('is-done');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 780);
    };
    if (reduce || seen) { finish(); return; }
    var statusEl = document.getElementById('splashStatus');
    var lines = ['TUNING THE INNERTUBE ENGINE…', 'LOADING YOUR TASTE GRAPH…', 'WARMING THE LYRICS ENGINE…', 'FINALIZING SOUNDSTAGE…'];
    var li = 0;
    var iv = setInterval(function () { li = (li + 1) % lines.length; if (statusEl) statusEl.textContent = lines[li]; }, 600);
    var stop = function () { clearInterval(iv); finish(); };
    setTimeout(stop, 2800);                    // auto-dismiss ~2.8s
    el.addEventListener('pointerdown', stop);  // tap to skip
    document.addEventListener('keydown', stop, { once: true });
  } catch (e) {
    var el2 = document.getElementById('splashScreen');
    if (el2 && el2.parentNode) el2.parentNode.removeChild(el2);
  }
})();
