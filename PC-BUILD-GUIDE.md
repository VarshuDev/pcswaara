# A1 Swaara — Windows PC Installer Build Guide

This guide explains how to run, test, and build the Windows PC installer (`.exe`) for A1 Swaara.

---

## 🛠️ Prerequisites

- **Node.js**: v18 or later (v20+ recommended)
- **OS**: Windows 10 or Windows 11 (64-bit)

---

## 🚀 Running in Development Mode

Run the desktop application locally with hot-reloading:

```bash
# In C:\Users\varshan\Downloads\pcswaara:
npm run dev
```

What happens:
1. Electron starts the embedded zero-dependency InnerTube proxy on `127.0.0.1`.
2. Creates the `BrowserWindow` with native Windows styling, dark mode surfaces, and system media key hooks.
3. Loads A1 Swaara Web client.

---

## 📦 Building the Windows PC Installer

To build the standalone Windows NSIS installer `.exe`:

```bash
npm run dist
```

### What this produces in `dist/`:
| File | Description |
|---|---|
| `A1 Swaara-Setup-1.0.0.exe` | **The Windows PC Installer** with desktop and start menu shortcuts |
| `latest.yml` | OTA manifest containing SHA-512 hashes and version metadata |
| `A1 Swaara-Setup-1.0.0.exe.blockmap` | Differential delta map for ultra-fast incremental updates |
| `win-unpacked/` | Portable uncompressed binaries for testing without running setup |

---

## ⚙️ NSIS Installer Features

The generated installer includes:
- **Desktop Shortcut:** Adds an "A1 Swaara" icon to the desktop with the custom red audio wave mark.
- **Start Menu Shortcut:** Registers A1 Swaara in Windows Start Menu and Search.
- **User Installation:** Installs per-user without requiring Administrator UAC prompts by default (also supports machine-wide elevation).
- **Custom Install Directory:** Users can choose where to install the application.
- **Silent Background Updates:** When updating via OTA, NSIS applies updates seamlessly without popping annoying wizard dialogs.
- **Clean Uninstallation:** Includes uninstaller under Windows Apps & Features that preserves local user library and playlists.

---

## 🔑 Windows Code Signing (Optional)

Unsigned Windows binaries show the blue "Windows protected your PC" (SmartScreen) warning on first launch. To sign your build:

1. Obtain a code signing certificate (`.pfx` file).
2. Set environment variables:
   ```powershell
   $env:CSC_LINK = "C:\path\to\certificate.pfx"
   $env:CSC_KEY_PASSWORD = "YourPassword"
   ```
3. Run `npm run dist`.
