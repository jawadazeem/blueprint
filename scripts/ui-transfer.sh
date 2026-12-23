#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UI_DIR="$ROOT/ui"
DIST_DIR="$UI_DIR/dist"
STATIC_DIR="$ROOT/src/main/resources/static"

cd "$UI_DIR"

if [[ -f bun.lock || -f bun.lockb ]]; then
  bun install --frozen-lockfile
else
  bun install
fi

rm -rf "$DIST_DIR"
bun build ./src/main.tsx --outdir "$DIST_DIR" --target browser --minify

rm -rf "$STATIC_DIR"
mkdir -p "$STATIC_DIR"
cp -a "$DIST_DIR/." "$STATIC_DIR/"

if [[ ! -f "$STATIC_DIR/index.html" && -f "$UI_DIR/index.html" ]]; then
  cp "$UI_DIR/index.html" "$STATIC_DIR/index.html"
fi