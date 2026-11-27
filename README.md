# A1 Swaara — Sovereign Desktop Music Player 🎵⚡

<p align="center">
  <img src="electron/assets/icon.png" width="128" height="128" alt="A1 Swaara Icon" />
</p>

<p align="center">
  <strong>Zero Ads · InnerTube Direct · Over-The-Air (OTA) Updates · Windows 11 Native</strong>
</p>

---

## 🌟 Key Features

- **Windows PC Installer (`.exe`)**: Built with NSIS supporting custom installation directory, desktop shortcuts, and start menu integration.
- **Dual-Channel OTA Self-Updating**:
  - **GitHub Releases**: Automatic zero-friction update checks and background downloads via GitHub Releases.
  - **Self-Hosted Server**: Instant fallback to any custom private or self-hosted HTTP server (`electron-updater`).
- **Floating Mini Player Mode**:
  - Compact always-on-top floating player (`420 × 180`).
  - Native Windows 11 drag handle with full window caption button protection.
  - Interactive album artwork, track title, artist, live elapsed time, and transport controls (Play/Pause, Next, Prev, Mute, Restore).
  - Live clickable seekbar.
  - Global hotkeys: **`Ctrl+Alt+M`** or **`Ctrl+Shift+M`**.
- **10-Band Graphic Equalizer**:
  - Studio-grade EQ with 10 frequency bands (32Hz to 16kHz).
  - Built-in presets: *Bass Boost*, *Vocal Boost*, *Electronic*, *Rock*, *Acoustic*, *Classical*, and *Flat*.
  - Sub-bass boost and pre-amp gain controls.
- **Discord Rich Presence (RPC)**:
  - Real-time track title, artist name, cover art, and playback progress bar in your Discord profile.
  - Zero-dependency IPC client communicating over Windows named pipes.
- **Windows System Media Transport Controls (SMTC)**:
  - Full support for hardware media keys (Play/Pause, Next, Prev).
  - Windows volume overlay and taskbar thumbnail buttons with playback control.
- **Tray & Background Playback**:
  - Runs in the background with close-to-tray support.
  - Tray context menu with quick playback toggles, mini player switch, and update check.

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or higher recommended)
- Windows 10 or 11 (64-bit)

### Installation & Development

```bash
# Clone the repository
git clone https://github.com/VarshuDev/pcswaara.git
cd pcswaara

# Install dependencies
npm install

# Start Electron in development mode
npm start
```

---

## 📦 Building Distributables

```bash
# Build portable unpacked Windows executable
npm run pack
# Output: dist/win-unpacked/A1 Swaara.exe

# Build full Windows Setup Installer (.exe) with OTA manifests
npm run dist
# Output: dist/A1 Swaara-Setup-1.0.0.exe
# Output: dist/latest.yml & dist/A1 Swaara-Setup-1.0.0.exe.blockmap
```

---

## 🌐 Self-Hosted OTA Server

To host your own update server:

```bash
# Start the built-in OTA server on port 8092
node tools/selfhosted-ota-server.mjs --port 8092
```

Navigate to the Settings tab in A1 Swaara and enter `http://<your-server-ip>:8092` to point the app to your custom update feed.

---

## 🛠️ Tech Stack

- **Desktop Framework**: Electron v33 with secure context-isolated preload bridge.
- **Bundler & Packaging**: electron-builder with NSIS installer and differential blockmaps.
- **Frontend**: Vanilla JS, Modern CSS, Web Audio API, and InnerTube streaming.
- **Native Integrations**: Discord IPC named pipes, Windows SMTC, and Taskbar Thumbar buttons.

---

## 📄 License

MIT © 2026 [VarshuDev](https://github.com/VarshuDev)
