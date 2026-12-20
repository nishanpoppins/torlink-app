#!/usr/bin/env bash
# Build the Tauri Mac app and drop the .dmg (+ .app.zip) into dist/.
# The GitHub workflow runs: npm install -> make-icon.py -> npm run dist:mac
# and uploads dist/*.dmg + dist/*.zip, so this script keeps that contract.
set -euo pipefail
cd "$(dirname "$0")/.."

# Rust toolchain (GitHub macOS runners ship rustup; install if missing).
if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
fi
# shellcheck disable=SC1091
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"
if command -v rustup >/dev/null 2>&1; then
  rustup target add aarch64-apple-darwin
fi

# App icons (incl. .icns) from the generated 1024px icon.
if [ -f build/icon.png ]; then
  npx tauri icon build/icon.png
fi

npx tauri build --target aarch64-apple-darwin --bundles dmg,app

BUNDLE="src-tauri/target/aarch64-apple-darwin/release/bundle"
mkdir -p dist
cp "$BUNDLE"/dmg/*.dmg dist/
# .app as a zip too (same as the old Electron artifact layout).
APP_NAME="$(basename "$BUNDLE"/macos/*.app)"
VERSION="$(node -p "require('./package.json').version")"
ditto -c -k --keepParent "$BUNDLE/macos/$APP_NAME" "dist/torlink-${VERSION}-arm64-mac.zip"

ls -lh dist/
DMG_SIZE_MB=$(du -m dist/*.dmg | awk '{print $1}')
echo "dmg size: ${DMG_SIZE_MB} MB (target: under 50 MB)"
if [ "$DMG_SIZE_MB" -ge 50 ]; then
  echo "::warning::dmg is ${DMG_SIZE_MB} MB — over the 50 MB target"
fi
