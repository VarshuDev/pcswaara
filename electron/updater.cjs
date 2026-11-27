/**
 * Over-The-Air (OTA) Update Manager for A1 Swaara
 * Supports both GitHub Releases and Custom Self-Hosted Update Servers
 */
const { app, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('node:fs');
const path = require('node:path');

const CONFIG_FILE = path.join(app.getPath('userData'), 'ota-config.json');

const DEFAULT_CONFIG = {
  provider: 'github', // 'github' | 'generic'
  owner: 'VarshuDev',
  repo: 'pcswaara',
  selfHostedUrl: process.env.OTA_UPDATE_URL || '',
  autoDownload: false,
  checkOnStartup: true,
};

let currentConfig = { ...DEFAULT_CONFIG };
let targetWindow = null;
let lastStatus = { status: 'idle', currentVersion: app.getVersion() };

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      currentConfig = { ...DEFAULT_CONFIG, ...data };
    }
  } catch (err) {
    console.warn('[OTA] Failed to load ota-config.json, using defaults:', err.message);
  }
}

function saveConfig(updates = {}) {
  try {
    currentConfig = { ...currentConfig, ...updates };
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(currentConfig, null, 2), 'utf-8');
    applyFeedUrl();
    return { ok: true, config: getPublicConfig() };
  } catch (err) {
    console.error('[OTA] Failed to save ota-config.json:', err);
    return { ok: false, error: err.message };
  }
}

function getPublicConfig() {
  return {
    ...currentConfig,
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
  };
}

function applyFeedUrl() {
  const url = (currentConfig.selfHostedUrl || '').trim();
  if (url) {
    console.log('[OTA] Setting feed URL to Self-Hosted Generic Server:', url);
    autoUpdater.setFeedURL({
      provider: 'generic',
      url,
    });
  } else {
    console.log(`[OTA] Setting feed URL to GitHub: ${currentConfig.owner}/${currentConfig.repo}`);
    autoUpdater.setFeedURL({
      provider: 'github',
      owner: currentConfig.owner,
      repo: currentConfig.repo,
    });
  }
}

function notifyRenderer(statusPayload) {
  lastStatus = {
    ...statusPayload,
    currentVersion: app.getVersion(),
    config: getPublicConfig(),
  };

  if (targetWindow && !targetWindow.isDestroyed()) {
    targetWindow.webContents.send('updater:status', lastStatus);
  }
}

function setupUpdater(mainWindow) {
  targetWindow = mainWindow;
  loadConfig();

  // Configure autoUpdater settings
  autoUpdater.autoDownload = currentConfig.autoDownload;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  // Silence logger in development, keep informational in production
  autoUpdater.logger = console;

  applyFeedUrl();

  // Events from electron-updater
  autoUpdater.on('checking-for-update', () => {
    console.log('[OTA] Checking for updates...');
    notifyRenderer({ status: 'checking', message: 'Checking for updates...' });
  });

  autoUpdater.on('update-available', (info) => {
    console.log('[OTA] Update available:', info.version);
    notifyRenderer({
      status: 'available',
      message: `Update v${info.version} is available.`,
      info: {
        version: info.version,
        releaseDate: info.releaseDate,
        releaseNotes: info.releaseNotes || 'Bug fixes and performance improvements.',
      },
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    console.log('[OTA] App is up to date.');
    notifyRenderer({
      status: 'not-available',
      message: 'You are running the latest version.',
      info: { version: info?.version || app.getVersion() },
    });
  });

  autoUpdater.on('error', (err) => {
    console.error('[OTA] Update error:', err?.message || err);
    notifyRenderer({
      status: 'error',
      message: err?.message || 'Error occurred while checking for updates.',
      error: String(err?.message || err),
    });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    const percent = Math.round(progressObj.percent || 0);
    const speedMB = (progressObj.bytesPerSecond / (1024 * 1024)).toFixed(2);
    const transferredMB = (progressObj.transferred / (1024 * 1024)).toFixed(1);
    const totalMB = (progressObj.total / (1024 * 1024)).toFixed(1);

    notifyRenderer({
      status: 'downloading',
      message: `Downloading update: ${percent}% (${transferredMB} / ${totalMB} MB @ ${speedMB} MB/s)`,
      progress: {
        percent,
        bytesPerSecond: progressObj.bytesPerSecond,
        transferred: progressObj.transferred,
        total: progressObj.total,
        speedMB,
        transferredMB,
        totalMB,
      },
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    console.log('[OTA] Update downloaded successfully:', info.version);
    notifyRenderer({
      status: 'downloaded',
      message: `Update v${info.version} ready to install.`,
      info: {
        version: info.version,
        releaseNotes: info.releaseNotes,
      },
    });
  });

  // Register IPC handlers
  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged && !process.env.TEST_UPDATER) {
      console.log('[OTA] App is in development mode (skipped actual check)');
      const simulated = {
        status: 'not-available',
        message: 'Dev mode: OTA updates operate in packaged production installer.',
        info: { version: app.getVersion() },
      };
      notifyRenderer(simulated);
      return simulated;
    }

    try {
      applyFeedUrl();
      const result = await autoUpdater.checkForUpdates();
      return { ok: true, updateInfo: result?.updateInfo };
    } catch (err) {
      console.error('[OTA] Manual check failed:', err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('updater:download', async () => {
    try {
      console.log('[OTA] Starting download of available update...');
      notifyRenderer({ status: 'downloading', message: 'Starting download...' });
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      console.error('[OTA] Download failed:', err);
      notifyRenderer({ status: 'error', error: err.message });
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('updater:install', () => {
    console.log('[OTA] Quitting app and installing downloaded update...');
    // isSilent: false, isForceRunAfter: true
    setImmediate(() => {
      autoUpdater.quitAndInstall(false, true);
    });
    return { ok: true };
  });

  ipcMain.handle('updater:get-config', () => {
    return getPublicConfig();
  });

  ipcMain.handle('updater:save-config', (_event, updates) => {
    return saveConfig(updates);
  });

  ipcMain.handle('updater:get-status', () => {
    return lastStatus;
  });

  // Auto-check on startup if enabled and packaged
  if (currentConfig.checkOnStartup && (app.isPackaged || process.env.TEST_UPDATER)) {
    setTimeout(() => {
      console.log('[OTA] Performing initial startup update check...');
      autoUpdater.checkForUpdates().catch((e) => console.warn('[OTA] Startup check note:', e.message));
    }, 8000); // Wait 8s after launch so app UI boots smoothly first
  }
}

module.exports = {
  setupUpdater,
  getPublicConfig,
  saveConfig,
};
