# A1 Swaara Web → iPhone via AltStore / SideStore

Your Android app plays extracted InnerTube streams, so the iOS answer is the
same playbook: **no App Store, no Apple review, no $99/yr account.** Apple
sees nothing if you don't ship through Apple. Instead, open-source apps are
re-signed **on the user's device** with the user's **free Apple ID** via
[AltStore](https://altstore.io) or [SideStore](https://sidestore.io).

This repo is now ready for that. What's in the box:

| Piece | Where | What it is |
|---|---|---|
| iOS shell (Capacitor) | `mobile/` | Xcode project wrapping the exact same `public/` web app — Music-Red UI included |
| PWA layer | `public/manifest.webmanifest`, `public/sw.js`, `public/icons/` | Add-to-Home-Screen install for users who don't sideload |
| CI (unsigned IPA) | `.github/workflows/ios-ipa.yml` | Tag `ios-v*` → unsigned `.ipa` attached to the release |
| AltStore source | `altstore/apps.json` + `icons/icon-1024.png` | Host on GitHub Pages → users tap "Add Source" |
| App icon | `icons/` (88…1024, incl. `apple-touch-icon.png`) | Music-Red squircle glyph |

---

## The deal your users make (free Apple ID)

- Apps installed with a **free** Apple ID expire after **7 days**. AltStore
  auto-refreshes them when the iPhone and a computer running *AltServer* are
  on the same Wi‑Fi (or via SideStore's on-device VPN re-sign).
- Free accounts allow **3** sideloaded apps at a time.
- Users must **trust the developer certificate**: Settings → General →
  VPN & Device Management → tap your Apple ID → Trust.
- In the **EU** (iOS 17.4+), [AltStore PAL](https://altstore.io/pal) allows
  notarized, one-click installs for users — same source JSON, better UX.
- With a **paid** $99/yr account, signing lasts 365 days and limits don't apply,
  but it's **never required** for this route.

Legal reality: this sits in the same ToS grey-zone as every YouTube
front-end (NewPipe, Grayjay, Invidious). Not illegal, not endorsed by Apple
or Google — same posture as your Android build. Keep "Powered by YouTube"
attribution; stay GPLv3; ship no DRM-circumvention claims in your store copy.

---

## Prerequisites

- A **Mac** with **Xcode** (free from the App Store) — needed to build the
  `.app`. There is no way around this for a `.ipa`.
- Node 20+ and npm.
- An Apple ID with **two-factor auth** (any free account).

---

## Step 1 — build the app on your Mac

```bash
cd mobile
npm ci
npx cap sync ios        # installs CocoaPods deps + copies ../public into the project
npx cap open ios        # opens Xcode
```

In Xcode:

1. Select the **App** target → **Signing & Capabilities** → check
   *Automatically manage signing* → pick your **free** team. Any team id works.
2. Bundle identifier is `dev.varshudev.swaara` (change if you like — keep it
   identical everywhere: project, `apps.json`, source docs).
3. Product → **Build** (⌘B) to smoke-test. If it builds, you're 95% done.
   - If CocoaPods complains: `cd mobile/ios/App && pod install`
   - If `ENABLE_USER_SCRIPT_SANDBOXING` errors appear: Build Settings →
     set it to **No** (Capacitor template quirk).
4. **Run** on a connected iPhone. The app boots to the Apple-Music-red home.
   Background audio is declared (`UIBackgroundModes=audio`), so lock-screen
   playback should survive screen-off (see verification below).

### Verify background audio (the important part)

1. Play any track, press the side lock button, turn the volume down.
2. Audio should keep playing; Control Center should show title/artist and
   play/pause buttons; the lock screen shows the Swaara glyph.

If audio dies on lock: Xcode → Signing → ensure **Background Modes → Audio,
AirPlay, and Picture in Picture** is checked (Info.plist already declares it),
and confirm `AVAudioSession` category — WKWebView usually routes YouTube
embed audio through the default playback session, which is why this generally
works out of the box on iOS 15+. If it *still* dies, the honest fallback is
the PWA route (Safari keeps audio on the toggle the user grants) or a paid
plugin — see *Limits* below.

---

## Step 2 — produce the .ipa

**Option A: on your Mac (one-off)**

```bash
cd mobile
xcodebuild -workspace ios/App/App.xcworkspace -scheme App \
  -configuration Release -sdk iphoneos -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
mkdir -p dist/Payload
cp -R build/Build/Products/Release-iphoneos/App.app dist/Payload/
cd dist && zip -qry A1Swaara-iOS-unsigned.ipa Payload
```

**Option B: CI (repeatable, recommended)**

Push a tag and the included workflow does it for you:

```bash
git tag ios-v1.0.0 && git push origin ios-v1.0.0
```

Then download `A1Swaara-iOS-unsigned.ipa` from the generated GitHub Release.
The IPA is **deliberately unsigned** — AltStore/SideStore re-sign it with the
user's certificate, which is the whole point.

---

## Step 3 — publish the AltStore source

AltStore/SideStore install apps from a **source URL** that lists your apps.

1. Create a GitHub repo (or a `gh-pages` branch of this repo) containing:
   - `altstore/apps.json` (edit the `version`, `versionDate`, `downloadURL`,
     and **`size`** = the real `.ipa` byte count —
     `stat -f%z A1Swaara-iOS-unsigned.ipa` on macOS / `stat -c%s` on Linux).
   - `icons/icon-1024.png`.
2. Serve it raw, e.g. `https://varshudev.github.io/A1Swaara/apps.json`
   (GitHub Pages → repo Settings → Pages).
3. Your users add it:
   - **AltStore:** Sources → ＋ → paste the `apps.json` URL → tap **Add**.
   - **SideStore:** Sources → ＋ → same URL.
   - Or one-tap from your site/README with the deep links:
     `altstore://source?url=https%3A%2F%2Fvarshudev.github.io%2FA1Swaara%2Fapps.json`
     `sidestore://source?url=https%3A%2F%2Fvarshudev.github.io%2FA1Swaara%2Fapps.json`
4. In AltStore/SideStore tap **INSTALL** on A1 Swaara. Done. 7-day free
   cert, automatic re-sign, forever-free for your users.

Bump flow for every release: rebuild `.ipa` → attach to new GitHub Release →
bump `version`+`versionDate`+`size` in `apps.json` → users see the update badge.

---

## Step 4 (optional, same day) — PWA for everyone

Users who don't want sideloading: open the live preview in **Safari** →
Share → **Add to Home Screen**. Full-screen, standalone icon, offline shell
(cached `/css /js /icons`, API cached last-good). It's the same v11 build —
this already works today; nothing to ship.

---

## Files this scaffold ships with

```
mobile/                  Capacitor iOS project (open in Xcode)
mobile/capacitor.config.json
mobile/ios/              generated Xcode project (Info.plist has UIBackgroundModes=audio)
icons/                   88 / 192 / 512 / 1024 + apple-touch-icon.png
public/manifest.webmanifest   PWA manifest
public/sw.js                  offline shell service worker
public/icons/                 served copies for the web app
altstore/apps.json            AltStore/SideStore source (edit version/size!)
.github/workflows/ios-ipa.yml unsigned-IPA CI (macos-14)
IOS-BUILD.md                  this file
```

## Limits & honest notes

- **WKWebView background audio** is the one real risk. If lock-screen audio
  won't stick in your test, options are: (a) accept Screen-On playback for
  v1 (still light-years better than nothing), (b) add a Cordova
  `background-mode`/native audio plugin and re-verify, (c) push serious
  users to Route B (native SwiftUI + `AVAudioSession`) in a future release.
- **Embed handshakes**: YouTube's IFrame API needs the page served over
  http(s) (or the `capacitor://` scheme) — inside the shell this is fine.
- **100% free**: every piece of this pipeline works with $0 and a free
  Apple ID. The `$99/yr` program only buys 1-year signing and SideStore-less
  distribution.
- **Not on the App Store, ever, by design.** Same legal posture as NewPipe &
  Grayjay. Apple's 4.2 would also reject a thin web shell anyway.
- Don't ship this to the Play Store / App Store; don't submit it for
  review; your audience is the sideload crowd — same as Android.

## Quick checklist

- [ ] `cd mobile && npm ci && npx cap sync ios && npx cap open ios` on a Mac
- [ ] Xcode: free team signing → build → run on device
- [ ] Lock screen: audio keeps playing, Control Center shows track
- [ ] Tag `ios-v1.0.0` → CI artifact `.ipa` downloads
- [ ] Release is live on GitHub → `apps.json` `version`/`size` updated
- [ ] `apps.json` hosted on GitHub Pages; test source add in AltStore
- [ ] README/source link posted to your Android release thread
