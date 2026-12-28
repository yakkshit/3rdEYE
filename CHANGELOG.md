# Changelog

All notable changes to **3rdeye** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Local Voice Activity Detection (VAD) + live speech transcript hook feeding the rolling 3-minute context window.
- Interactive keyboard shortcut tester and live mic toggle in Settings & Onboarding.
- Automated `RELEASE_NOTES.md` generation in the GitHub Release workflow.

## [0.1.0] - 2026-12-28

### Added
- **Capture-Protected Transparent HUD (`apps/desktop`)**: Uses OS capture exclusion (`setContentProtection(true)`) and click-through mouse forwarding (`setIgnoreMouseEvents(true, { forward: true })`) on macOS and Windows.
- **Conflict-Free Global Shortcuts**: `Ctrl+Alt+Up/Down` (scroll), `Ctrl+Alt+Shift+Arrows` (move), `Cmd/Ctrl+Alt+H` (hide/show), `Ctrl+Alt+Enter` (capture & solve), `Ctrl+Alt+L` (live toggle), `Ctrl+Alt+M` (cycle mode), plus an always-visible shortcut legend bar.
- **Local Live Context Engine**: Smart screen-diff watcher (SHA-1 downscaled frame comparison) + rolling audio transcript buffer.
- **AI Providers & Auto Mode (`packages/ai-core`)**: Adapters for local Ollama (text + vision), Gemini, Claude, and OpenAI with automatic fallback routing.
- **Friend & Duo Mode**: Local LAN room server + `cloudflared` quick-tunnel URL sharing, with a split Duo HUD (Friend's View top + AI Response bottom).
- **Hardware-Aware Ollama Setup & Auto-Updater**: Automatic RAM/CPU inspection, model tier recommendation, and in-app `electron-updater` checks/downloads.
- **Installers**: macOS `.dmg` and Windows NSIS `.exe` wizard with Terms & Conditions / Privacy Policy acceptance.
- **Next.js Web App (`apps/web`)**: Responsive landing page, documentation, and Friend Mode `/room/[id]` viewer.
