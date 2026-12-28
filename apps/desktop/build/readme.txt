3rdeye Setup & Clean Uninstall

What gets installed:
- 3rdeye.app in /Applications (capture-protected transparent HUD)
- Hardware-aware local AI setup (Ollama / Rust mistral.rs compatible)
- Friend Mode LAN + free public tunnel sharing

Zero-Trace Uninstall (Single Command):
To completely remove 3rdeye, its settings, caches, and downloaded models:
  curl -fsSL https://raw.githubusercontent.com/yakkshit/3rdEYE/main/scripts/uninstall.sh | bash
