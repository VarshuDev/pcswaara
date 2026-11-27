/**
 * Preload script exposing secure desktop APIs to A1 Swaara Web
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,

  // App & Window Info
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  isPackaged: () => ipcRenderer.invoke('app:is-packaged'),

  // Over-The-Air (OTA) Updates
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  quitAndInstall: () => ipcRenderer.invoke('updater:install'),
  getUpdateConfig: () => ipcRenderer.invoke('updater:get-config'),
  saveUpdateConfig: (cfg) => ipcRenderer.invoke('updater:save-config', cfg),
  getUpdateStatus: () => ipcRenderer.invoke('updater:get-status'),

  onUpdateStatus: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('updater:status', subscription);
    return () => ipcRenderer.removeListener('updater:status', subscription);
  },

  // Native Window Management & Mini Player
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  toggleMiniPlayer: () => ipcRenderer.invoke('window:toggle-mini-player'),
  onMiniPlayerChanged: (callback) => {
    const subscription = (_event, active) => callback(active);
    ipcRenderer.on('app:mini-player-changed', subscription);
    return () => ipcRenderer.removeListener('app:mini-player-changed', subscription);
  },

  // Taskbar & Tray Controls
  setPlaybackState: (isPlaying) => ipcRenderer.send('app:playback-state', isPlaying),
  setCloseToTray: (enabled) => ipcRenderer.invoke('app:set-close-to-tray', enabled),

  // Discord Rich Presence (RPC)
  setDiscordActivity: (activity) => ipcRenderer.invoke('discord:set-activity', activity),
  clearDiscordActivity: () => ipcRenderer.invoke('discord:clear-activity'),
  setDiscordEnabled: (val) => ipcRenderer.invoke('discord:set-enabled', val),

  // External Links
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),

  // Media Key & Global Shortcuts Controls
  onMediaCommand: (callback) => {
    const subscription = (_event, cmd) => callback(cmd);
    ipcRenderer.on('media:command', subscription);
    return () => ipcRenderer.removeListener('media:command', subscription);
  },
});
