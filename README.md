# 👾 torlink for Mac

**A friendly torrent app for macOS. No terminal. No PowerShell. No setup.**

The original [torlink](https://github.com/baairon/torlink) is a sleek torrent finder that lives in your terminal — great for developers, but most people don't live in a terminal. **torlink for Mac** is the same idea as a normal app: open it, search, click, download.

> Unofficial GUI using the original brand identity of [baairon/torlink](https://github.com/baairon/torlink) (MIT) — near-black purple, lavender gradient, monospace, the block wordmark and its green sprout. Fresh implementation built with [Tauri](https://tauri.app/) (Rust + macOS WKWebView) and the [librqbit](https://github.com/ikatson/rqbit) torrent engine — the whole app is under 50 MB, no bundled browser.

## ✨ What it does

- 🔎 **Discover** — search free, public-domain movies, music, books and software (Internet Archive) and download with one click
- 🧲 **Magnet links** — paste a magnet link or infohash, press *Add download*
- 📄 **.torrent files** — open them, or drag & drop them anywhere in the window
- 📥 **Downloads** — live progress, speed, peers and time left; pause/resume; *Show in Finder*; downloads resume automatically after restarting the app and save to `~/Downloads/torlink`
- 📤 **Share** — pick your own files, get a magnet link, send it to anyone
- 🌱 **Seeding** — finished downloads keep sharing back until you remove them, so torrents stay alive
- 🌙 Light & dark mode, follows your Mac

Search only covers free/public-domain collections. Only download and share content you have the right to.

## ⬇️ Install (for everyone)

1. Go to [**Releases**](../../releases) and download `torlink-*.dmg`
2. Open the `.dmg` and drag **torlink** into **Applications**
3. First launch only: **right-click torlink → Open → Open**

   > The app isn't signed with an Apple Developer certificate yet (that costs $99/year), so macOS asks once. Right-click → Open tells your Mac you trust it. After that it opens normally.

Works on Apple Silicon Macs (M1/M2/M3/M4). The download is small — under 50 MB.

## 🛠 Build it yourself

Needs [Rust](https://rustup.rs/) and Node.js.

```bash
git clone https://github.com/nishanpoppins/torlink-mac.git
cd torlink-mac
npm install
npm start          # run the app (tauri dev)
npm run icon       # generate the app icon (needs Pillow: pip3 install pillow)
npm run dist:mac   # build the .dmg into dist/ (Apple Silicon)
```

No Mac handy? The [Build Mac app](../../actions/workflows/build-mac.yml) GitHub Action builds the `.dmg` on a Mac runner — run it from the Actions tab, or push a `v*` tag to publish a Release automatically.

## 🗺 Roadmap

- [ ] Signed + notarized builds (no right-click dance)
- [ ] Windows and Linux builds (same codebase)
- [ ] User-added indexers / RSS feeds
- [ ] Download folder picker & speed limits
- [ ] Menu-bar mode

## 🤝 Contributing

Issues and pull requests are welcome. Keep it friendly: if a feature needs a terminal, it needs a button instead.

## 📄 License

[MIT](LICENSE) © 2026 Nishan. Original torlink concept © its authors, MIT licensed.
