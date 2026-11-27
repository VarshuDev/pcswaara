/**
 * A1 Swaara Desktop — Native Integrations, SMTC, Discord RPC, Mini Player & OTA Updates
 */
(function () {
  'use strict';

  if (!window.electronAPI) {
    return;
  }

  console.log('[Desktop] Electron environment active. Initializing native integrations...');
  document.body.classList.add('is-electron');

  let discordEnabled = true;

  // 1. Windows System Media Transport Controls (SMTC) via MediaSession
  function updateMediaSession(track, isPlaying) {
    if (!('mediaSession' in navigator)) return;

    if (track) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || 'Unknown Title',
        artist: track.artist || 'Unknown Artist',
        album: track.album || 'A1 Swaara',
        artwork: [
          { src: track.art || '/icons/icon-512.png', sizes: '512x512', type: 'image/jpeg' },
          { src: track.art || '/icons/icon-192.png', sizes: '192x192', type: 'image/jpeg' },
        ],
      });
    }

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    navigator.mediaSession.setActionHandler('play', () => {
      if (window.SWAARA && window.SWAARA.player) window.SWAARA.player.togglePlay();
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      if (window.SWAARA && window.SWAARA.player) window.SWAARA.player.togglePlay();
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => {
      if (window.SWAARA && window.SWAARA.player) window.SWAARA.player.prev();
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      if (window.SWAARA && window.SWAARA.player) window.SWAARA.player.next(true);
    });
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime !== undefined && window.SWAARA && window.SWAARA.player) {
        window.SWAARA.player.seekSeconds(details.seekTime);
      }
    });
  }

  // 2. Discord Rich Presence (RPC) updater
  function updateDiscordRPC(track, isPlaying, position = 0) {
    if (!discordEnabled || !window.electronAPI.setDiscordActivity) return;

    if (!track || !isPlaying) {
      if (!isPlaying && track) {
        window.electronAPI.setDiscordActivity({
          details: track.title,
          state: `by ${track.artist}`,
          assets: {
            large_image: track.art || 'https://raw.githubusercontent.com/VarshuDev/pcswaara/main/electron/assets/icon.png',
            large_text: 'A1 Swaara · Sovereign Music',
            small_image: 'pause',
            small_text: 'Paused',
          },
          instance: true,
        });
      } else {
        window.electronAPI.clearDiscordActivity();
      }
      return;
    }

    const dur = track.dur || 180;
    const now = Math.floor(Date.now() / 1000);
    const start = now - Math.floor(position);
    const end = start + Math.floor(dur);

    window.electronAPI.setDiscordActivity({
      details: track.title,
      state: `by ${track.artist}`,
      timestamps: {
        start,
        end,
      },
      assets: {
        large_image: track.art || 'https://raw.githubusercontent.com/VarshuDev/pcswaara/main/electron/assets/icon.png',
        large_text: 'A1 Swaara · Sovereign Music',
        small_image: 'play',
        small_text: 'Playing',
      },
      instance: true,
    });
  }

  function formatTime(sec) {
    if (!sec || isNaN(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  // 3. Listen to Track Changes & Playback States from SWAARA Player
  document.addEventListener('swaara:trackchange', (e) => {
    const track = e.detail;
    updateMediaSession(track, true);
    updateDiscordRPC(track, true, 0);
    window.electronAPI.setPlaybackState(true);
    syncMiniPlayer(track, true, 0, track?.dur || 0);
  });

  document.addEventListener('swaara:tick', (e) => {
    const { position, duration, playing } = e.detail;
    const player = window.SWAARA?.player;
    const track = player?.current;

    // Periodic sync for taskbar & discord & mini player
    window.electronAPI.setPlaybackState(Boolean(playing));
    updateMediaSession(track, Boolean(playing));
    syncMiniPlayer(track, Boolean(playing), position, duration);
  });

  // 4. Global Shortcuts & Media Keys listener
  if (typeof window.electronAPI.onMediaCommand === 'function') {
    window.electronAPI.onMediaCommand((cmd) => {
      const p = window.SWAARA?.player;
      if (!p) return;

      if (cmd === 'play-pause') {
        p.togglePlay();
      } else if (cmd === 'next') {
        p.next(true);
      } else if (cmd === 'prev') {
        p.prev();
      } else if (cmd === 'vol-up') {
        p.setVolume(Math.min(100, p.volume + 5));
        if (window.SWAARA.toast) window.SWAARA.toast(`Volume: ${p.volume}%`, 'cyan');
      } else if (cmd === 'vol-down') {
        p.setVolume(Math.max(0, p.volume - 5));
        if (window.SWAARA.toast) window.SWAARA.toast(`Volume: ${p.volume}%`, 'cyan');
      }
    });
  }

  // 5. Mini Player Handling
  window.electronAPI.onMiniPlayerChanged((isMini) => {
    document.body.classList.toggle('is-mini-player', Boolean(isMini));
    document.querySelectorAll('.mini-player-toggle-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Boolean(isMini));
      btn.setAttribute('title', isMini ? 'Restore Full App' : 'Mini Player (Ctrl+Alt+M)');
    });
    if (isMini) {
      syncMiniPlayer();
    }
  });

  // Keyboard shortcut inside webview for quick toggle
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'm' || e.key === 'M') && (e.altKey || e.shiftKey)) {
      e.preventDefault();
      window.electronAPI.toggleMiniPlayer();
    }
  });

  // 6. Floating OTA Banner
  let floatingBanner = null;
  function createFloatingBanner() {
    if (floatingBanner) return floatingBanner;
    const banner = document.createElement('div');
    banner.id = 'desktopOtaBanner';
    banner.style.cssText = `
      position: fixed;
      bottom: 84px;
      right: 24px;
      z-index: 9999;
      background: #18181C;
      border: 1px solid rgba(250, 36, 60, 0.4);
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.6), 0 0 20px rgba(250, 36, 60, 0.25);
      border-radius: 14px;
      padding: 14px 18px;
      display: none;
      flex-direction: column;
      gap: 10px;
      width: 320px;
      color: #F5F5F7;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      animation: otaSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1);
    `;

    banner.innerHTML = `
      <style>
        @keyframes otaSlideUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
      </style>
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#FA243C;box-shadow:0 0 8px #FA243C;"></span>
          <strong id="bannerTitle" style="font-size:13px;letter-spacing:-0.01em;">Swaara Update</strong>
        </div>
        <button id="bannerCloseBtn" style="background:none;border:none;color:rgba(255,255,255,0.4);cursor:pointer;font-size:16px;line-height:1;padding:2px 4px;">&times;</button>
      </div>
      <div id="bannerText" style="font-size:12px;color:rgba(235,235,245,0.8);line-height:1.4;">Checking for updates...</div>
      <div id="bannerProgressWrap" style="display:none;width:100%;height:5px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden;">
        <div id="bannerProgressBar" style="width:0%;height:100%;background:#FA243C;transition:width 0.2s ease;"></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px;">
        <button id="bannerActionBtn" style="background:#FA243C;color:#fff;border:none;border-radius:8px;padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer;">Download</button>
      </div>
    `;

    document.body.appendChild(banner);
    floatingBanner = banner;

    banner.querySelector('#bannerCloseBtn').onclick = () => {
      banner.style.display = 'none';
    };

    return banner;
  }

  function updateUiFromStatus(statusObj) {
    const banner = createFloatingBanner();
    const bannerTitle = banner.querySelector('#bannerTitle');
    const bannerText = banner.querySelector('#bannerText');
    const bannerProgressWrap = banner.querySelector('#bannerProgressWrap');
    const bannerProgressBar = banner.querySelector('#bannerProgressBar');
    const bannerActionBtn = banner.querySelector('#bannerActionBtn');

    const otaCurrentVer = document.getElementById('otaCurrentVer');
    const otaStatusBadge = document.getElementById('otaStatusBadge');
    const otaActionBox = document.getElementById('otaActionBox');
    const otaActionText = document.getElementById('otaActionText');
    const otaActionBtn = document.getElementById('otaActionBtn');
    const otaProgressWrapper = document.getElementById('otaProgressWrapper');
    const otaProgressBar = document.getElementById('otaProgressBar');
    const otaProgressDetails = document.getElementById('otaProgressDetails');

    if (otaCurrentVer && statusObj.currentVersion) {
      otaCurrentVer.textContent = `v${statusObj.currentVersion}`;
    }

    const { status, message, info, progress, error } = statusObj;

    if (status === 'checking') {
      if (otaStatusBadge) {
        otaStatusBadge.textContent = 'Checking...';
        otaStatusBadge.style.background = 'rgba(255,255,255,0.1)';
      }
    } else if (status === 'available') {
      const ver = info?.version || 'new';
      if (otaStatusBadge) {
        otaStatusBadge.textContent = `v${ver} available`;
        otaStatusBadge.style.background = '#FA243C';
      }
      if (otaActionBox) {
        otaActionBox.style.display = 'block';
        otaActionText.textContent = `New release v${ver} available!`;
        otaActionBtn.textContent = 'Download Update';
        otaActionBtn.onclick = () => window.electronAPI.downloadUpdate();
        if (otaProgressWrapper) otaProgressWrapper.style.display = 'none';
      }

      bannerTitle.textContent = `Update v${ver} Ready`;
      bannerText.textContent = `A new version of A1 Swaara is available for download.`;
      bannerProgressWrap.style.display = 'none';
      bannerActionBtn.style.display = 'inline-block';
      bannerActionBtn.textContent = 'Download Now';
      bannerActionBtn.onclick = () => {
        window.electronAPI.downloadUpdate();
        bannerText.textContent = 'Starting download...';
        bannerActionBtn.style.display = 'none';
      };
      banner.style.display = 'flex';
    } else if (status === 'not-available') {
      if (otaStatusBadge) {
        otaStatusBadge.textContent = 'Up to date';
        otaStatusBadge.style.background = 'rgba(52, 199, 89, 0.25)';
        otaStatusBadge.style.color = '#34C759';
      }
      if (otaActionBox) otaActionBox.style.display = 'none';
      banner.style.display = 'none';
    } else if (status === 'downloading') {
      const pct = progress?.percent || 0;
      const speed = progress?.speedMB || '0';
      const transferred = progress?.transferredMB || '0';
      const total = progress?.totalMB || '0';

      if (otaStatusBadge) {
        otaStatusBadge.textContent = `Downloading ${pct}%`;
        otaStatusBadge.style.background = 'rgba(250, 36, 60, 0.3)';
        otaStatusBadge.style.color = '#fff';
      }

      if (otaActionBox) {
        otaActionBox.style.display = 'block';
        otaActionText.textContent = `Downloading update... (${pct}%)`;
        otaActionBtn.style.display = 'none';
        if (otaProgressWrapper) {
          otaProgressWrapper.style.display = 'block';
          otaProgressBar.style.width = `${pct}%`;
          otaProgressDetails.innerHTML = `<span>${pct}% (${speed} MB/s)</span><span>${transferred} / ${total} MB</span>`;
        }
      }

      banner.style.display = 'flex';
      bannerTitle.textContent = `Downloading Update`;
      bannerText.textContent = `${pct}% complete (${speed} MB/s) — ${transferred} of ${total} MB`;
      bannerProgressWrap.style.display = 'block';
      bannerProgressBar.style.width = `${pct}%`;
      bannerActionBtn.style.display = 'none';
    } else if (status === 'downloaded') {
      const ver = info?.version || '';
      if (otaStatusBadge) {
        otaStatusBadge.textContent = 'Ready to Install';
        otaStatusBadge.style.background = '#34C759';
        otaStatusBadge.style.color = '#fff';
      }

      if (otaActionBox) {
        otaActionBox.style.display = 'block';
        otaActionText.textContent = `Update v${ver} downloaded and verified!`;
        otaActionBtn.style.display = 'inline-block';
        otaActionBtn.textContent = 'Restart & Install';
        otaActionBtn.onclick = () => window.electronAPI.quitAndInstall();
        if (otaProgressWrapper) otaProgressWrapper.style.display = 'none';
      }

      banner.style.display = 'flex';
      bannerTitle.textContent = `Update Ready!`;
      bannerText.textContent = `Version v${ver} has been downloaded. Restart Swaara to apply it instantly.`;
      bannerProgressWrap.style.display = 'none';
      bannerActionBtn.style.display = 'inline-block';
      bannerActionBtn.textContent = 'Restart & Install Now';
      bannerActionBtn.onclick = () => window.electronAPI.quitAndInstall();
    } else if (status === 'error') {
      if (otaStatusBadge) {
        otaStatusBadge.textContent = 'Check Failed';
        otaStatusBadge.style.background = 'rgba(255, 69, 58, 0.2)';
        otaStatusBadge.style.color = '#FF453A';
      }
      console.warn('[Desktop OTA] Error:', error || message);
    }
  }

  // 7. Inject Mini-Player UI Overlay into the Page
  function syncMiniPlayer(track, isPlaying, position, duration) {
    const overlay = document.getElementById('miniPlayerOverlay');
    if (!overlay) return;

    const p = window.SWAARA?.player;
    const curTrack = track || p?.current;
    const playing = isPlaying !== undefined ? isPlaying : Boolean(p?.playing);
    const pos = position !== undefined ? position : (p?.position || 0);
    const dur = duration !== undefined ? duration : (p?.duration || curTrack?.dur || 0);

    const art = overlay.querySelector('#miniArt');
    const title = overlay.querySelector('#miniTitle');
    const artist = overlay.querySelector('#miniArtist');
    const timeEl = overlay.querySelector('#miniTime');
    const playBtn = overlay.querySelector('#miniPlayBtn');
    const fill = overlay.querySelector('#miniSeekbarFill');

    if (art && curTrack?.art) art.src = curTrack.art;
    if (title && curTrack?.title) title.textContent = curTrack.title;
    if (artist && curTrack?.artist) artist.textContent = curTrack.artist;

    if (playBtn) {
      playBtn.innerHTML = playing
        ? '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>';
    }

    if (timeEl) {
      timeEl.textContent = `${formatTime(pos)} / ${formatTime(dur)}`;
    }

    if (fill && dur > 0) {
      const pct = Math.min(100, Math.max(0, (pos / dur) * 100));
      fill.style.width = `${pct}%`;
    }
  }

  function injectMiniPlayerDOM() {
    if (document.getElementById('miniPlayerOverlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'miniPlayerOverlay';
    overlay.className = 'mini-player-overlay';
    overlay.innerHTML = `
      <div class="mini-topbar">
        <div class="mini-logo-tag">
          <span class="mini-logo-dot"></span>
          <span>A1 Swaara · Mini Player</span>
        </div>
      </div>
      <div class="mini-body">
        <div class="mini-content">
          <div class="mini-art-wrap" id="miniArtWrap" title="Click to Restore Full Window">
            <img class="mini-art" id="miniArt" src="/icons/icon-192.png" alt="Cover" />
          </div>
          <div class="mini-info">
            <div class="mini-title" id="miniTitle">A1 Swaara</div>
            <div class="mini-artist" id="miniArtist">Sovereign Music</div>
            <div class="mini-time" id="miniTime">0:00 / 0:00</div>
          </div>
          <div class="mini-controls">
            <button class="mini-btn" id="miniPrevBtn" title="Previous Track"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/></svg></button>
            <button class="mini-btn mini-btn-play" id="miniPlayBtn" title="Play / Pause"><svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg></button>
            <button class="mini-btn" id="miniNextBtn" title="Next Track"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg></button>
            <button class="mini-btn" id="miniMuteBtn" title="Mute / Unmute"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 9.5a4 4 0 0 1 0 5M19 7a7.5 7.5 0 0 1 0 10"/></svg></button>
            <button class="mini-btn" id="miniRestoreBtn" title="Restore Full Window"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/><polyline points="9 21 3 21 3 15"/><line x1="14" y1="10" x2="3" y2="21"/></svg></button>
          </div>
        </div>
        <div class="mini-progress-row">
          <div class="mini-seekbar" id="miniSeekbar" role="slider" title="Seek">
            <div class="mini-seekbar-fill" id="miniSeekbarFill"></div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector('#miniPlayBtn').onclick = () => window.SWAARA?.player?.togglePlay?.();
    overlay.querySelector('#miniNextBtn').onclick = () => window.SWAARA?.player?.next?.(true);
    overlay.querySelector('#miniPrevBtn').onclick = () => window.SWAARA?.player?.prev?.();
    overlay.querySelector('#miniRestoreBtn').onclick = () => window.electronAPI.toggleMiniPlayer();
    overlay.querySelector('#miniArtWrap').onclick = () => window.electronAPI.toggleMiniPlayer();

    overlay.querySelector('#miniMuteBtn').onclick = () => {
      const p = window.SWAARA?.player;
      if (!p) return;
      if (p.volume > 0) {
        p._savedVol = p.volume;
        p.setVolume(0);
      } else {
        p.setVolume(p._savedVol || 80);
      }
    };

    const seekbar = overlay.querySelector('#miniSeekbar');
    seekbar.onclick = (e) => {
      const p = window.SWAARA?.player;
      if (!p || !p.duration) return;
      const rect = seekbar.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      p.seekSeconds(pct * p.duration);
    };

    // Initial sync
    syncMiniPlayer();
  }

  // 8. Setup UI Once DOM is Ready
  async function initDesktop() {
    injectMiniPlayerDOM();

    // 1. Insert Mini Player button into .pb-right (bottom player bar)
    const pbRight = document.querySelector('.pb-right');
    if (pbRight && !document.getElementById('miniPlayerPbBtn')) {
      const pbBtn = document.createElement('button');
      pbBtn.id = 'miniPlayerPbBtn';
      pbBtn.className = 'icon-btn pb-icon pb-music-only mini-player-toggle-btn';
      pbBtn.title = 'Mini Player (Ctrl+Alt+M)';
      pbBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="11" y="11" width="8" height="8" rx="1"/></svg>`;
      pbBtn.onclick = () => window.electronAPI.toggleMiniPlayer();
      const volWrap = pbRight.querySelector('.pb-volume');
      if (volWrap) {
        pbRight.insertBefore(pbBtn, volWrap);
      } else {
        pbRight.appendChild(pbBtn);
      }
    }

    // 2. Insert Mini Player button into .topbar (next to historyBtn)
    const historyBtn = document.getElementById('historyBtn');
    if (historyBtn && !document.getElementById('miniPlayerToggleBtn')) {
      const topBtn = document.createElement('button');
      topBtn.id = 'miniPlayerToggleBtn';
      topBtn.className = 'icon-btn topbar-btn mini-player-toggle-btn';
      topBtn.title = 'Mini Player Mode (Ctrl+Alt+M)';
      topBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="11" y="11" width="8" height="8" rx="1"/></svg>`;
      topBtn.onclick = () => window.electronAPI.toggleMiniPlayer();
      historyBtn.parentNode.insertBefore(topBtn, historyBtn.nextSibling);
    }

    // 3. Insert Mini Player button into Fullscreen Now Playing overlay actions
    const npActions = document.querySelector('.np-overlay-likes');
    if (npActions && !document.getElementById('npMiniPlayerBtn')) {
      const npMiniBtn = document.createElement('button');
      npMiniBtn.id = 'npMiniPlayerBtn';
      npMiniBtn.className = 'btn-ghost mini-player-toggle-btn';
      npMiniBtn.innerHTML = `<svg style="width:16px;height:16px;margin-right:6px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="11" y="11" width="8" height="8" rx="1"/></svg>Mini Player`;
      npMiniBtn.onclick = () => {
        window.SWAARA?.ui?.closeNowPlaying?.();
        window.electronAPI.toggleMiniPlayer();
      };
      npActions.appendChild(npMiniBtn);
    }

    const otaGroup = document.getElementById('otaSettingsGroup');
    if (otaGroup) {
      otaGroup.style.display = 'block';
    }

    // Load initial config from main process
    try {
      const cfg = await window.electronAPI.getUpdateConfig();
      const otaCurrentVer = document.getElementById('otaCurrentVer');
      const otaProviderLabel = document.getElementById('otaProviderLabel');
      const otaFeedInput = document.getElementById('otaFeedInput');

      if (otaCurrentVer && cfg.currentVersion) {
        otaCurrentVer.textContent = `v${cfg.currentVersion}`;
      }

      if (otaProviderLabel) {
        if (cfg.selfHostedUrl) {
          otaProviderLabel.textContent = `Self-Hosted Server (${cfg.selfHostedUrl})`;
        } else {
          otaProviderLabel.textContent = `GitHub Releases (${cfg.owner}/${cfg.repo})`;
        }
      }

      if (otaFeedInput && cfg.selfHostedUrl) {
        otaFeedInput.value = cfg.selfHostedUrl;
      }

      const lastStatus = await window.electronAPI.getUpdateStatus();
      if (lastStatus && lastStatus.status !== 'idle') {
        updateUiFromStatus(lastStatus);
      }
    } catch (e) {
      console.warn('[Desktop OTA] Config fetch note:', e.message);
    }

    // Check button click
    const otaCheckBtn = document.getElementById('otaCheckBtn');
    if (otaCheckBtn) {
      otaCheckBtn.onclick = async () => {
        otaCheckBtn.disabled = true;
        otaCheckBtn.textContent = 'Checking...';
        try {
          await window.electronAPI.checkForUpdates();
        } catch (err) {
          console.warn('[Desktop OTA] Check error:', err);
        } finally {
          setTimeout(() => {
            otaCheckBtn.disabled = false;
            otaCheckBtn.textContent = 'Check for updates';
          }, 3000);
        }
      };
    }

    // Save custom feed URL button click
    const otaSaveFeedBtn = document.getElementById('otaSaveFeedBtn');
    const otaFeedInput = document.getElementById('otaFeedInput');
    const otaProviderLabel = document.getElementById('otaProviderLabel');

    if (otaSaveFeedBtn && otaFeedInput) {
      otaSaveFeedBtn.onclick = async () => {
        const val = otaFeedInput.value.trim();
        const res = await window.electronAPI.saveUpdateConfig({ selfHostedUrl: val });
        if (res && res.ok) {
          if (val) {
            otaProviderLabel.textContent = `Self-Hosted Server (${val})`;
          } else {
            otaProviderLabel.textContent = `GitHub Releases (${res.config.owner}/${res.config.repo})`;
          }
          if (window.SWAARA && window.SWAARA.toast) {
            window.SWAARA.toast(val ? 'Saved self-hosted OTA URL' : 'Reverted to GitHub Releases', 'success');
          }
        }
      };
    }

    // Setup Discord RPC & Close to Tray switches in Settings
    const discordToggle = document.getElementById('discordRpcToggle');
    if (discordToggle) {
      discordToggle.onclick = () => {
        discordEnabled = !discordEnabled;
        discordToggle.setAttribute('aria-checked', String(discordEnabled));
        discordToggle.classList.toggle('is-on', discordEnabled);
        window.electronAPI.setDiscordEnabled(discordEnabled);
        if (window.SWAARA?.toast) {
          window.SWAARA.toast(discordEnabled ? 'Discord RPC On' : 'Discord RPC Off', 'cyan');
        }
      };
    }

    const closeToTrayToggle = document.getElementById('closeToTrayToggle');
    if (closeToTrayToggle) {
      closeToTrayToggle.onclick = () => {
        const on = closeToTrayToggle.getAttribute('aria-checked') !== 'true';
        closeToTrayToggle.setAttribute('aria-checked', String(on));
        closeToTrayToggle.classList.toggle('is-on', on);
        window.electronAPI.setCloseToTray(on);
        if (window.SWAARA?.toast) {
          window.SWAARA.toast(on ? 'Minimize to tray on close enabled' : 'Quit on close enabled', 'cyan');
        }
      };
    }

    // OTA Simulation button for testing without real release
    const simulateOtaBtn = document.getElementById('simulateOtaBtn');
    if (simulateOtaBtn) {
      simulateOtaBtn.onclick = () => {
        simulateOtaBtn.disabled = true;
        updateUiFromStatus({
          status: 'available',
          info: { version: '1.0.1', releaseDate: new Date().toISOString() },
        });

        setTimeout(() => {
          let p = 0;
          const intv = setInterval(() => {
            p += 15;
            if (p >= 100) {
              clearInterval(intv);
              updateUiFromStatus({
                status: 'downloaded',
                info: { version: '1.0.1' },
              });
              simulateOtaBtn.disabled = false;
            } else {
              updateUiFromStatus({
                status: 'downloading',
                progress: {
                  percent: p,
                  speedMB: '4.8',
                  transferredMB: ((p / 100) * 82.9).toFixed(1),
                  totalMB: '82.9',
                },
              });
            }
          }, 400);
        }, 1500);
      };
    }

    // Subscribe to ongoing updater status events
    window.electronAPI.onUpdateStatus((statusObj) => {
      updateUiFromStatus(statusObj);
    });
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initDesktop);
  } else {
    initDesktop();
  }
})();
