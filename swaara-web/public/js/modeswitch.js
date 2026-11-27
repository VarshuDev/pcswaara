/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · Mode Switch — YouTube video mode vs pure music mode,
   with a canvas "wave burst" transition. Engines are never touched —
   playback runs uninterrupted; only visibility flips.
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.modeSwitch = (function () {
  const $ = (id) => document.getElementById(id);
  let mode = 'music';
  let lastSyncedEngine = -1;
  let titleCache = '';
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ───────── engine visibility sync ─────────
     YT creates <iframe> inside #yt-a / #yt-b. Only the active engine is
     shown in video mode; the other is display:none (crossfade target). */
  function syncEngineVisibility() {
    const p = SWAARA.player; if (!p) return;
    const active = p.active | 0;
    /* YT.Player REPLACES the target <div id="yt-a"> with <iframe id="yt-a">,
       so the host element itself may be the iframe — query by id, not by child. */
    ['yt-a', 'yt-b'].forEach((id, i) => {
      const el = $(id);
      if (el) el.classList.toggle('yt-mode-min', i !== active);
    });
    lastSyncedEngine = active;
  }

  /* ───────── watchbar title ───────── */
  function syncWatchbar() {
    const t = SWAARA.player && SWAARA.player.current;
    const title = t ? `${t.title || ''}${t.artist ? ' — ' + t.artist : ''}` : '—';
    if (title === titleCache) return;
    titleCache = title;
    const el = $('videoWatchbarTitle');
    if (el) el.textContent = title;
  }

  /* ══════════ wave-burst FX canvas ══════════ */
  const fx = (function buildFX() {
    const canvas = $('modeFx');
    const ctx = canvas && canvas.getContext('2d');
    let raf = null, particles = [], rings = [], sweeps = [], flash = 0, flashMax = 0, start = 0, dur = 1150, hueShift = 0;

    function resize() {
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize, { passive: true });

    function burst(direction) {
      if (!canvas || reduced()) return;
      resize();
      const W = window.innerWidth, H = window.innerHeight;
      const cx = W / 2, cy = H * 0.42;
      const dir = { video: { hue: 0, glyphs: 'video' }, music: { hue: 150, glyphs: 'music' }, vision: { hue: -28, glyphs: 'vision' } }[direction] || { hue: 0, glyphs: 'video' };
      hueShift = dir.hue; // video: hot red · music: shift toward green/cyan · vision: crimson→magenta nebula
      start = performance.now();
      flash = 1; flashMax = 1;
      rings = [];
      const ringCount = 6;
      for (let i = 0; i < ringCount; i++) {
        rings.push({ delay: i * 95, t0: start + i * 95, maxR: Math.hypot(W, H) * 0.62, hue: (350 + hueShift + i * 14) % 360 });
      }
      sweeps = [];
      for (let i = 0; i < 3; i++) {
        sweeps.push({ y0: -140 - i * 90, speed: 1.15 + i * 0.28, amp: 22 + i * 12, freq: 0.012 + i * 0.004, hue: i === 1 ? 0 : 8 + hueShift, width: i === 1 ? 3.4 : 2.2, alpha: i === 1 ? 0.9 : 0.55 });
      }
      particles = [];
      const glyphs = direction === 'music' ? ['♪', '𝄞', '♫', '✦', '♪', '♫'] : direction === 'vision' ? ['▶', '✦', '◆', '▶', '✦', '○'] : ['▶', '♪', '▶', '✦', '♪', '▶'];
      for (let i = 0; i < 16; i++) {
        particles.push({
          x: cx + (Math.random() - 0.5) * W * 0.4,
          y: cy + (Math.random() - 0.5) * 90,
          vx: (Math.random() - 0.5) * 90,
          vy: -70 - Math.random() * 160,
          size: 15 + Math.random() * 22,
          glyph: glyphs[i % glyphs.length],
          delay: Math.random() * 220,
          spin: (Math.random() - 0.5) * 2.4,
        });
      }
      canvas.classList.add('is-live');
      cancelAnimationFrame(raf);
      tick();
    }

    function tick(now) {
      now = now || performance.now();
      const W = window.innerWidth, H = window.innerHeight;
      ctx.clearRect(0, 0, W, H);
      const elapsed = now - start;

      /* radial flash */
      if (flash > 0.01) {
        const fr = Math.max(0, flash);
        const g = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.max(W, H) * 0.55);
        g.addColorStop(0, `hsla(${350 + hueShift}, 96%, 62%, ${0.5 * fr})`);
        g.addColorStop(0.45, `hsla(${350 + hueShift}, 96%, 55%, ${0.22 * fr})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        flash *= 0.90;
      }

      /* expanding rings */
      for (const r of rings) {
        const t = (now - r.t0) / 640;
        if (t <= 0 || t >= 1) continue;
        const ease = 1 - Math.pow(2, -9 * t);
        const radius = 40 + (r.maxR - 40) * ease;
        const alpha = (1 - t) * 0.85;
        ctx.beginPath();
        ctx.arc(W / 2, H * 0.42, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `hsla(${r.hue}, 97%, ${62 + t * 10}%, ${alpha})`;
        ctx.lineWidth = 3.2 * (1 - t) + 0.6;
        ctx.stroke();
      }

      /* horizontal sine sweeps (sound waves sliding down the screen) */
      for (const s of sweeps) {
        const y = s.y0 + elapsed * s.speed;
        if (y < -180 || y > H + 180) continue;
        const fade = Math.min(1, Math.min((y + 180) / 220, (H + 180 - y) / 220));
        ctx.beginPath();
        for (let x = -20; x <= W + 20; x += 7) {
          const yy = y + Math.sin(x * s.freq + elapsed * 0.012) * s.amp * (0.7 + 0.5 * Math.sin(elapsed * 0.006 + x * 0.002));
          if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.strokeStyle = `hsla(${s.hue}, 97%, 66%, ${s.alpha * fade})`;
        ctx.lineWidth = s.width;
        ctx.shadowColor = `hsla(${s.hue}, 97%, 60%, .8)`;
        ctx.shadowBlur = 14;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      /* rising glyph particles */
      for (const p of particles) {
        const t = (now - (start + p.delay)) / 1050;
        if (t <= 0 || t >= 1) continue;
        const alpha = t < 0.14 ? t / 0.14 : 1 - (t - 0.14) / 0.86;
        const px = p.x + p.vx * t * 2.2 + Math.sin(t * 5 + p.spin * 10) * 16;
        const py = p.y + p.vy * t;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.spin * t);
        ctx.font = `${p.size}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = `hsla(${350 + hueShift}, 96%, 72%, ${alpha})`;
        ctx.shadowColor = `hsla(${350 + hueShift}, 96%, 60%, .9)`;
        ctx.shadowBlur = 12;
        ctx.fillText(p.glyph, 0, 0);
        ctx.restore();
      }

      if (elapsed < dur && (rings.length || sweeps.length || particles.length || flash > 0.01)) {
        raf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, W, H);
        canvas.classList.remove('is-live');
      }
    }

    return { burst };
  })();

  /* ───────── set mode (music | video) ───────── */
  function setMode(next, opts) {
    const animate = !opts || opts.animate !== false;
    next = next === 'video' ? 'video' : 'music';
    if (next === mode && opts && opts.silent) return;
    const changed = next !== mode;
    mode = next;
    document.body.classList.toggle('mode-video', mode === 'video');
    document.body.dataset.playerMode = mode;
    try { SWAARA.store.setSetting('viewMode', mode); } catch (e) {}
    document.querySelectorAll('.mode-switch').forEach((group) => {
      group.dataset.mode = mode;
      group.querySelectorAll('.mode-opt').forEach((btn) => {
        const on = btn.dataset.mode === mode;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', String(on));
      });
    });
    syncEngineVisibility();
    lastSyncedEngine = SWAARA.player ? SWAARA.player.active | 0 : -1;
    syncWatchbar();
    if (animate && changed) {
      fx.burst(mode);
      if (SWAARA.toast) SWAARA.toast(mode === 'video' ? 'Video mode — playing on the big stage' : 'Music mode — just the sound', 'cyan');
    }
  }

  function toggleCinema() {
    if (mode !== 'video') return;
    document.body.classList.toggle('cinema-full');
  }

  function init() {
    /* restore persisted mode without FX */
    let saved = 'music';
    try { saved = SWAARA.store.settings.viewMode || 'music'; } catch (e) {}
    mode = '__boot__';
    setMode(saved, { animate: false, silent: true });

    document.querySelectorAll('.mode-switch .mode-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.mode;
        setMode(target);
        /* leaving video mode always drops the fullscreen cinema */
        if (target !== 'video') document.body.classList.remove('cinema-full');
      });
    });

    /* watchbar exit → back to music */
    const exitBtn = $('watchbarExit');
    if (exitBtn) exitBtn.addEventListener('click', () => { setMode('music'); document.body.classList.remove('cinema-full'); });

    /* Escape leaves fullscreen cinema (app.js's Escape still closes whatever else) */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('cinema-full')) document.body.classList.remove('cinema-full');
    }, true);

    /* keep engine visibility + watchbar in sync on every player tick */
    document.addEventListener('swaara:tick', () => {
      if (mode === 'video') { syncEngineVisibility(); syncWatchbar(); }
    });

    /* engines may register iframes after boot (async YT API) — re-sync on transitions */
    const obs = new MutationObserver(() => { if (mode === 'video') syncEngineVisibility(); });
    ['yt-a', 'yt-b'].forEach((id) => { const host = $(id); if (host) obs.observe(host, { childList: true }); });
  }

  return { init, setMode, toggleCinema, burst: (d) => fx.burst(d), getMode() { return mode; } };
})();

/* boot after store+player exist (script order: store → player → modeswitch → app) */
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => SWAARA.modeSwitch.init());
else SWAARA.modeSwitch.init();
