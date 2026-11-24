#!/usr/bin/env bash
# Compila o Lunor Launcher para Windows e Mac (universal). CGO desligado.
set -euo pipefail
cd "$(dirname "$0")/.."
VER="$(grep -oE 'Versao = "[^"]+"' internal/config/config.go | head -1 | cut -d'"' -f2)"
mkdir -p dist
echo "Lunor Launcher $VER"

# Windows x64
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H=windowsgui" \
  -o "dist/Lunor Launcher.exe" ./cmd/launcher

# macOS arm64 + amd64 -> universal (lipo, roda em macOS)
CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 go build -trimpath -ldflags "-s -w" -o dist/launcher-arm64 ./cmd/launcher
CGO_ENABLED=0 GOOS=darwin GOARCH=amd64 go build -trimpath -ldflags "-s -w" -o dist/launcher-amd64 ./cmd/launcher
if command -v lipo >/dev/null 2>&1; then
  lipo -create -output dist/LunorLauncher dist/launcher-arm64 dist/launcher-amd64
  echo "universal: dist/LunorLauncher"
else
  echo "lipo ausente (só no macOS): mantendo binários por arquitetura"
fi
echo "pronto em dist/"
