# SnapMemories Uploader (Electron + chokidar)

Desktop tethered-folder uploader for **Lightroom**, **Capture One**, **Canon EOS Utility**, **Nikon NX Tether**, and **Sony Imaging Edge**.

## Features

- **Per-event desktop token login** (paste raw token or `/capture/:token` URL)
- **Watched folder monitoring** via `chokidar` with **file-size stability check** (waits until tethered JPEG writes finish completely)
- **3-wide parallel upload** sending `X-Upload-Token` + `source: desktop_uploader`
- **Crash-safe persistent queue** stored in Electron `userData` with **SHA-256 hash dedup** and **exponential backoff auto-retry**
- **Resize before upload** (2500px max edge, quality 85 via `sharp`) while keeping originals untouched locally
- **System tray minimization** so active wedding uploads never stop on accidental window close

## Run Locally

```powershell
cd d:\SnapMemories\desktop-uploader
npm install
npm start
```

## Build Installers (Windows & macOS)

```powershell
# Windows (.exe NSIS installer)
npm run build:win

# macOS (.dmg + .zip for arm64 & x64 — run on macOS for code signing/notarization)
npm run build:mac
```

Installers output to `d:\SnapMemories\desktop-uploader\dist-installers\`.

## Tethering Workflow

1. Open your event in SnapMemories Dashboard → **QR & Sharing** → **Second Shooter / Upload Links** → create a **Desktop** token.
2. Paste the token into **SnapMemories Uploader**.
3. Choose the exact folder where Lightroom, Capture One, or your camera vendor software writes JPEGs.
4. Keep **Resize before upload (2500px)** enabled on slow venue Wi-Fi — your full-resolution originals remain safely untouched on your laptop.
