#!/usr/bin/env bash
# Package the extension into an installable .xpi (a zip with manifest.json at
# the root). No npm, no build tooling — just `zip`.
#
#   ./build.sh
#
# Produces:  dist/concerts-metal-calendar-<version>.xpi
set -euo pipefail
cd "$(dirname "$0")"

VERSION="$(grep -oE '"version"[[:space:]]*:[[:space:]]*"[^"]+"' manifest.json | head -1 | grep -oE '[0-9]+\.[0-9]+\.[0-9]+')"
OUT="dist/concerts-metal-calendar-${VERSION}.xpi"

mkdir -p dist
rm -f "$OUT"

zip -q -X "$OUT" manifest.json content.js content.css README.md

echo "Built $OUT"
unzip -l "$OUT"
