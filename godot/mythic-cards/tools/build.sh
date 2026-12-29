#!/usr/bin/env bash
# Exports the game: tools/build.sh <godot binary> <output folder>
# Needs the export templates for the same Godot version. Nothing it makes is committed.
set -euo pipefail
G=$1; O=$2; cd "$(dirname "$0")/.."
mkdir -p "$O/web" "$O/win" "$O/mac" "$O/play"
"$G" --headless --path . --import >/dev/null 2>&1
"$G" --headless --path . --export-release Web "$O/web/index.html" >"$O/web.log" 2>&1 &
"$G" --headless --path . --export-release Windows "$O/win/MythicCards.exe" >"$O/win.log" 2>&1 &
"$G" --headless --path . --export-release macOS "$O/mac/MythicCards-mac.zip" >"$O/mac.log" 2>&1 &
wait
! grep -hE "ERROR" "$O"/*.log
# The web page: our own loading screen, engine gzipped
cp "$O"/web/index.js "$O"/web/index.audio*.js "$O/play/"
gzip -9nc "$O/web/index.wasm" >"$O/play/engine.bin"
cp "$O/web/index.pck" "$O/play/game.bin"
sed -E "s/PACKED = [0-9]+, DATA = [0-9]+/PACKED = $(stat -c%s "$O/play/engine.bin"), DATA = $(stat -c%s "$O/play/game.bin")/" tools/web/index.html >"$O/play/index.html"
(cd "$O/win" && zip -9qj ../MythicCards-windows.zip MythicCards.exe)
ls -l "$O/play" "$O"/*.zip "$O/mac"
