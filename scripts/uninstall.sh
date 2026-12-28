#!/usr/bin/env bash
set -euo pipefail

echo "Removing 3rdeye application, settings, caches, and downloaded models..."

# Quit app if running
osascript -e 'quit app "3rdeye"' 2>/dev/null || true

# Remove models tracked by 3rdeye if ollama is present
if command -v ollama >/dev/null 2>&1; then
  for m in qwen2.5-coder:3b qwen2.5-coder:7b qwen2.5-coder:14b moondream:latest llama3.2-vision:11b; do
    ollama rm "$m" >/dev/null 2>&1 || true
  done
fi

rm -rf "/Applications/3rdeye.app"
rm -rf "$HOME/Library/Application Support/3rdeye"
rm -rf "$HOME/Library/Caches/ai.3rdeye.desktop"
rm -rf "$HOME/Library/Caches/ai.3rdeye.desktop.ShipIt"
rm -rf "$HOME/Library/Logs/3rdeye"
rm -f "$HOME/Library/Preferences/ai.3rdeye.desktop.plist"
rm -rf "$HOME/Library/Saved Application State/ai.3rdeye.desktop.savedState"

echo "3rdeye completely removed with zero trace."
