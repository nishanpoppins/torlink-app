<p align="center">
  <img src="assets/logo.svg" alt="torlink" width="520">
</p>

# torlink — a friendly torrent client & magnet link downloader for Mac, Windows and Android

**No terminal. No PowerShell. No setup. Just open it, search, click, download.**

[![Latest release](https://img.shields.io/github/v/release/nishanpoppins/torlink-app?label=release)](https://github.com/nishanpoppins/torlink-app/releases)
[![Downloads](https://img.shields.io/github/downloads/nishanpoppins/torlink-app/total)](https://github.com/nishanpoppins/torlink-app/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Android-blue.svg)](#-download)
[![Built with Tauri](https://img.shields.io/badge/built%20with-Tauri%20%2B%20Rust-orange.svg)](https://tauri.app/)

The original [torlink](https://github.com/baairon/torlink) is a sleek torrent finder that lives in your terminal — great for developers, but most people don't live in a terminal. **torlink** is the same idea as a normal desktop app: a lightweight BitTorrent client and magnet link downloader with a terminal-feel interface, real buttons, and mouse support. The whole app is only **~7 MB** — no bundled browser.

> Unofficial GUI using the original brand identity of [baairon/torlink](https://github.com/baairon/torlink) (MIT) — near-black purple, lavender gradient, monospace type, the block TORLINK wordmark and its green lightning bolt, rounded boxes, `❯` pointer and block progress bars. Fresh implementation built with [Tauri](https://tauri.app/) (Rust + your OS's built-in webview) and the [librqbit](https://github.com/ikatson/rqbit) torrent engine.

## ⬇️ Download

Grab the latest build from [**Releases**](https://github.com/nishanpoppins/torlink-app/releases):

| Platform | File | Status |
| --- | --- | --- |
| macOS — Apple Silicon (M1/M2/M3/M4) | `torlink_*_aarch64.dmg` | ✅ Available |
| macOS — Intel | `torlink_*_x64.dmg` | ✅ Available |
| Windows 10/11 (x64, portable `.exe` in a zip) | `torlink-*-windows-x64.zip` | 🚧 Windows build in progress (v0.2.x) |
| Android (arm64 APK, sideload) | `torlink-*-android-arm64.zip` (contains the `.apk`) | 🚧 Android build in progress (v0.2.x) |

### macOS install

1. Download the `.dmg` for your Mac (Apple Silicon or Intel) from [Releases](https://github.com/nishanpoppins/torlink-app/releases)
2. Open the `.dmg` and drag **torlink** into **Applications**
3. First launch only: **right-click torlink → Open → Open**

   > The app isn't signed with an Apple Developer certificate yet (that costs $99/year), so macOS asks once. Right-click → Open tells your Mac you trust it; after that it opens normally. If macOS instead says *“torlink is damaged and can't be opened”*, run this once in Terminal, then open the app:
   >
   > ```bash
   > xattr -cr /Applications/torlink.app
   > ```

### Windows install (when the build lands)

Unzip `torlink-*-windows-x64.zip` anywhere and double-click `torlink.exe` — it's portable, no installer. Windows SmartScreen may warn because the build is unsigned: click **More info → Run anyway**. It uses the Microsoft Edge WebView2 Runtime, which is preinstalled on Windows 11 and most Windows 10 PCs.

### Android install (when the build lands)

Unzip `torlink-*-android-arm64.zip`, copy the `.apk` to your phone and open it. Allow **install unknown apps** for your browser/file manager when Android asks, then install. The APK is for arm64 phones (almost all modern Android devices).

## ✨ Features

- 🔎 **Discover** — search free, public-domain movies, music, books and software from the [Internet Archive](https://archive.org/) and download with one click. Search only covers free/public-domain collections.
- 🧲 **Magnet links** — paste a magnet link or infohash into the search box and it starts downloading
- 📄 **.torrent files** — open them, or drag & drop them anywhere in the window
- 📥 **Downloads** — live progress bar, speed, peer count and ETA; pause/resume; cancel/remove; reveal in Finder/Explorer; downloads resume automatically after restarting the app
- 🌱 **Seeding** — finished downloads keep sharing back until you remove them, so torrents stay alive
- 📤 **Share your files** — pick your own files, get a magnet link, send it to anyone
- ⌨️ **Terminal feel, mouse friendly** — the original TUI look and keyboard shortcuts, but everything is also clickable
- 🪶 **Tiny** — ~7 MB download, built with Tauri + Rust (librqbit), no bundled Chromium

Only download and share content you have the right to.

## ⌨️ Keyboard shortcuts

| Key | Action |
| --- | --- |
| `↑` / `↓` or `j` / `k` | Move selection |
| `d` or `Enter` | Download selected (or marked) result |
| `Space` | Mark / unmark a result for batch download |
| `p` | Pause / resume selected torrent |
| `c` | Cancel / remove selected torrent |
| `e` | Reveal download in Finder / Explorer |
| `y` | Copy link / magnet |
| `s` | Share files (in the Share view) |
| `/` | Focus search |
| `Tab` | Switch view (Browse → Downloads → Seeding → Share) |
| `?` | Show / hide the keys help |
| `Esc` | Close help, leave search, or back to the splash screen |

## ❓ FAQ

**Is torlink free?**
Yes — free and open source under the [MIT license](LICENSE). No ads, no accounts, no tracking.

**Is it safe? Why does my OS warn me?**
The source code is right here and builds are made in public by GitHub Actions. The warnings are because the app isn't code-signed yet: macOS Gatekeeper asks on first launch (right-click → Open, or the `xattr -cr` command above if it claims the app is “damaged”), and Windows SmartScreen shows “More info → Run anyway”. Signing certificates cost money every year; that's on the roadmap.

**Where do downloads save?**
On desktop, to `~/Downloads/torlink` (your Downloads folder, in a `torlink` subfolder). On Android, inside the app's own storage.

**Does it work on Intel Macs?**
Yes — there's a separate Intel (`x64`) `.dmg` alongside the Apple Silicon (`aarch64`) one. Pick the one that matches your Mac (Apple menu → About This Mac).

**What can I search?**
Built-in search covers free and public-domain content on the Internet Archive (movies, music, books, software). For anything else, paste a magnet link/infohash or open a `.torrent` file you already have.

**Why is it so small compared to other torrent apps?**
It's built with Tauri, which uses your operating system's built-in webview instead of bundling a whole browser, plus a native Rust torrent engine ([librqbit](https://github.com/ikatson/rqbit)). Result: ~7 MB instead of 100+ MB.

## 🛠 Build from source

Needs [Rust](https://rustup.rs/) and Node.js.

```bash
git clone https://github.com/nishanpoppins/torlink-app.git
cd torlink-app
npm install
npm start          # run the app (tauri dev)
npm run icon       # generate the app icon (needs Pillow: pip3 install pillow)
npm run dist:mac   # build macOS .dmgs into dist/ (Apple Silicon + Intel;
                   # also best-effort Windows zip + Android APK)
```

No Mac handy? The [Build Mac app](https://github.com/nishanpoppins/torlink-app/actions/workflows/build-mac.yml) GitHub Action builds everything on a Mac runner — run it from the Actions tab, or push a `v*` tag to publish a Release automatically.

## 🗺 Roadmap

- [ ] Signed + notarized macOS builds, signed Windows builds (no warning dialogs)
- [ ] Windows and Android builds in every release (in progress)
- [ ] Linux build (same codebase)
- [ ] Download folder picker & speed limits
- [ ] RSS feeds / user-added sources for legal content
- [ ] Menu-bar / system-tray mode

## 🤝 Contributing

Issues and pull requests are welcome. Keep it friendly: if a feature needs a terminal, it needs a button instead.

## 📄 License

[MIT](LICENSE) © 2026 Nishan. Original torlink concept and brand identity © its authors ([baairon/torlink](https://github.com/baairon/torlink)), MIT licensed.
