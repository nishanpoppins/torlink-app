#!/usr/bin/env bash
# Build the Tauri Mac app (Apple Silicon + Intel) and drop .dmgs (+ .app.zips) into dist/.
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
  rustup target add aarch64-apple-darwin x86_64-apple-darwin
fi

# App icons (incl. .icns) from the generated 1024px icon.
if [ -f build/icon.png ]; then
  npx tauri icon build/icon.png
fi

mkdir -p dist
VERSION="$(node -p "require('./package.json').version")"

for TARGET in aarch64-apple-darwin x86_64-apple-darwin; do
  case "$TARGET" in
    aarch64-*) ARCH="arm64" ;;
    x86_64-*)  ARCH="x64" ;;
  esac
  echo "=== Building $TARGET ($ARCH) ==="
  npx tauri build --target "$TARGET" --bundles dmg,app
  BUNDLE="src-tauri/target/$TARGET/release/bundle"
  cp "$BUNDLE"/dmg/*.dmg dist/
  APP_NAME="$(basename "$BUNDLE"/macos/*.app)"
  ditto -c -k --keepParent "$BUNDLE/macos/$APP_NAME" "dist/torlink-${VERSION}-${ARCH}-mac.zip"
done

ls -lh dist/
for DMG in dist/*.dmg; do
  DMG_SIZE_MB=$(du -m "$DMG" | awk '{print $1}')
  echo "$DMG size: ${DMG_SIZE_MB} MB (target: under 50 MB)"
  if [ "$DMG_SIZE_MB" -ge 50 ]; then
    echo "::warning::$DMG is ${DMG_SIZE_MB} MB — over the 50 MB target"
  fi
done
