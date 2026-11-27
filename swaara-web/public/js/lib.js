/* ══════════════════════════════════════════════════════════════════
   A1 Swaara Web · Core Library — formatting, icons, atoms
   ══════════════════════════════════════════════════════════════════ */
'use strict';

var SWAARA = window.SWAARA = window.SWAARA || {};

SWAARA.fmtTime = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
};
SWAARA.fmtCompact = (n) => {
  n = Number(n) || 0;
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(Math.round(n));
};
SWAARA.fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/* injected SVG icon helpers (24px, stroke style) */
SWAARA.icon = (name, cls = '') => {
  const p = {
    play: '<path d="M8 5.5v13c0 1.55 1.7 2.5 3 1.7l10.2-6.5a2 2 0 0 0 0-3.4L11 3.8a2 2 0 0 0-3 1.7Z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.8" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/><rect x="13.6" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
    check: '<path d="M20 6 9 17l-5-5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    queue: '<path d="M4 6h16M4 11h10M4 16h7" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round"/><circle cx="17.5" cy="16.5" r="2.4" stroke="currentColor" stroke-width="1.6" fill="none"/>',
    heart: '<path d="M19.5 12.6 12 20l-7.5-7.4A5.4 5.4 0 0 1 12 5.9a5.4 5.4 0 0 1 7.5 6.7Z" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14a2 2 0 0 0 2 1.8h6A2 2 0 0 0 17 21l1-14M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    music: '<path d="M9 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm10-3a2.5 2.5 0 1 0-2-2.45M9 14V6l10-2.5V15.5" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M9 6H5.5A1.5 1.5 0 0 0 4 7.5v11A1.5 1.5 0 0 0 5.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    search: '<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" fill="none"/><path d="m20 20-3.8-3.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    clock: '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 7.5V12l3 1.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    share: '<circle cx="6" cy="12" r="2.4" stroke="currentColor" stroke-width="1.7" fill="none"/><circle cx="18" cy="6" r="2.4" stroke="currentColor" stroke-width="1.7" fill="none"/><circle cx="18" cy="18" r="2.4" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="m8.2 10.9 7.6-4.3M8.2 13.1l7.6 4.3" stroke="currentColor" stroke-width="1.7"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
  }[name] || '';
  return `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${p}</svg>`;
};

SWAARA.el = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
SWAARA.burst = (anchor, n = 8) => {
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  const host = document.createElement('div');
  host.className = 'like-burst';
  host.style.left = (r.left + r.width / 2) + 'px';
  host.style.top = (r.top + r.height / 2) + 'px';
  host.innerHTML = Array.from({ length: n }, () => '<i></i>').join('');
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 850);
};

SWAARA.escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
SWAARA.debounce = (fn, wait = 300) => {
  let t = null;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
};
SWAARA.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
SWAARA.hiResArt = (url, w = 544) => {
  // InnerTube thumbnails allow size rewrite via URL suffix
  try {
    if (!url) return '';
    if (/googleusercontent\.com|ytimg\.com|ggpht\.com/.test(url)) {
      return url.replace(/=w\d+-h\d+[\w-]*$/, `=w${w}-h${w}-l90-rj`).replace(/=s\d+$/, `=s${w}`);
    }
    return url;
  } catch { return url; }
};

/* ── Toasts ──────────────────────────────────────────── */
SWAARA.toast = (msg, dot = 'green') => {
  const host = document.getElementById('toastStack');
  const el = SWAARA.el(`<div class="toast"><span class="toast-dot" style="background:${dot === 'red' ? 'var(--red)' : dot === 'cyan' ? 'var(--cyan)' : 'var(--acid)'};box-shadow:0 0 8px currentColor"></span>${SWAARA.escapeHtml(msg)}</div>`);
  host.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(8px)'; }, 2400);
  setTimeout(() => el.remove(), 2800);
};

/* ── Context menu ─────────────────────────────────────── */
let ctxEl = null;
SWAARA.showCtx = (x, y, items) => {
  ctxEl = ctxEl || document.getElementById('ctxMenu');
  ctxEl.innerHTML = items.map((it, i) => `<button class="ctx-item" data-idx="${i}">${SWAARA.icon(it.icon)}${SWAARA.escapeHtml(it.label)}</button>`).join('');
  ctxEl.style.left = Math.min(x, innerWidth - 250) + 'px';
  ctxEl.style.top = Math.min(y, innerHeight - items.length * 42 - 16) + 'px';
  ctxEl.classList.add('open');
  ctxEl.querySelectorAll('.ctx-item').forEach((btn) => btn.addEventListener('click', () => {
    items[Number(btn.dataset.idx)].action();
    SWAARA.hideCtx();
  }));
};
SWAARA.hideCtx = () => { ctxEl && ctxEl.classList.remove('open'); };
document.addEventListener('click', (e) => { if (ctxEl && !ctxEl.contains(e.target)) SWAARA.hideCtx(); });
document.addEventListener('contextmenu', (e) => { if (ctxEl && !ctxEl.contains(e.target)) SWAARA.hideCtx(); });
window.addEventListener('resize', () => { SWAARA.hideCtx(); });

/* ── Track list rendering (shared) ────────────────────── */
SWAARA.renderTrackList = function (tracks, { onPlay, onLike, onCtx } = {}) {
  const list = SWAARA.el('<div class="track-list"></div>');
  const head = SWAARA.el(`<div class="track-list-head"><span>#</span><span></span><span>Title</span><span>Artist</span><span>Plays</span><span style="text-align:right">Dur.</span><span></span></div>`);
  list.appendChild(head);
  tracks.forEach((t, i) => {
    const row = SWAARA.el(`<div class="track-row" style="--i:${i}" role="button" tabindex="0" data-id="${SWAARA.escapeHtml(t.id)}" aria-label="Play ${SWAARA.escapeHtml(t.title)}">
      <div class="track-row-index"><span class="row-num">${i + 1}</span><span class="row-eq"><i></i><i></i><i></i></span></div>
      <img class="track-row-art" src="${SWAARA.escapeHtml(t.art)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />
      <div class="track-row-title-wrap" style="min-width:0">
        <div class="track-row-title">${SWAARA.escapeHtml(t.title)}</div>
        <div class="track-row-artist"><button type="button" data-artist-ids="${SWAARA.escapeHtml((t.artistIds || []).join(','))}">${SWAARA.escapeHtml(t.artist)}</button></div>
      </div>
      <div class="track-row-plays">${t.plays || ''}</div>
      <div class="track-row-dur">${SWAARA.escapeHtml(t.durText || SWAARA.fmtTime(t.dur))}</div>
      <div class="track-row-actions">
        <button class="row-action" data-act="like" aria-label="Like">${SWAARA.icon('heart')}</button>
        <button class="row-action" data-act="queue" aria-label="Add to queue">${SWAARA.icon('plus')}</button>
        <button class="row-action" data-act="more" aria-label="More options"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>
      </div>
    </div>`);
    row.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      onPlay && onPlay(t, i, tracks);
    });
    row.addEventListener('contextmenu', (e) => { e.preventDefault(); onCtx && onCtx(t, e.clientX, e.clientY); });
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); onPlay && onPlay(t, i, tracks); }
    });
    row.querySelector('[data-act="like"]').addEventListener('click', () => onLike && onLike(t, row));
    row.querySelector('[data-act="queue"]').addEventListener('click', () => SWAARA.player.enqueue(t, true));
    row.querySelector('[data-act="more"]').addEventListener('click', (e) => { e.stopPropagation(); onCtx && onCtx(t, e.clientX, e.clientY); });
    row.querySelector('[data-artist-ids]')?.addEventListener('click', (e) => {
      const ids = e.currentTarget.dataset.artistIds;
      if (ids) SWAARA.router.go('detail', { type: 'artist', id: ids.split(',')[0] });
    });
    list.appendChild(row);
  });
  return list;
};

SWAARA.trackRowContextItems = (t, { queueNext = true } = {}) => [
  { label: 'Play next', icon: 'queue', action: () => SWAARA.player.enqueue(t, false) },
  { label: queueNext ? 'Add to queue' : 'Add to queue', icon: 'plus', action: () => SWAARA.player.enqueue(t, true) },
  { label: (SWAARA.store.isLiked(t.id) ? 'Unlike' : 'Like') + ' song', icon: 'heart', action: () => SWAARA.store.toggleLike(t) },
  { label: 'Add to playlist…', icon: 'list', action: () => SWAARA.ui.openAddToPlaylist(t) },
  { label: 'Open artist', icon: 'external', action: () => t.artistIds?.length && SWAARA.router.go('detail', { type: 'artist', id: t.artistIds[0] }) },
  { label: 'Copy video link', icon: 'share', action: () => { navigator.clipboard?.writeText(`https://music.youtube.com/watch?v=${t.id}`); SWAARA.toast('Link copied'); } },
];
