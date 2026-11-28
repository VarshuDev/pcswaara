/**
 * A1 Swaara — Desktop Electron Main Process
 * PC Music Player with native media keys, taskbar controls, tray, Discord RPC, and OTA updates
 */
const { app, BrowserWindow, Menu, Tray, session, shell, globalShortcut, ipcMain, nativeImage } = require('electron');
const path = require('node:path');
const { setupUpdater } = require('./updater.cjs');
const { DiscordRPC } = require('./discord.cjs');

// Enforce single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

// Optimization flags
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-site-isolation-trials');

let mainWindow = null;
let tray = null;
let serverInstance = null;
let closeToTrayEnabled = true;
let isMiniPlayer = false;
let wasMaximizedBeforeMini = false;
let savedBoundsBeforeMini = null;

const ASSETS_DIR = path.join(__dirname, 'assets');
const ICON_ICO = path.join(ASSETS_DIR, 'icon.ico');
const ICON_PNG = path.join(ASSETS_DIR, 'icon.png');
const THUMBAR_DIR = path.join(ASSETS_DIR, 'thumbar');

const thumbarIcons = {
  play: nativeImage.createFromPath(path.join(THUMBAR_DIR, 'play.png')),
  pause: nativeImage.createFromPath(path.join(THUMBAR_DIR, 'pause.png')),
  next: nativeImage.createFromPath(path.join(THUMBAR_DIR, 'next.png')),
  prev: nativeImage.createFromPath(path.join(THUMBAR_DIR, 'prev.png')),
};

const discordRpc = new DiscordRPC();

async function createMainWindow(serverUrl) {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1040,
    minHeight: 640,
    title: 'A1 Swaara',
    backgroundColor: '#101012',
    icon: process.platform === 'win32' ? ICON_ICO : ICON_PNG,
    autoHideMenuBar: true,
    show: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#101012',
      symbolColor: '#F5F5F7',
      height: 38,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      sandbox: false,
    },
  });

  // Clean Electron and app tokens from User-Agent for standard Chrome compatibility
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*', '*://*.googlevideo.com/*'] },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      let ua = headers['User-Agent'] || '';
      if (ua.includes('Electron') || ua.includes('a1-swaara')) {
        ua = ua.replace(/\sElectron\/[0-9.]+/g, '').replace(/\sa1-swaara\/[0-9.]+/g, '');
        headers['User-Agent'] = ua;
      }
      callback({ cancel: false, requestHeaders: headers });
    }
  );

  // Remove restrictive X-Frame-Options and frame-ancestors for iframe playback
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*', '*://*.googlevideo.com/*'] },
    (details, callback) => {
      const responseHeaders = { ...details.responseHeaders };
      delete responseHeaders['x-frame-options'];
      delete responseHeaders['X-Frame-Options'];
      if (responseHeaders['content-security-policy']) {
        responseHeaders['content-security-policy'] = responseHeaders['content-security-policy'].map((csp) =>
          csp.replace(/frame-ancestors[^;]+;?/gi, '')
        );
      }
      callback({ cancel: false, responseHeaders });
    }
  );

  // Intercept external links and open in default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      if (!url.includes('localhost') && !url.includes('127.0.0.1')) {
        shell.openExternal(url);
        return { action: 'deny' };
      }
    }
    return { action: 'allow' };
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
    updateThumbarButtons(false);
  });

  // Close to Tray behavior
  mainWindow.on('close', (event) => {
    if (!app.isQuitting && closeToTrayEnabled) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  // Load the local sovereign web app
  console.log(`[A1 Swaara] Loading URL: ${serverUrl}`);
  await mainWindow.loadURL(serverUrl);

  // Initialize OTA updater
  setupUpdater(mainWindow);

  // Setup system tray
  setupTray();

  // Register Global Shortcuts & Media Keys
  registerShortcuts();
}

function updateThumbarButtons(isPlaying) {
  if (!mainWindow || process.platform !== 'win32' || isMiniPlayer) return;
  try {
    mainWindow.setThumbarButtons([
      {
        tooltip: 'Previous Track',
        icon: thumbarIcons.prev,
        click: () => sendMediaCommand('prev'),
      },
      {
        tooltip: isPlaying ? 'Pause' : 'Play',
        icon: isPlaying ? thumbarIcons.pause : thumbarIcons.play,
        click: () => sendMediaCommand('play-pause'),
      },
      {
        tooltip: 'Next Track',
        icon: thumbarIcons.next,
        click: () => sendMediaCommand('next'),
      },
    ]);
  } catch (e) {
    console.warn('[Thumbar] Update note:', e.message);
  }
}

function setupTray() {
  if (tray) return;
  try {
    const trayIcon = process.platform === 'win32' ? ICON_ICO : ICON_PNG;
    tray = new Tray(trayIcon);
    tray.setToolTip('A1 Swaara — Sovereign Music');

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Show A1 Swaara',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        label: isMiniPlayer ? 'Exit Mini Player' : 'Mini Player Mode',
        type: 'checkbox',
        checked: isMiniPlayer,
        click: () => {
          toggleMiniPlayer();
        },
      },
      { type: 'separator' },
      {
        label: 'Play / Pause',
        click: () => sendMediaCommand('play-pause'),
      },
      {
        label: 'Next Track',
        click: () => sendMediaCommand('next'),
      },
      {
        label: 'Previous Track',
        click: () => sendMediaCommand('prev'),
      },
      { type: 'separator' },
      {
        label: 'Check for Updates...',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
            mainWindow.webContents.send('updater:status', { status: 'checking', message: 'Checking for updates...' });
          }
          const { autoUpdater } = require('electron-updater');
          autoUpdater.checkForUpdates().catch(() => {});
        },
      },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          app.isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => {
      if (mainWindow) {
        if (mainWindow.isVisible()) {
          mainWindow.focus();
        } else {
          mainWindow.show();
        }
      }
    });
  } catch (err) {
    console.warn('[A1 Swaara] Tray initialization note:', err.message);
  }
}

function sendMediaCommand(cmd) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('media:command', cmd);
  }
}

function registerShortcuts() {
  try {
    // Hardware Media Keys
    globalShortcut.register('MediaPlayPause', () => sendMediaCommand('play-pause'));
    globalShortcut.register('MediaNextTrack', () => sendMediaCommand('next'));
    globalShortcut.register('MediaPreviousTrack', () => sendMediaCommand('prev'));

    // Global Hotkeys (works even when in other apps or games)
    globalShortcut.register('CommandOrControl+Alt+Space', () => sendMediaCommand('play-pause'));
    globalShortcut.register('CommandOrControl+Alt+Right', () => sendMediaCommand('next'));
    globalShortcut.register('CommandOrControl+Alt+Left', () => sendMediaCommand('prev'));
    globalShortcut.register('CommandOrControl+Alt+Up', () => sendMediaCommand('vol-up'));
    globalShortcut.register('CommandOrControl+Alt+Down', () => sendMediaCommand('vol-down'));
    globalShortcut.register('CommandOrControl+Alt+M', () => toggleMiniPlayer());
    globalShortcut.register('CommandOrControl+Shift+M', () => toggleMiniPlayer());
  } catch (e) {
    console.warn('[A1 Swaara] Global shortcuts note:', e.message);
  }
}

function toggleMiniPlayer() {
  if (!mainWindow) return false;
  isMiniPlayer = !isMiniPlayer;

  if (isMiniPlayer) {
    wasMaximizedBeforeMini = mainWindow.isMaximized();
    if (wasMaximizedBeforeMini) {
      mainWindow.unmaximize();
    }
    savedBoundsBeforeMini = mainWindow.getBounds();
    mainWindow.setAlwaysOnTop(true, 'floating');
    mainWindow.setMinimumSize(360, 160);
    mainWindow.setSize(420, 180);
    mainWindow.setResizable(false);
  } else {
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setResizable(true);
    mainWindow.setMinimumSize(1040, 640);
    if (wasMaximizedBeforeMini) {
      mainWindow.maximize();
    } else if (savedBoundsBeforeMini) {
      mainWindow.setBounds(savedBoundsBeforeMini);
    } else {
      mainWindow.setSize(1360, 860);
    }
  }

  mainWindow.webContents.send('app:mini-player-changed', isMiniPlayer);
  if (tray) {
    tray.destroy();
    tray = null;
    setupTray();
  }
  return isMiniPlayer;
}

// Window Management IPC Handlers
ipcMain.handle('app:get-version', () => app.getVersion());
ipcMain.handle('app:is-packaged', () => app.isPackaged);

ipcMain.handle('window:minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle('window:maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.handle('window:close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle('window:is-maximized', () => {
  return mainWindow ? mainWindow.isMaximized() : false;
});

ipcMain.handle('window:toggle-mini-player', () => {
  return toggleMiniPlayer();
});

ipcMain.handle('app:set-close-to-tray', (_event, enabled) => {
  closeToTrayEnabled = Boolean(enabled);
  return closeToTrayEnabled;
});

ipcMain.on('app:playback-state', (_event, isPlaying) => {
  updateThumbarButtons(isPlaying);
});

// Discord Rich Presence IPC Handlers
ipcMain.handle('discord:set-activity', (_event, activity) => {
  discordRpc.setActivity(activity);
  return true;
});

ipcMain.handle('discord:clear-activity', () => {
  discordRpc.clearActivity();
  return true;
});

ipcMain.handle('discord:set-enabled', (_event, enabled) => {
  discordRpc.setEnabled(enabled);
  return true;
});

ipcMain.handle('shell:open-external', (_event, url) => {
  if (url && (url.startsWith('https://') || url.startsWith('http://'))) {
    shell.openExternal(url);
  }
});

// Second instance focus
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  try {
    const { startEmbeddedServer } = await import('./server.mjs');
    serverInstance = await startEmbeddedServer({
      publicDir: path.join(__dirname, '../swaara-web/public'),
    });

    await createMainWindow(serverInstance.url);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow(serverInstance.url);
      }
    });
  } catch (err) {
    console.error('[A1 Swaara] Fatal startup error:', err);
    app.quit();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  discordRpc.clearActivity();
  if (serverInstance) {
    serverInstance.close().catch(() => {});
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
