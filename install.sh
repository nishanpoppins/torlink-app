#!/bin/bash
# torlink-app installer for macOS — downloads the latest release and installs it.
# Usage: curl -fsSL https://raw.githubusercontent.com/nishanpoppins/torlink-app/main/install.sh | bash
set -euo pipefail

ARCH="$(uname -m)"
case "$ARCH" in
  arm64) ASSET_ARCH="arm64" ;;
  x86_64) ASSET_ARCH="x64" ;;
  *) echo "Unsupported architecture: $ARCH"; exit 1 ;;
esac

echo "Finding latest torlink release..."
URL="$(curl -fsSL https://api.github.com/repos/nishanpoppins/torlink-app/releases?per_page=10 \
  | grep -o "https://[^\"]*torlink-[0-9.]*-${ASSET_ARCH}-mac.zip" | head -1)"
if [ -z "$URL" ]; then echo "Could not find a Mac download for $ARCH"; exit 1; fi

TMP="$(mktemp -d)"
echo "Downloading $URL"
curl -fL --progress-bar "$URL" -o "$TMP/torlink.zip"
ditto -x -k "$TMP/torlink.zip" "$TMP"
rm -rf /Applications/torlink.app
cp -R "$TMP/torlink.app" /Applications/
xattr -cr /Applications/torlink.app 2>/dev/null || true
rm -rf "$TMP"
echo "Installed to /Applications/torlink.app — opening..."
open /Applications/torlink.app
