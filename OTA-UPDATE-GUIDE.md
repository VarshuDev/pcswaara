# A1 Swaara — Over-The-Air (OTA) Updates Guide

A1 Swaara includes a sovereign **dual-channel Over-The-Air (OTA) update system** powered by `electron-updater`. The application can update automatically from **GitHub Releases** or from your own **Self-Hosted OTA Server**.

---

## 🌟 How OTA Updates Work

```
┌─────────────────────────────────┐
│     New Version Released        │
│  (GitHub Tag or Local Build)    │
└────────────────┬────────────────┘
                 │
                 ▼
┌─────────────────────────────────┐
│       Artifacts Generated       │
│  • A1 Swaara-Setup-1.0.1.exe    │
│  • latest.yml (hash & metadata) │
│  • .exe.blockmap (delta update) │
└────────────────┬────────────────┘
                 │
      ┌──────────┴──────────┐
      ▼                     ▼
┌───────────────┐   ┌────────────────┐
│GitHub Releases│   │ Self-Hosted    │
│(Default Mode) │   │ Server (Mode B)│
└───────┬───────┘   └────────┬───────┘
        │                    │
        └──────────┬─────────┘
                   ▼
┌────────────────────────────────────────────────────────┐
│               A1 Swaara Desktop Client                 │
│  1. Queries feed URL for latest.yml                    │
│  2. Compares version (current: 1.0.0 vs latest: 1.0.1) │
│  3. Verifies SHA-512 cryptographic checksum            │
│  4. Downloads update in background with live progress  │
│  5. Restarts and silently applies NSIS update          │
└────────────────────────────────────────────────────────┘
```

---

## Channel A: GitHub Releases (Recommended & Automated)

### 1. Initial Setup
In `electron-builder.yml`, configure your GitHub repository:
```yaml
publish:
  provider: github
  owner: VarshuDev       # Replace with your GitHub username or org
  repo: pcswaara          # Replace with your repository name
  releaseType: release
```

### 2. Automatic Releases via GitHub Actions
A complete workflow is already set up in `.github/workflows/pc-release.yml`. Whenever you want to push an update:

```bash
# 1. Update version in package.json (e.g. to 1.0.1)
npm version 1.0.1 -m "Release v%s"

# 2. Push tag to GitHub
git push origin main --tags
```

The GitHub Actions workflow will:
1. Build the Windows NSIS installer on `windows-latest`.
2. Generate the delta `blockmap` and `latest.yml`.
3. Create a GitHub Release with tag `v1.0.1` and upload all update artifacts.
4. All client installations will detect the update within seconds and prompt the user to download!

---

## Channel B: Self-Hosted OTA Server (No GitHub Dependency)

If you want to host your own sovereign update server (on a VPS, local network, Docker, Nginx, or cloud VM):

### 1. Build the Release Locally
```bash
npm run dist
```
This produces the following files in `dist/`:
- `A1 Swaara-Setup-1.0.0.exe`
- `latest.yml`
- `A1 Swaara-Setup-1.0.0.exe.blockmap`

### 2. Start the Self-Hosted OTA Server
We provide a zero-dependency server in `tools/selfhosted-ota-server.mjs`:
```bash
npm run ota-server
```
By default, it runs on port 3000:
- **Dashboard:** `http://localhost:3000/`
- **Update Feed URL:** `http://localhost:3000/updates`

You can customize port and host:
```bash
OTA_PORT=8080 OTA_HOST=0.0.0.0 node tools/selfhosted-ota-server.mjs
```

### 3. Connect Desktop Clients to Self-Hosted Server
Open **A1 Swaara** on any PC:
1. Navigate to **Settings** (gear icon).
2. Scroll to **PC App & Over-The-Air (OTA) Updates**.
3. In **Self-Hosted OTA Server URL**, enter your server URL:
   `https://updates.yourdomain.com/updates` (or `http://<IP>:3000/updates`)
4. Click **Save**.
5. Click **Check for updates**.

The app will now check your server instead of GitHub!

---

## 🖥️ In-App Update Experience

- **Auto-check on Startup:** When the app launches, it waits 8 seconds and checks for updates in the background.
- **Update Found Banner:** A sleek floating card appears in the bottom right corner showing the new version number and release notes.
- **Download Progress:** The user sees a live progress bar with percentage, download speed (MB/s), and transferred data.
- **One-Click Restart:** When the download finishes, clicking **Restart & Install** silently applies the update and brings the user back to music in seconds without losing library, likes, or history!
