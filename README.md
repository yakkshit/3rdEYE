# 3rdeye

Open-source, capture-protected transparent AI HUD & Friend Duo overlay for macOS and Windows.

## Architecture (Turborepo + Bun)

- `apps/desktop` — Electron + React + Vite capture-protected HUD, local live screen/audio context engine, Friend Mode WebRTC + `cloudflared` / LAN sharing, and auto-updater (`electron-updater`).
- `apps/web` — Next.js App Router landing page, documentation, and `/room/[id]` Friend Mode web viewer built with shadcn/ui and 21st.dev components.
- `packages/shared` — Shared types, conflict-free global shortcut definitions, hardware spec detection, and `3rdeye` brand assets.
- `packages/ai-core` — Multi-provider AI adapters (Ollama, Gemini, Claude, OpenAI/Codex) and resilient Auto Mode router.

## Quick Start

```bash
bun install
bun run dev:web       # Start Next.js web app
bun run dev:desktop   # Start Electron HUD app
```

## Installing Unsigned Open-Source macOS Builds

If macOS Gatekeeper blocks the downloaded `.dmg` app before notarization, clear the browser quarantine attribute once after dragging `3rdeye` to `Applications`:

```bash
xattr -cr /Applications/3rdeye.app
```

## Branching & Contribution

- `main` — Protected production release branch (PRs + passing CI required).
- `develop` — Active integration branch.
- `feat/*`, `fix/*` — Feature and bugfix branches targeting `develop`.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for details.
