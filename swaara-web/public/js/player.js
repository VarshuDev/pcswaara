/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · Player — dual-engine YouTube IFrame pipeline with
   quantized crossfade, persistent queue, shuffle/repeat & loudness.
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.player = {
  engines: [null, null],      // YT.Player instances
  active: 0,                  // which engine is audible
  engineReady: [false, false],
  queue: [],                  // [{...track}]
  queueIndex: -1,
  shuffle: false,
  repeat: 'off',              // off | all | one
  current: null,              // current track
  playing: false,
  duration: 0,
  position: 0,
  tickTimer: null,
  lastPoll: 0,
  volume: 80,
  muted: false,
  rate: 1,
  crossfade: 0,
  fadeTimer: null,
  startedAt: 0,               // wall clock when current track started
  trackMs: 0,                 // accumulated ms listened this track
  likedCache: {},

  /* ── boot ─────────────────────────────────────────────── */
  init() {
    this.volume = SWAARA.store.settings.volume ?? 80;
    this.muted = Boolean(SWAARA.store.settings.muted);
    this.rate = SWAARA.store.settings.playbackRate || 1;
    this.crossfade = SWAARA.store.settings.crossfade ?? 0;
    this.repeat = SWAARA.store.settings.repeat || 'off';
    this.shuffle = Boolean(SWAARA.store.settings.shuffle);

    // Safe against ANY script ordering: a pre-defined stub flips __swYtPending
    // if the API runs before this file is parsed; both paths converge here.
    this._createEngines = () => {
      if (this._enginesCreated) return;
      if (!(window.YT && window.YT.Player)) return;
      this._enginesCreated = true;
      for (let i = 0; i < 2; i++) {
        try {
          this.engines[i] = new YT.Player('yt-' + (i === 0 ? 'a' : 'b'), {
            height: '200', width: '200',
            playerVars: {
              autoplay: 0,
              controls: 0,
              disablekb: 1,
              fs: 0,
              modestbranding: 1,
              rel: 0,
              iv_load_policy: 3,
              playsinline: 1,
              enablejsapi: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: () => { this.engineReady[i] = true; },
              onStateChange: (e) => this._onState(i, e.data),
              onError: (e) => this._onError(i, e.data),
              onAutoplayBlocked: () => this._onAutoplayBlocked(i),
            },
          });
        } catch (err) {
          console.warn(`[swaara] engine ${i} failed to init`, err);
        }
      }
    };
    window.onYouTubeIframeAPIReady = () => this._createEngines();
    if (window.YT && window.YT.Player) this._createEngines();
    else if (window.__swYtPending) this._createEngines(); // API was ready before we wired the callback
    // one silent retry: re-inject iframe_api if it never arrived (flaky network / dropped script)
    setTimeout(() => {
      if (window.YT && window.YT.Player) return;
      if (document.querySelector('script[data-swaara-yt-retry]')) return;
      const rs = document.createElement('script');
      rs.src = 'https://www.youtube.com/iframe_api';
      rs.async = true;
      rs.dataset.swaaraYtRetry = '1';
      rs.onload = () => this._createEngines();
      document.head.appendChild(rs);
    }, 4500);
    // honest diagnostic: no engine noise, just a clear toast
    if (!window.__SWAARA_SNAPSHOT__) {
      setTimeout(() => {
        if (!this.engineReady[0] && !this.engineReady[1]) {
          SWAARA.toast('YouTube embed has not loaded — allow youtube.com (ad-blocker/CSP?) or open in a full browser', 'red');
        }
      }, 9000);
    }

    this._bindChrome();
    this._applyVolumeUI();
    this.setVolume(this.volume, false);
  },

  _bindChrome() {
    const $ = (id) => document.getElementById(id);
    $('playPauseBtn').addEventListener('click', () => this.togglePlay());
    $('nextBtn').addEventListener('click', () => this.next(true));
    $('prevBtn').addEventListener('click', () => this.prev());
    $('shuffleBtn').addEventListener('click', () => this.toggleShuffle());
    $('repeatBtn').addEventListener('click', () => this.cycleRepeat());

    // seekbar: pointer drag + keyboard
    const bar = $('seekbar');
    let dragging = false;
    const seekFromEvent = (e) => {
      const rect = bar.getBoundingClientRect();
      const ratio = SWAARA.clamp(((e.clientX ?? (e.touches && e.touches[0].clientX)) - rect.left) / rect.width, 0, 1);
      this.seek(ratio);
    };
    bar.addEventListener('pointerdown', (e) => { dragging = true; bar.setPointerCapture(e.pointerId); seekFromEvent(e); });
    bar.addEventListener('pointermove', (e) => dragging && seekFromEvent(e));
    const endDrag = (e) => { if (!dragging) return; dragging = false; try { bar.releasePointerCapture(e.pointerId); } catch {} };
    bar.addEventListener('pointerup', endDrag);
    bar.addEventListener('pointercancel', endDrag);
    bar.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 0.05 : 0.02;
      if (e.key === 'ArrowRight') { e.preventDefault(); this.seek(Math.min(1, this.progress() + step)); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); this.seek(Math.max(0, this.progress() - step)); }
    });

    // volume
    const slider = $('volumeSlider');
    slider.addEventListener('input', () => this.setVolume(Number(slider.value), true));
    $('muteBtn').addEventListener('click', () => this.toggleMute());

    // pb chrome toggles
    $('queueToggleBtn').addEventListener('click', () => SWAARA.ui.toggleRightPanel('queue'));
    $('lyricsToggleBtn').addEventListener('click', () => SWAARA.ui.toggleRightPanel('lyrics'));
    $('clearQueueBtn').addEventListener('click', () => this.clearQueue());
    $('speedBtn').addEventListener('click', (e) => SWAARA.ui.togglePopover('speedPop', e.currentTarget, this._speedPopoverHTML()));
    $('sleepBtn').addEventListener('click', (e) => SWAARA.ui.togglePopover('sleepPop', e.currentTarget, this._sleepPopoverHTML()));
    $('pbLike').addEventListener('click', (e) => { if (!this.current) return; const on = SWAARA.store.toggleLike(this.current); if (on) SWAARA.burst(e.currentTarget, 10); });
    $('npOverlayLike').addEventListener('click', (e) => { if (!this.current) return; const on = SWAARA.store.toggleLike(this.current); if (on) SWAARA.burst(e.currentTarget, 12); });
    $('npOverlayAddToPlaylist').addEventListener('click', () => this.current && SWAARA.ui.openAddToPlaylist(this.current));
    $('npOverlayGotoArtist').addEventListener('click', () => { const id = this.current?.artistIds?.[0]; if (id) { SWAARA.ui.closeNowPlaying(); SWAARA.router.go('detail', { type: 'artist', id }); } });
    $('npOverlayClose').addEventListener('click', () => SWAARA.ui.closeNowPlaying());
    $('pbArtBtn').addEventListener('click', () => { if (SWAARA.modeSwitch && SWAARA.modeSwitch.getMode && SWAARA.modeSwitch.getMode() === 'video') SWAARA.modeSwitch.toggleCinema(); else SWAARA.ui.openNowPlaying(); });

    // likes sync → UI
    document.addEventListener('swaara:liked', () => this._syncLikeButtons());
  },

  /* ── engine helpers ───────────────────────────────────── */
  _other(i) { return i === 0 ? 1 : 0; },
  _activeEngine() { return this.engines[this.active]; },
  _inactiveEngine() { return this.engines[this._other(this.active)]; },

  _waitReady(i, timeout = 8000) {
    return new Promise((resolve) => {
      if (this.engineReady[i]) return resolve(true);
      const t0 = Date.now();
      const iv = setInterval(() => {
        if (this.engineReady[i] || Date.now() - t0 > timeout) { clearInterval(iv); resolve(this.engineReady[i]); }
      }, 100);
    });
  },

  async _loadInto(i, videoId, { autoplay = true, startSeconds = 0 } = {}) {
    await this._waitReady(i);
    const eng = this.engines[i];
    if (!eng) return false;
    try {
      const vol = this.muted ? 0 : this.volume;
      eng.setVolume(0);
      eng.loadVideoById({ videoId, startSeconds });
      if (!autoplay) eng.pauseVideo();
      eng.setPlaybackRate?.(this.rate);
      eng.setVolume(vol);
      return true;
    } catch (err) {
      console.warn('engine load failed', err);
      return false;
    }
  },

  /* ── autoplay-block recovery ───────────────────────────── */
  _wantPlay: false,
  _armPlayWatchdog(i) {
    clearTimeout(this._blockWatchdog);
    this._blockWatchdog = setTimeout(() => {
      const eng = this.engines[i];
      if (!eng || !this._wantPlay || i !== this.active) return;
      let st = -1; try { st = eng.getPlayerState(); } catch {}
      if (st === 5 || st === -1) {
        try { eng.playVideo(); } catch {}
        clearTimeout(this._blockWatchdog2);
        this._blockWatchdog2 = setTimeout(() => {
          let st2 = -1; try { st2 = eng.getPlayerState(); } catch {}
          if (st2 === 5 || st2 === -1) {
            this._wantPlay = false;
            this.playing = false;
            this._updatePlayPauseUI();
            SWAARA.toast('Your browser blocked the audio — tap play again', 'red');
          }
        }, 1600);
      }
    }, 1400);
  },
  _onAutoplayBlocked(i) {
    if (i !== this.active) return;
    clearTimeout(this._blockWatchdog); clearTimeout(this._blockWatchdog2);
    this._wantPlay = false;
    this.playing = false;
    this._updatePlayPauseUI();
    SWAARA.toast('Your browser blocked the audio — tap play again', 'red');
  },

  /* ── queue management ─────────────────────────────────── */
  setQueue(tracks, startIndex = 0, { contextId = null } = {}) {
    this.queue = tracks.slice();
    this.queueIndex = Math.min(Math.max(0, startIndex), this.queue.length - 1);
    this.contextId = contextId;
    if (this.queue[this.queueIndex]) this._playAtIndex(this.queueIndex, { autoplay: true });
    this._renderQueue();
  },

  /** Play a list starting at index — builds the real Up-Next from InnerTube. */
  async playContext(tracks, startIndex = 0, contextId = null) {
    if (!tracks?.length) return;
    this.queue = tracks.slice();
    this.queueIndex = Math.min(Math.max(0, startIndex), tracks.length - 1);
    this.contextId = contextId;
    this._renderQueue();
    // single code path: sets current track, starts ticking, fires trackchange (→ lyrics)
    await this._playAtIndex(this.queueIndex, { autoplay: true });
    // then ask InnerTube for the canonical continuation
    this._fetchContinuation(this.queue[this.queueIndex]);
  },

  async _fetchContinuation(track) {
    try {
      const data = await SWAARA.api.next(track.id, track.mixId || `RDAMVM${track.id}`);
      const cont = (data.tracks || []).filter((t) => t.id && t.id !== track.id);
      if (!cont.length) return;
      // Append continuation after current list, de-duplicated
      const existing = new Set(this.queue.map((t) => t.id));
      const fresh = cont.filter((t) => !existing.has(t.id));
      this.queue = this.queue.concat(fresh);
      this._renderQueue();
    } catch (e) { console.warn('continuation fetch failed', e); }
  },

  enqueue(track, append = true) {
    if (!track?.id) return;
    if (append) this.queue.push(track);
    else this.queue.splice(this.queueIndex + 1, 0, track);
    this._renderQueue();
    SWAARA.toast(append ? 'Added to queue' : 'Playing next', 'cyan');
  },
  removeFromQueue(index) {
    if (index === this.queueIndex) { this.next(true); return; }
    this.queue.splice(index, 1);
    if (index < this.queueIndex) this.queueIndex--;
    this._renderQueue();
  },
  clearQueue() {
    const current = this.current ? [this.current] : [];
    this.queue = current; this.queueIndex = 0; this._renderQueue();
  },
  playQueueIndex(index) {
    if (index < 0 || index >= this.queue.length) return;
    this.queueIndex = index;
    this._playAtIndex(index, { autoplay: true });
    this._renderQueue();
  },

  /* ── core transport ───────────────────────────────────── */
  async _playAtIndex(index, { autoplay = true } = {}) {
    if (window.SWAARA?.vision?.pauseVisionVideo) {
      window.SWAARA.vision.pauseVisionVideo();
    }
    const track = this.queue[index];
    if (!track) return;
    this.current = track;
    this.position = 0;
    this.trackMs = 0;
    this.startedAt = Date.now();
    this.duration = track.dur || 0;
    this._syncNowPlayingUI(track);
    this._syncLikeButtons();
    this._startTicker();
    // lyrics & overlay should react immediately — never gate on engine readiness
    document.dispatchEvent(new CustomEvent('swaara:trackchange', { detail: track }));
    await this._loadAndPlay(track, { autoplay });
  },

  async _loadAndPlay(track, { autoplay = true } = {}) {
    const nextEngine = this._other(this.active);
    const oldEngine = this._activeEngine();
    const oldActive = this.active;
    this.active = nextEngine;

    // fade out old engine (bounded by actual audibility window)
    if (oldEngine && this.crossfade > 0 && this.playing) {
      this._fadeVolume(oldActive, this.muted ? 0 : this.volume, 0, Math.min(this.crossfade, 4) * 1000);
    } else if (oldEngine) {
      try { oldEngine.pauseVideo(); } catch {}
    }

    this._wantPlay = autoplay;
    const ok = await this._loadInto(nextEngine, track.id, { autoplay });
    if (ok && autoplay) this._armPlayWatchdog(nextEngine);
    if (!ok) {
      SWAARA.toast(window.__SWAARA_SNAPSHOT__ ? 'Offline snapshot — playback lives at the :8090 live preview' : 'YouTube embed unavailable — check network/ad-blocker and try again', 'red');
      return;
    }
    if (ok) {
      // fade in
      const eng = this.engines[nextEngine];
      eng.setVolume(0);
      const target = this.muted ? 0 : this.volume;
      if (this.crossfade > 0) this._fadeVolume(this.active, 0, target, Math.min(this.crossfade, 4) * 1000);
      else eng.setVolume(target);
      if (!autoplay) eng.pauseVideo();
    }
    this._updatePlayPauseUI();
  },

  _fadeVolume(engineIdx, from, to, durMs) {
    const eng = this.engines[engineIdx];
    if (!eng) return;
    clearInterval(this.fadeTimer);
    const steps = Math.max(4, Math.round(durMs / 60));
    let i = 0;
    this.fadeTimer = setInterval(() => {
      i += 1;
      const t = i / steps;
      const eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      try { eng.setVolume(Math.round(from + (to - from) * eased)); } catch {}
      if (i >= steps) { clearInterval(this.fadeTimer); if (to === 0) { try { eng.pauseVideo(); } catch {} } }
    }, 60);
  },

  togglePlay() {
    if (window.SWAARA?.vision?.pauseVisionVideo) {
      window.SWAARA.vision.pauseVisionVideo();
    }
    const eng = this._activeEngine();
    if (!this.current) { SWAARA.toast('Pick a track first', 'cyan'); return; }
    if (!eng) { SWAARA.toast(window.__SWAARA_SNAPSHOT__ ? 'No audio in the offline snapshot — open the live preview on :8090' : 'YouTube player unavailable — allow youtube.com or reload', 'red'); return; }
    const state = this._stateOf(eng);
    if (state === YT.PlayerState.PLAYING) eng.pauseVideo();
    else eng.playVideo();
  },
  next(userInitiated = false) {
    if (userInitiated && this.current && this.position < 12) SWAARA.store.logSkip(this.current);
    if (!this.queue.length) return;
    if (this.repeat === 'one' && !userInitiated) { this.seekSeconds(0); const eng = this._activeEngine(); eng && eng.playVideo(); return; }
    let idx;
    if (this.shuffle) idx = this._randomOtherIndex();
    else idx = this.queueIndex + 1;
    if (idx >= this.queue.length) {
      if (this.repeat === 'all') idx = 0;
      else { this.playing = false; this._updatePlayPauseUI(); return; }
    }
    this.queueIndex = idx;
    this._playAtIndex(idx, { autoplay: true });
    this._renderQueue();
  },
  prev() {
    if (this.position > 3.2) { this.seekSeconds(0); return; }
    const idx = Math.max(0, this.queueIndex - 1);
    this.queueIndex = idx;
    this._playAtIndex(idx, { autoplay: true });
    this._renderQueue();
  },
  seek(ratio) {
    const eng = this._activeEngine(); if (!eng || !this.duration) return;
    const t = SWAARA.clamp(ratio, 0, 1) * this.duration;
    eng.seekTo(t, true);
    this.position = t; this._updateSeekUI(t);
  },
  seekSeconds(t) { const eng = this._activeEngine(); if (eng) eng.seekTo(Math.max(0, t), true); this.position = Math.max(0, t); this._updateSeekUI(this.position); },
  progress() { return this.duration > 0 ? this.position / this.duration : 0; },
  _stateOf(eng) { try { return eng.getPlayerState(); } catch { return -1; } },
  _randomOtherIndex() {
    if (this.queue.length <= 1) return this.queueIndex;
    let idx = this.queueIndex;
    while (idx === this.queueIndex) idx = Math.floor(Math.random() * this.queue.length);
    return idx;
  },
  toggleShuffle() { this.shuffle = !this.shuffle; SWAARA.store.setSetting('shuffle', this.shuffle); this._syncTransportUI(); SWAARA.toast(this.shuffle ? 'Shuffle on' : 'Shuffle off', 'cyan'); },
  cycleRepeat() { this.repeat = this.repeat === 'off' ? 'all' : this.repeat === 'all' ? 'one' : 'off'; SWAARA.store.setSetting('repeat', this.repeat); this._syncTransportUI(); SWAARA.toast(`Repeat: ${this.repeat}`, 'cyan'); },
  setVolume(v, persist = true) {
    this.volume = SWAARA.clamp(Math.round(v), 0, 100);
    if (persist) SWAARA.store.setSetting('volume', this.volume);
    this._applyVolumeUI();
    this.engines.forEach((eng) => { try { eng && eng.setVolume(this.muted ? 0 : this.volume); } catch {} });
  },
  toggleMute() {
    this.muted = !this.muted; SWAARA.store.setSetting('muted', this.muted); this._applyVolumeUI();
    this.engines.forEach((eng) => { try { eng && eng.setVolume(this.muted ? 0 : this.volume); } catch {} });
  },
  setRate(r) { this.rate = r; SWAARA.store.setSetting('playbackRate', r); const eng = this._activeEngine(); try { eng && eng.setPlaybackRate(r); } catch {} document.querySelectorAll('.speed-label').forEach((n) => (n.textContent = `${r}×`)); },
  setCrossfade(v) { this.crossfade = Number(v) || 0; SWAARA.store.setSetting('crossfade', this.crossfade); },

  /* ── engine events ────────────────────────────────────── */
  _onState(i, state) {
    if (i !== this.active) return;
    if (state === YT.PlayerState.PLAYING) { this._wantPlay = false; this.playing = true; this.startedAt = this.startedAt || Date.now(); this._startTicker(); }
    else if (state === YT.PlayerState.PAUSED) { this._wantPlay = false; this.playing = false; }
    else if (state === YT.PlayerState.ENDED) { this._wantPlay = false; this.playing = false; this._onTrackEnd(); }
    else if (state === YT.PlayerState.CUED) {
      this.playing = false;
      // re-poke once in case Chrome only needed another nudge inside the activation window
      if (this._wantPlay) { const e2 = this.engines[i]; try { e2 && e2.playVideo(); } catch {} }
    }
    this._updatePlayPauseUI();
  },
  async _onError(i, code) {
    if (i !== this.active) return;
    console.warn('YT engine error', code);
    const track = this.current;
    const isRestricted = code === 101 || code === 150 || code === 152;

    // Auto-recovery: if embedding is restricted, try to find an alternative audio/video release
    if (isRestricted && track && !track._hasRetriedAlternate) {
      track._hasRetriedAlternate = true;
      try {
        const query = `${track.title} ${track.artist || ''} audio`;
        const res = await SWAARA.api.search(query, 'songs');
        const candidate = (res.tracks || []).find((t) => t.id && t.id !== track.id);
        if (candidate) {
          SWAARA.toast(`Restricted embed — switched to playable release of "${track.title}"`, 'cyan');
          candidate._hasRetriedAlternate = true;
          this.queue[this.queueIndex] = candidate;
          this.current = candidate;
          this._syncNowPlayingUI(candidate);
          await this._loadAndPlay(candidate, { autoplay: true });
          return;
        }
      } catch (err) {
        console.warn('Alternate track lookup failed', err);
      }
    }

    const msg =
      isRestricted ? `Embedding restricted by owner — skipping "${track?.title || 'track'}"`
      : code === 100 ? 'Video was removed from YouTube — skipping'
      : code === 2 ? 'Invalid video id — skipping'
      : `Playback error ${code} — skipping track`;
    SWAARA.toast(msg, 'red');
    setTimeout(() => this.next(true), 600);
  },
  _onTrackEnd() {
    const ms = Date.now() - (this.startedAt || Date.now());
    const t = this.current;
    if (t && ms > 15000) SWAARA.store.logPlay(t, ms);
    this.next(false);
  },

  /* ── ticking / UI sync ────────────────────────────────── */
  _startTicker() {
    clearInterval(this.tickTimer);
    this.tickTimer = setInterval(() => this._tick(), 250);
  },
  _tick() {
    const eng = this._activeEngine();
    if (!eng) return;
    let dur = 0, cur = 0;
    try { dur = Number(eng.getDuration?.() || 0); cur = Number(eng.getCurrentTime?.() || 0); } catch {}
    if (dur > 0) this.duration = dur;
    this.position = cur;
    if (this.playing) this.trackMs += 250;
    const timeEls = [document.getElementById('pbElapsed'), document.getElementById('pbTotal')];
    if (timeEls[0]) timeEls[0].textContent = SWAARA.fmtTime(cur);
    if (timeEls[1]) timeEls[1].textContent = SWAARA.fmtTime(this.duration);
    this._updateSeekUI(cur);
    document.dispatchEvent(new CustomEvent('swaara:tick', { detail: { position: cur, duration: this.duration, playing: this.playing } }));
  },
  _updateSeekUI(cur) {
    const p = this.duration > 0 ? (cur / this.duration) * 100 : 0;
    const fill = document.getElementById('seekbarFill'); if (fill) fill.style.width = p + '%';
    const knob = document.getElementById('seekbarKnob'); if (knob) knob.style.left = p + '%';
    const bar = document.getElementById('seekbar'); if (bar) bar.setAttribute('aria-valuenow', String(Math.round(p)));
  },
  _updatePlayPauseUI() {
    const play = document.querySelector('.ic-play'); const pause = document.querySelector('.ic-pause');
    if (play && pause) { play.style.display = this.playing ? 'none' : 'block'; pause.style.display = this.playing ? 'block' : 'none'; }
    try {
      document.body.classList.toggle('is-playing', !!this.playing);
      if (this.playing) document.body.classList.add('has-started'); /* bottom bar reveals on first play, then stays */
    } catch (e) {}
  },
  _syncTransportUI() {
    const sh = document.getElementById('shuffleBtn'); if (sh) { sh.classList.toggle('is-on', this.shuffle); sh.setAttribute('aria-pressed', String(this.shuffle)); }
    const rep = document.getElementById('repeatBtn'); const badge = document.getElementById('repeatBadge');
    if (rep) { rep.classList.toggle('is-on', this.repeat !== 'off'); rep.setAttribute('aria-pressed', String(this.repeat !== 'off')); }
    if (badge) badge.hidden = this.repeat !== 'one';
  },
  _syncLikeButtons() {
    const id = this.current?.id;
    document.querySelectorAll('.like-btn').forEach((btn) => {
      const on = id ? SWAARA.store.isLiked(id) : false;
      btn.classList.toggle('is-liked', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  },
  _applyAmbient(artSrc) {
    try {
      const hi = SWAARA.hiResArt(artSrc, 320);
      const fallback = () => { try { document.body.style.setProperty('--aura-a', '#FA243C'); document.body.style.setProperty('--aura-b', '#7A1630'); } catch (e) {} };
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = fallback;
      img.onload = () => {
        try {
          const SZ = 28;
          const c = document.createElement('canvas'); c.width = SZ; c.height = SZ;
          const ctx = c.getContext('2d'); if (!ctx) return fallback();
          ctx.drawImage(img, 0, 0, SZ, SZ);
          const d = ctx.getImageData(0, 0, SZ, SZ).data;
          let ar = 0, ag = 0, ab = 0, an = 0, best = null, bestScore = -1, second = null, secondScore = -1;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, a = d[i + 3] / 255;
            if (a < 0.5) continue;
            ar += r; ag += g; ab += b; an++;
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
            const sat = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
            if (sat < 0.22 || l < 0.10 || l > 0.88) continue;
            const vibr = sat * (1 - Math.abs(l - 0.5));
            const dmax = mx - mn;
            let hue = 0;
            if (dmax !== 0) {
              if (mx === r) hue = 60 * (((g - b) / dmax) % 6);
              else if (mx === g) hue = 60 * ((b - r) / dmax + 2);
              else hue = 60 * ((r - g) / dmax + 4);
              hue = (hue + 360) % 360;
            }
            const score = vibr * 100;
            const px = { r: d[i], g: d[i + 1], b: d[i + 2], hue: hue };
            if (score > bestScore) { second = best; secondScore = bestScore; best = px; bestScore = score; }
            else if (score > secondScore && best) {
              const dh = Math.abs(hue - best.hue); const dd = Math.min(dh, 360 - dh);
              if (dd > 42) { second = px; secondScore = score; }
            }
          }
          if (!an) return fallback();
          const avg = [Math.round(ar / an * 255), Math.round(ag / an * 255), Math.round(ab / an * 255)];
          const v = best || { r: 250, g: 36, b: 60 };
          const c1 = 'rgb(' + v.r + ',' + v.g + ',' + v.b + ')';
          const c2 = second ? 'rgb(' + second.r + ',' + second.g + ',' + second.b + ')' : 'rgb(' + avg[0] + ',' + avg[1] + ',' + avg[2] + ')';
          document.body.style.setProperty('--aura-a', c1);
          document.body.style.setProperty('--aura-b', c2);
        } catch (e) { fallback(); }
      };
      img.src = hi;
    } catch (e) { /* never break playback */ }
  },

  _applyVolumeUI() {
    const slider = document.getElementById('volumeSlider');
    if (slider) { slider.value = String(this.volume); slider.style.setProperty('--vol', this.volume + '%'); }
    const vol = document.querySelector('.ic-vol'); const off = document.querySelector('.ic-vol-off');
    if (vol && off) { vol.style.display = this.muted ? 'none' : 'block'; off.style.display = this.muted ? 'block' : 'none'; }
  },
  _syncNowPlayingUI(t) {
    const $ = (id) => document.getElementById(id);
    $('pbTitle').textContent = t.title || '—';
    $('pbArtist').textContent = t.artist || '—';
    const art = SWAARA.hiResArt(t.art, 544);
    if (art) {
      $('pbArt').src = art;
      $('npOverlayArtwork').src = art;
      $('npOverlayArt').src = art;
      $('lyricsArt').src = SWAARA.hiResArt(t.art, 288);
      this._applyAmbient(art);
    }
    $('pbElapsed').textContent = '0:00';
    $('pbTotal').textContent = SWAARA.fmtTime(t.dur);
    $('npOverlayTitle').textContent = t.title || '—';
    $('npOverlayArtist').textContent = t.artist || '—';
    $('lyricsTitle').textContent = t.title || '—';
    $('lyricsArtist').textContent = t.artist || '—';
    document.getElementById('billboardVinyl')?.classList.toggle('spin', true);
    this._updateSeekUI(0);
    this._updatePlayPauseUI();
    this._syncTransportUI();
  },
  _renderQueue() {
    const host = document.getElementById('queueList'); if (!host) return;
    if (!this.queue.length) { host.innerHTML = '<div class="library-empty"><h3>Queue is empty</h3><p>Play something — the Up Next will assemble itself.</p></div>'; return; }
    host.innerHTML = '';
    this.queue.forEach((t, i) => {
      const item = SWAARA.el(`<div class="queue-item ${i === this.queueIndex ? 'is-current' : ''}" role="button" tabindex="0" aria-label="Play ${SWAARA.escapeHtml(t.title)}">
        <div class="queue-item-idx">${i === this.queueIndex ? '▶' : i + 1}</div>
        <img class="queue-item-art" src="${SWAARA.escapeHtml(t.art)}" alt="" loading="lazy" />
        <div style="min-width:0"><div class="queue-item-title">${SWAARA.escapeHtml(t.title)}</div><div class="queue-item-artist">${SWAARA.escapeHtml(t.artist)}</div></div>
        <button class="queue-item-remove" aria-label="Remove from queue"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
      </div>`);
      item.addEventListener('click', (e) => { if (e.target.closest('.queue-item-remove')) return; this.playQueueIndex(i); });
      item.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.playQueueIndex(i); });
      item.querySelector('.queue-item-remove').addEventListener('click', () => this.removeFromQueue(i));
      host.appendChild(item);
    });
  },

  /* ── popovers ─────────────────────────────────────────── */
  _speedPopoverHTML() {
    const cur = this.rate;
    return `<div class="speed-title">Playback speed</div>` +
      [0.75, 1, 1.25, 1.5, 2].map((r) => `<button class="speed-option ${r === cur ? 'is-active' : ''}" data-rate="${r}">${r}×<span>${r === 1 ? 'normal' : r < 1 ? 'slowed' : 'nightcore'}</span></button>`).join('');
  },
  _sleepPopoverHTML() {
    const minsLeft = SWAARA.store.settings.sleepEndsAt ? Math.max(0, Math.round((SWAARA.store.settings.sleepEndsAt - Date.now()) / 60000)) : 0;
    return `<div class="sleep-title">Sleep timer ${minsLeft ? `· <span style="color:var(--acid)">${minsLeft}m left</span>` : ''}</div>
      ${[10, 15, 30, 45, 60].map((m) => `<button class="sleep-option" data-min="${m}">${m} minutes<span>→ ${new Date(Date.now() + m * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></button>`).join('')}
      ${SWAARA.store.settings.sleepTimerId ? '<button class="sleep-option" data-min="0" style="color:var(--red)">Cancel timer</button>' : ''}`;
  },
};
