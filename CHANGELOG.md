# Changelog

All notable changes to **3rdeye** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.50] - 2027-01-01
### Improved
- **Brute Force → Optimal Interview Flow:** Coding responses in Interview & Duo modes now always present **1. Brute Force** (intuition, short code/steps, complexity, bottleneck) first, followed by **2. Optimal Solution** (why it improves, complete bug-free code with inline `WHY` comments, complexity, and edge cases).
- **Audio + Screen Primary Context:** Expanded live transcript window to 900 chars and ensured both spoken audio and screen image/OCR are combined as primary context across voice, manual (`⌘⌥↵`), and auto-screen triggers.

## [0.2.49] - 2026-12-29
### Improved
- **Live Tunnel Provider Switching:** Selecting `localhost.run`, `cloudflared`, `ngrok`, or `Local Host / Same Wi-Fi Only` in Settings now passes the chosen provider directly to Friend Share (zero save race condition) and automatically restarts active sharing with the new provider. Added `ngrok` exit/auth failure reporting.

## [0.2.48] - 2026-12-29
### Fixed
- **Friend Mode & Duo Public URL:** Switched default public tunnel to `localhost.run` (`*.lhr.life`, zero extra install) and fixed `startLocalhostRun` to ignore the `admin.localhost.run` banner URL. Added DNS verification to `cloudflared` quick tunnels so dead `trycloudflare.com` URLs automatically fall back to `localhost.run`, plus a **Public Tunnel Provider** selector in Settings.

## [0.2.47] - 2026-12-29
### Added
- **1-Click Whisper Model Manager in Settings:** Install/upgrade to `ggml-tiny.bin`, `ggml-base.bin` (148 MB), or `ggml-small.bin` (488 MB) and remove older `.en.bin` / unused Whisper models directly from Settings & Onboarding.

## [0.2.46] - 2026-12-29
### Improved
- **Inline "Why" Code Comments:** Coding solutions now include concise inline comments explaining *why* each key step/data structure is chosen (and why not a slower alternative) so you can explain your code naturally to the interviewer without scrolling.

## [0.2.45] - 2026-12-29
### Added
- **Direct Raw Audio Context for Gemini:** `LiveContextEngine` now attaches the latest 16 kHz WAV audio clip (`audioBase64`) to `GeminiAdapter` (`inline_data: audio/wav`) alongside the screenshot and transcript so Gemini hears accents and technical terms directly.
- **1-Click `⚡ Auto: ON/OFF` HUD Pill:** Toggle Autonomous Audio/Screen Mode right from the HUD header for free local-model behavioral & live interviews without opening Settings.

### Fixed
- **Smoother Whisper Chunking:** Increased `MAX_CHUNK_SAMPLES` from 3s to 6s and `SILENCE_FLUSH_MS` from 650ms to 850ms so sentences aren't chopped mid-word.

## [0.2.44] - 2026-12-29
### Added
- **Token-Saver Context Buffer (`autoSolveEnabled: false` default):** Silently buffers live Whisper audio transcripts + screen context to memory & `~/.3rdeye/context-buffer.json` with **0 AI tokens spent in the background**, sending the full saved context only when you press `Cmd+Opt+Return` (or `Cmd+Opt+A`). Optional toggle in Settings for hands-free auto-responding.

## [0.2.43] - 2026-12-29
### Fixed
- **No More Non-Stop AI Loops:** Added an 8.5s post-response quiet window (`POST_RESPONSE_COOLDOWN_MS`) measured after each response completes so the HUD doesn't immediately spam a new answer while you read.
- **Pause / Resume AI While Keeping Transcript Live:** Added a **⏸ Pause AI / ▶ Resume AI** button in the HUD header (and updated `Cmd+Opt+F` freeze mode) so Whisper keeps tracking the live transcript while automatic AI responses stay paused until you resume or press `Cmd+Opt+Return`.
- **Scroll Position Preserved:** Disabled forced auto-scroll when you've scrolled up to read earlier parts of an answer.

## [0.2.42] - 2026-12-29
### Fixed
- **Whisper Foreign-Language Hallucinations:** Added `whisperLanguage` setting (`"en"` default for accurate English using `ggml-tiny.en.bin` / `-l en`, or `"auto"` for multi-language) so `ggml-tiny.bin` stops hallucinating Spanish/foreign phrases on short English clips.

## [0.2.41] - 2026-12-29
### Added
- **Custom & Backup Ollama Endpoints:** Added `ollamaBaseUrl` and `ollamaBackupUrl` in Settings & `OllamaAdapter` so if your primary local Ollama server is unreachable, it automatically fails over to a backup endpoint (second PC, Tailscale, Colab, or ngrok).
- **Clear Model & Whisper Visibility:** System Readiness Checklist & Hardware card now show the exact installed Ollama models and active Whisper model (`ggml-tiny.bin (Multi-lang)` vs `.en.bin`).
- **AI-Assisted Interview Support:** Updated interview prompt to provide copy-paste AI prompts + verification steps + final solution when the interviewer asks you to use AI.

## [0.2.40] - 2026-12-29
### Fixed
- **Settings Window Capture Protection:** Applied `setContentProtection(true)` to `settingsWindow` as well so opening Settings during a screen share stays hidden.
- **Verify All Multilingual Whisper Check:** Updated `system:verify-all` to recognize `ggml-tiny.bin`, `ggml-base.bin`, and `ggml-small.bin`.

## [0.2.39] - 2026-12-29
### Fixed
- **macOS Screen Capture & Recording Protection:** Removed `type: "panel"` conflict and re-enforced `setContentProtection(true)` (`NSWindowSharingNone`) on creation, `ready-to-show`, and `show` so macOS ScreenCaptureKit, Zoom, Meet, Teams, and screen recorders cannot capture the HUD.

## [0.2.38] - 2026-12-29
### Fixed
- **Multi-Language Whisper + Echo/Noise Suppression:** Added multilingual Whisper model support (`ggml-tiny.bin`, `ggml-base.bin`, `ggml-small.bin` with `-l auto` and `--no-speech-thold 0.65`), removed hardcoded English-only OpenAI Whisper limit, filtered Whisper noise/hallucination artifacts, and tuned Web Audio VAD (`0.009` RMS) to ignore fan/keyboard echo.
- **Voice Search Trigger ("DuckDuckGo"):** Saying *"duck duck go ..."* or *"look up ..."* now triggers live web search grounding with the clean query + screen context.
- **Full-Screen & Capture Stealth:** Set HUD level to `screen-saver` (`relativeLevel: 1`) with `visibleOnAllWorkspaces(..., { visibleOnFullScreen: true })`, `setHiddenInMissionControl(true)`, and `setContentProtection(true)`.

## [0.2.37] - 2026-12-29
### Added
- **`yakkshit/3rdeye-copilot:latest` Support:** Added your fine-tuned 3.3 GB `yakkshit/3rdeye-copilot` model to the PC-spec Model Library & Active Quick Switcher, with smart OCR routing so dedicated coding/fine-tuned local models run directly when selected.
- **Safe Model Switching (Zero OOM Crashes):** Switching local models now aborts any in-flight solve, immediately unloads the previous Ollama model (`keep_alive: 0`) to free RAM, and warms up the newly selected model (`keep_alive: "5m"`).
- **HDMI / Multi-Display Stealth & Polished Onboarding:** Anchored the HUD to the primary display on `display-added`/`display-removed`, enabled `setHiddenInMissionControl(true)` + `setContentProtection(true)`, and upgraded the Settings First-Run Onboarding card.

## [0.2.36] - 2026-12-29
### Added
- **Active-Only Quick Model Switcher (`getAvailableModelTargets`):** Settings & the `cycleProvider` shortcut now show and cycle **only** installed/configured models and providers (`Auto`, `Gemini 2.5 Pro`, `Gemini 2.5 Flash`, `Claude Sonnet 4`, `GPT-4o`, `gemma3:4b`, `qwen2.5-coder:3b`, `Claude CLI`, `Gemini CLI`, `Codex CLI`), hiding unconfigured providers so you never waste time switching to dead options mid-interview.
- **1-Click Active Model Pills & HUD Model Badge:** Added clickable active-model pills in Settings and updated the HUD header to display the exact active model (`provider (model)`).

## [0.2.35] - 2026-12-29
### Added
- **Anti-Hallucination Web Search Grounding:** Added `searchWebForContext` (`Tavily` → `Firecrawl v2` → zero-key `DuckDuckGo` fallback) with optional Tavily & Firecrawl API keys and toggle in Settings.
- **Live Diagnostic Log (`~/.3rdeye/live-debug.log`):** Logs Whisper transcripts, screen frame hashes, web search hits, provider/model latency, and previews, viewable directly via **View Live Debug Log** in Settings.

### Fixed
- **Image Ground Truth Over OCR (`==` vs `=`):** Instructed vision models to always trust the live screenshot image over fuzzy OCR text so `n == 1` is never misread as `n = 1`.

## [0.2.34] - 2026-12-29
### Fixed
- **No More Repeated Buggy Answers:** Detected `Wrong Answer` / `Runtime Error` / `Expected vs Output` or manual `Cmd+Opt+Return` retries on the same screen, bypassing prior wrong-answer history and switching into explicit **Debug & Fix** mode with edge-case verification (e.g., `n < 0`, `0`, empty inputs).
- **Gemini Reasoning & CLI PATH Fix:** Prioritized `gemini-2.5-pro` in `GeminiAdapter` for debugging/reasoning and in `gemini-cli`, and added Homebrew / npm / pnpm / bun / `~/.local/bin` paths to `CliAdapter` so packaged macOS apps detect `claude`, `codex`, and `gemini` CLIs reliably.
- **Full Output Budgets:** Increased `GeminiAdapter` `maxOutputTokens` to `1400` and `OllamaAdapter` `num_predict` to `650`.

## [0.2.33] - 2026-12-29
### Fixed
- **Live Image Context & Auto-Screen Refresh:** Fixed `OllamaAdapter` dropping screenshots whenever OCR text existed (`gemma3:4b` now always receives the live image), fixed `Cmd+Opt+Return` (`solve("manual")`) reusing a cached frame instead of capturing a fresh screenshot, and restored `tick()` auto-solve when the screen actually changes (without re-solving unchanged frames).
- **Cloud Token Optimization:** Resized captured screenshots to `<= 1280px` JPEG (`62` quality) and added `generationConfig` (`maxOutputTokens: 900`, `temperature: 0.25`) to Gemini for fast, token-efficient responses.
- **Whisper Audio Queueing:** Queued overlapping audio chunks in `processAudioChunk` so back-to-back interviewer speech is never dropped.
- **Adaptive Interview Copilot:** Replaced the rigid 1/2/3 response template with context-adaptive guidance across Coding, System Design, Behavioral (STAR), and Conceptual/Follow-up interviews while sharing conversation history across all models.

## [0.2.32] - 2026-12-29
### Added
- **PC-Spec Model Library (Ollama + Hugging Face):** Settings now shows open models matched to your PC's RAM (`gemma3`, `qwen2.5-coder`, `DeepSeek-R1` GGUFs) with one-click **Pull & Use**, plus a custom input accepting any Ollama tag or Hugging Face URL (`https://huggingface.co/...` auto-normalized to `hf.co/...`).
- **Gemini CLI Provider:** Added `gemini-cli` (`gemini -p`) alongside `claude-cli` and `codex-cli`, with macOS Vision OCR screen extraction enabled for all CLI providers.

### Fixed
- **Strict Single-Provider Routing:** Selecting a specific provider (Gemini, Claude, OpenAI, Claude CLI, Codex CLI, Gemini CLI, or Ollama) now uses **only** that provider instead of silently falling back; **Auto Mode** tries Cloud APIs first and falls back to your local model.
- **Gemini / Claude / OpenAI Resilience:** Wrapped API calls in network/timeout error handling inside key & model fallback loops and removed deprecated `gemini-1.5-flash*` 404 candidates.
- **Interview Answer Quality:** Structured the interview copilot prompt (`Say aloud` → `Optimal Solution` → `Complexity & Edge Cases`) for crisp, candidate-ready answers.

## [0.2.31] - 2026-12-29
### Changed
- Replaced `qwen2.5-coder` defaults with `gemma3:4b` (light / 8GB), `gemma3:12b` (balanced / 16GB), and `gemma3:27b` (performance / 32GB+) across hardware recommendations, desktop defaults, and Settings model selector for native multimodal vision + reasoning + coding.
- Updated `scripts/finetune_3rdeye_colab.ipynb` base model to `unsloth/gemma-3-4b-it-bnb-4bit`.

## [0.2.30] - 2026-12-28

### Fixed & Improved
- **Smart Model & Provider Switching (`⌘⌥P` / `Ctrl+Alt+P` + Settings Dropdown)**:
  - `⌘⌥P` now cycles cleanly across `auto`, every installed local Ollama model (`qwen2.5-coder:3b`, `vega:latest`, `gemma3:4b`, etc.), and configured cloud providers, displaying the active model right in the HUD header.
  - Replaced the plain `Active Model` text box in Settings with a dropdown listing all installed Ollama models plus recommended multimodal M1 8GB models (`gemma3:4b`, `qwen2.5vl:3b`, `qwen2.5-coder:3b`).
- **Simultaneous Audio + Screen Fusion & `vega` Tuning**:
  - Updated `LiveContextEngine` prompts to explicitly combine spoken audio context + screen content on every solve, and tuned `OllamaAdapter` (`repeat_penalty: 1.15`, `temperature: 0.2`) while respecting the user's selected model (`vega:latest`, `qwen2.5-coder:3b`, `gemma3:4b`) first.

## [0.2.29] - 2026-12-28

### Improved
- **Gemini-Live Speed for Local M1 8GB Ollama**:
  - Added background `warmUp()` on startup so the local model stays pre-loaded in unified RAM (`keep_alive: "10m"`).
  - Tuned `OllamaAdapter` (`num_ctx: 4096`, `num_predict: 450`, `temperature: 0.15`) and compacted `LiveContextEngine` prompts (`1600`-char OCR cap, `2`-turn prior summary, `450`-char transcript) so first-token streaming starts in ~400–900ms instead of stalling on large prefills.
  - Expanded `GeminiAdapter` fallback candidates (`gemini-2.0-flash-lite`, `gemini-1.5-flash-latest`).

## [0.2.28] - 2026-12-28

### Fixed
- **Fixed Local Ollama Not Seeing Screen Code (macOS Vision OCR Fix)**:
  - Replaced `swift`/`swiftc` OCR (which failed silently on macOS machines with Xcode CLT / SDK version mismatches) with native `/usr/bin/osascript -l JavaScript` (`VNImageRequestHandler` + `VNRecognizeTextRequest`), which works out-of-the-box on every Mac with zero compiler dependencies so local models (`qwen2.5-coder:3b`, `gemma3:4b`) always read the code on screen.
- **Technical Copilot Focus**: Updated the system prompt so the assistant never critiques candidate engagement/tone and always outputs direct technical solutions, optimal code, and complexity.

## [0.2.27] - 2026-12-28

### Fixed & Added
- **Fixed `AI Error: Gemini 404` Blocking Local Ollama Fallback**:
  - `OllamaAdapter` now automatically catches `400 multimodal not supported` (e.g. when `vega:latest` receives an image) and retries text-only on your fast local coding model (`qwen2.5-coder:3b`).
  - `LiveContextEngine` now runs fast ~80ms macOS Vision OCR in `auto` mode too so local Ollama always has extracted screen text on fallback.
  - Expanded `GeminiAdapter` model fallback list (`gemini-2.5-flash` → `gemini-2.5-flash-lite` → `gemini-2.0-flash` → `gemini-1.5-flash`).
- **Switch AI Provider / Model Shortcut (`⌘⌥P` / `Ctrl+Alt+P`)**: Added `cycleProvider` global shortcut to switch between `auto → ollama → gemini → claude → openai` directly on the fly.

## [0.2.26] - 2026-12-28

### Fixed
- **Fixed Friend Mode & Duo Sharing Audio + Tunnel Reliability**:
  - Wired `pushFriendAudioChunk` from `useVoiceContext` to `FriendShareServer` and added an optional **"Listen to Host Audio: ON/OFF"** toggle in the friend browser viewer (`EventSource('/audio-stream')` + Web Audio WAV playback).
  - Passed `/opt/homebrew/bin` & `/usr/local/bin` in `PATH` when spawning `cloudflared` and `ngrok`.
  - Handled `204` empty frames and transient tunnel-warmup errors in `claimViewer()` so the viewer keeps polling cleanly instead of getting stuck.

## [0.2.25] - 2026-12-28

### Fixed
- **Fixed Auto Mode Bypassing Local Ollama When `claude`/`codex` CLI Is Installed**:
  - Updated `AutoModeRouter` priority in `auto` mode to try streaming local `ollama` **before** non-streaming `claude-cli` / `codex-cli` subprocesses when cloud API keys are absent or exhausted.
  - Added `vega` (`vega:latest` / `qwen2vl`) to `OllamaAdapter` vision model detection.

## [0.2.24] - 2026-12-28

### Added
- **Quick Restart Shortcut (`⌘⌥R` / `Ctrl+Alt+R`)**: Added a global `restartApp` shortcut (plus a **Restart 3rdeye** tray menu item) that immediately relaunches the application (`app.relaunch()`) if anything gets stuck.

## [0.2.23] - 2026-12-28

### Fixed
- **Fixed Intermittent Local Ollama Failures (`404` Tag Mismatch & Mid-Stream Aborts)**:
  - Fixed `OllamaAdapter` resolving `"qwen2.5-coder:7b"` when only `"qwen2.5-coder:3b"` was installed (causing `404 model not found`); `resolveInstalled` now always returns the exact installed tag.
  - Added `gemma3` (`gemma3:4b`) to `OllamaAdapter` vision model matching and passed `"gemma3:4b"` from `LiveContextEngine`.
  - Replaced the total-body `60s` abort timeout with a `45s` first-byte/header timeout so long local streams never get aborted mid-answer, and raised `/api/tags` probe timeout to `3s` with `15s` caching so busy local models don't fail availability checks.

## [0.2.22] - 2026-12-28

### Fixed & Improved
- **Hardened macOS Panel Stealth**: Configured the HUD as a titleless `panel` (`NSPanel`) with `setWindowButtonVisibility(false)`, `setContentProtection(true)`, `skipTaskbar: true`, and `app.dock?.hide()`.
- **Fixed `$O(1)$` LaTeX Math Rendering & Prompt**: `MarkdownView` now strips/formats `$...$` and `$$...$$` math cleanly (converting `\log`, `\times`, `\le`, `\ge`, `\rightarrow` to Unicode), and the system prompt instructs models to write plain complexity (`O(1)`, `O(n log n)`) instead of LaTeX dollar signs.
- **Focused Continuous Follow-Ups & Duplicate Turn Guard**: `LiveContextEngine` now highlights the latest spoken utterance (`Latest Spoken Input`) so follow-up prompts extend the previous answer rather than repeating earlier turns, and `HudView` deduplicates identical consecutive turns and isolates pane scrolling (`overscrollBehavior: "contain"`).

## [0.2.21] - 2026-12-28

### Added & Improved
- **Persistent Scrollable Conversation Thread & Follow-Up Memory**:
  - `HudView` now keeps a scrollable multi-turn conversation thread (`turns[]`, up to 15 turns) instead of overwriting prior answers, so you can scroll back up/down (`⌘⌥↑↓` or `⌘⌥I` mouse mode) across the entire interview.
  - `LiveContextEngine` now remembers recent Q&A turns (`conversationHistory`) so follow-up questions build directly on your previous solution instead of starting over from scratch.
  - Smart auto-scroll only advances when you're near the bottom or a new turn begins, never yanking your scroll position while reading earlier turns.

## [0.2.20] - 2026-12-28

### Improved
- **Single-Screen Guarantee for Friend/Duo Share URL**: Opening the shareable URL in multiple tabs or windows now cleanly transfers the active viewer session to the newest tab (`POST /claim-viewer`), pauses background tabs with a **"Resume Here"** overlay, caches `/frame.jpg` for 500ms server-side, and enforces an exclusive screen-sharer lease (`409` on concurrent sharers + `/release-share` on stop/unload) so only **one** screen is ever shown without flickering or wasted bandwidth.

## [0.2.19] - 2026-12-28

### Added & Improved
- **System Readiness Checklist in Settings**: Added a visual 8-point checklist card with progress bar at the top of Settings showing live status for Screen Recording, Microphone, Global Shortcuts, Local Ollama Server, Local AI Model, Voice Transcription, AI Provider, and Onboarding — with 1-click **Grant Permissions** and **Run Live Check**.
- **Hidden 3rd Backup API Keys**: Added collapsible 3rd reserve API key fields (`geminiBackup2`, `claudeBackup2`, `openaiBackup2`) hidden by default behind a toggle so token-heavy sessions have 3 levels of cloud keys before falling back to local Ollama.

## [0.2.18] - 2026-12-28

### Added & Fixed
- **Toggle Mouse Interaction on HUD (`⌘⌥I` / `Ctrl+Alt+I`)**: Added `toggleMouse` shortcut so you can toggle HUD click-through off whenever you want to scroll, click, or select/copy text with your mouse (`Mouse ON` badge in header).
- **1-Click "Verify Everything (Screen, Ollama, Voice)"**: Added a real end-to-end diagnostic check in Settings that tests Screen Capture, runs a live `POST /api/chat` inference test on Local Ollama, and checks Voice/Whisper readiness with exact latency and errors.
- **Fixed Ollama Launch PATH & Low-End Open-Weight Multimodal Model (`gemma3:4b`)**: Fixed `ensureOllamaRunning()` failing to find `/opt/homebrew/bin/ollama` when launched from `/Applications`, and updated light/balanced vision recommendations to Google's open-weight `gemma3:4b` (3.3GB).
- **Fixed Voice Queue & Stuck "Transcribing audio..."**: Lowered voice trigger to `>= 2 words` or `?` (`2.5s` cooldown), queued `pendingVoiceSolve` if a solve is already in flight, and always reset status cleanly if audio was silence/error.

## [0.2.17] - 2026-12-28

### Fixed & Added
- **Fixed Stuck "Listening" Audio Pipeline**:
  - Added Electron `session.defaultSession` media permission handlers so `getUserMedia` is always allowed in the non-focusable HUD window.
  - Added automatic `AudioContext.resume()` keep-alive in `useVoiceContext` so audio capture never stays suspended in a background/unfocused HUD.
  - Lowered VAD threshold (`0.004` RMS, `0.35s` min speech) and voice auto-trigger threshold (`>= 3 words` or `?`, `3.5s` cooldown) for responsive Gemini-Live-like turns.
  - Added explicit `Mic Error` and missing-transcriber status messages instead of failing silently.
- **1-Click Local Whisper Installer (`whisper-cpp` + `ggml-tiny.en`)**: Added `whisper:install` and `whisperReady` status in Settings so users can install offline local Whisper with one click (with `gemini-2.5-flash` / OpenAI `whisper-1` fallback).

## [0.2.16] - 2026-12-28

### Improved
- **2-Line Rolling Transcript Bar**: Upgraded the top audio bar in the HUD to a 2-line rolling transcript (`Audio:` / `Transcribing:`) showing recent spoken phrases from both interviewer and candidate.
- **Full-Size Duo Screen + Separate Friend Chat Box**: Separated Friend Chat into its own compact box below Friend's Screen in Duo Mode so the shared screen fills the top area at full size without being shrunk by chat messages.

## [0.2.15] - 2026-12-28

### Added & Fixed
- **Primary + Backup API Keys (Zero-Downtime Fallback)**: Added optional Backup API keys for Gemini, Claude, and OpenAI in Settings; adapters automatically fail over from Primary → Backup → next provider → local Ollama.
- **Fixed Local Ollama Screen Context & Speed**: Extracted macOS Swift Vision OCR whenever `ollama` is selected or used as fallback (even if cloud keys are saved), and routed OCR-equipped prompts to the fast local coding/text model instead of slow `moondream` vision.
- **Live Transcribing Status & Interview Copilot Prompt**: The HUD header and ticker now display `Transcribing...` in real time during speech capture, and the interview prompt leads with a crisp 1-sentence intuition to say aloud followed by optimal code and complexity.

## [0.2.14] - 2026-12-28

### Improved
- **Full Readable Markdown Rendering**: Upgraded `MarkdownView` to render Markdown tables (horizontally scrollable via `⌘⌥←→` / `Ctrl+Alt+←→`), numbered lists (`1.`), blockquotes (`>`), horizontal rules (`---`), `h1`–`h4` headings, italic text, links, and unclosed/streaming fenced code blocks cleanly in real time.

## [0.2.13] - 2026-12-28

### Added & Improved
- **On-the-Fly Audio Prompt (`⌘⌥A` / `Ctrl+Alt+A`) & Live Toggle (`⌘⌥L`)**: Added a dedicated `askAudio` shortcut, Tray item, and Settings **"Process Audio Prompt"** button to immediately answer using your audio context. Pressing `⌘⌥L` / `Ctrl+Alt+L` now toggles Autonomous Live Mode on the fly (and automatically unfreezes if paused).
- **Clear HUD Activity States**: The HUD header now distinctly shows `Autonomous • Listening`, `Processing...`, `Responding...` (streaming), `Frozen`, or `Manual`.
- **Guaranteed Local Ollama Fallback**: If cloud/auto providers fail at runtime, `LiveContextEngine` ensures local Ollama is running and retries locally with `ollama`.

## [0.2.12] - 2026-12-28

### Fixed & Improved
- **Eliminated Duplicate Auto-Screen Responses**: Removed pixel-hash `auto-screen` polling triggers that regenerated the same answer repeatedly when nothing changed. Screen capture now solves on `Ctrl+Alt+Enter` / `⌘⌥↵` or when **new** spoken audio context arrives (with transcript deduplication).
- **Horizontal Scrolling Inside HUD (`⌘⌥←→` / `Ctrl+Alt+←→`)**: Added `scrollLeft` and `scrollRight` global shortcuts so wide code blocks (`<pre>`) and content inside the click-through HUD can be scrolled left and right smoothly.
- **Live Ollama Running & Model Detection**: `hardware:inspect` now probes `127.0.0.1:11434/api/tags` directly, auto-starts Ollama if installed, and clearly displays `"Ollama is running • Ready (...)"` with installed models in Settings.

## [0.2.11] - 2026-12-28

### Added & Fixed
- **Dedicated Friend Mode (`Friend PC + Chat`)**: Added a dedicated `friend` HUD layout showing the friend's live PC screen on the top half and the friend's real-time chat messages on the bottom half (scrollable with `Alt+Up/Down`, formatted with Markdown), plus restored `Friend Mode (Screen + Chat)` in `cycleMode` and the system tray menu.

## [0.2.10] - 2026-12-28

### Fixed & Improved
- **Reliable Mode Switching (`Interview` / `Duo` / `General`)**: Fixed `autoShowDuo` locking the HUD in Duo view after receiving a friend note/frame, simplified `cycleMode` to cycle cleanly across `interview → duo → general`, and added a **Switch Mode** submenu to the system tray.
- **Much Faster Duo & Auto Responses**: `AutoModeRouter` now probes providers lazily (eliminating 1–2s of sequential CLI/Ollama checks before calling Gemini/Claude/OpenAI), skips `ensureOllama()` when cloud keys are active, caches Ollama `/api/tags` + keeps models warm (`keep_alive: "10m"`), and uses a 1.2s shared `1280×720` JPEG cache in Duo mode.

## [0.2.9] - 2026-12-28

### Added & Improved
- **Real-Time Token Streaming (Gemini Live Speed)**: Added `generateStream` across `OllamaAdapter`, `GeminiAdapter`, `ClaudeAdapter`, `OpenAIAdapter`, and `AutoModeRouter` so answers stream word-by-word directly into the HUD without a blocking "Processing..." screen.
- **Whisper + VAD Audio Pipeline**: Added 16kHz mono WAV Voice Activity Detection in `useVoiceContext` and `transcriber.ts` supporting local Whisper (`whisper-cli`, `mlx_whisper`, `whisper`), OpenAI `whisper-1`, and Gemini native audio transcription, with automatic voice-triggered solving.
- **Faster Screen & OCR Pipeline**: Lowered screen-diff polling to 1.6s (4.5s cooldown) and compiled a cached native macOS Swift Vision OCR binary for ~80ms local text extraction.

## [0.2.8] - 2026-12-28

### Added & Fixed
- **Markdown + Code Block Rendering**: Added `MarkdownView` in the HUD to render headings, bullet lists, inline code, bold text, and syntax-bordered code blocks cleanly.
- **Live Animated HUD Header & Mic Ticker**: Added pulsing waveform bars (`Listening + Screen`, `Processing...`, `Frozen`) and a live microphone transcript ticker in the HUD header.
- **Fixed Ollama `404` on `/api/chat`**: `OllamaAdapter.isAvailable()` now verifies at least one model is pulled in `/api/tags` before routing.

## [0.2.7] - 2026-12-28

### Fixed
- **Eliminated Post-Capture Freeze**: Added `AbortSignal.timeout(25000)` to all cloud/local AI `fetch()` calls, a 32s `solving` watchdog in `LiveContextEngine.solve()`, and skipped slow Swift OCR when multimodal cloud APIs (Gemini/Claude/OpenAI) are configured.
- **Gemini Model Reliability**: Added `gemini-2.5-flash` → `gemini-2.0-flash` fallback and multi-part text joining in `GeminiAdapter`.

## [0.2.6] - 2026-12-28

### Fixed
- **Black Screen Fix**: Matched `desktopCapturer` to the primary `display_id`, added black-frame detection (`isBlackBitmap`), and added automatic macOS `screencapture` fallback.
- **Reliable Interview AI Prompting**: Added built-in macOS Vision OCR (`VNRecognizeTextRequest`) so text-only local models (`qwen2.5-coder:3b`) read on-screen coding problems & text accurately, plus automatic `ensureOllamaRunning()` wake-up before solving.

## [0.2.5] - 2026-12-28

### Fixed
- **AI Responses & Model Detection**: `OllamaAdapter` now queries `/api/tags` and automatically falls back to any installed local model (e.g. `qwen2.5-coder:3b`) instead of failing when `llama3.2-vision:11b` or `7b` is absent.
- **API Keys & CLI Detection UI**: Added Gemini, Claude, and OpenAI API key inputs plus live detection badges for `Ollama`, `Claude CLI`, `Codex CLI`, and `Gemini CLI` in Settings.
- **Two-Way Friend Screen**: HUD now auto-switches to show the Friend's View + Chat pane as soon as your friend shares their screen or sends a message, and warns if opened over insecure `http://` LAN instead of the `https://` Public URL.

## [0.2.4] - 2026-12-28

### Changed
- Switched macOS `.pkg` installer target to native Apple Silicon (`arm64`) for a smaller, faster `3rdeye-0.2.4-arm64.pkg` package.

## [0.2.3] - 2026-12-28

### Fixed
- Skipped `afterPack` ad-hoc `codesign` on `@electron/universal` `-temp` staging directories so universal `.pkg` builds cleanly and signs the final merged `3rdeye.app`.

## [0.2.2] - 2026-12-28

### Fixed
- Switched macOS `.pkg` target to `universal` (Apple Silicon + Intel in one installer) to avoid parallel `PkgTarget` temp-file race in `electron-builder`.

## [0.2.1] - 2026-12-28

### Fixed
- Replaced unsupported `pkg.readme` with `pkg.conclusion` in `apps/desktop/package.json` to match `electron-builder` 26 `PkgOptions` schema.

## [0.2.0] - 2026-12-28

### Added
- **macOS `.pkg` Installer Wizard**: Native step-by-step installer (**Introduction → Read Me → Licence → Destination → Install → Summary**) alongside `.dmg`, `.zip`, and Windows `.exe`.
- **Zero-Trace Clean Uninstaller**: Added `scripts/uninstall.sh` (macOS) and `scripts/uninstall.ps1` (Windows) + in-app copyable command to remove the app, caches, preferences, and downloaded models completely.
- **Rust Local Model Bridge & TypeHuman (.th)**: Added `RustLocalAdapter` (`mistral.rs` / `llama-server` on `127.0.0.1:1234`) in `@3rdeye/ai-core` and highlighted **TypeHuman (.th)** orchestration on the Next.js web page.

## [0.1.14] - 2026-12-28

### Fixed
- Auto-starts `ollama serve` and pulls the recommended model automatically via Ollama's HTTP `/api/pull` endpoint during setup/onboarding (with ready detection via `/api/tags`).
- Added a one-click **Grant All Permissions** button in First-Run Onboarding requesting Screen Recording, Microphone, and Accessibility upfront.

## [0.1.13] - 2026-12-28

### Fixed
- Switched Mode shortcut to `⌘⌥/` (`Ctrl+Alt+/`) and Hide/Show to `⌘⌥\` (`Ctrl+Alt+\`) so macOS never triggers Minimize All (`⌘⌥M`) or Hide Others (`⌘⌥H`).
- Chained Friend Mode frame loading (`onload`/`onerror`) so slow tunnel connections never abort frames, and added macOS Screen Recording permission status + warning in Settings & HUD.

## [0.1.12] - 2026-12-28

### Fixed
- Fixed `dist:mac` script (`electron-builder --mac`) so both `.dmg` and `.zip` are built and uploaded for `electron-updater` auto-updates.
- Added OS-level `hudWindow.setOpacity()` and conflict-free opacity hotkeys (`⌘⌥[` / `⌘⌥]` on macOS, `Ctrl+Alt+[` / `]` on Windows) for smooth live transparency control.

## [0.1.11] - 2026-12-28

### Fixed
- Fixed Settings scrolling (`height: 100vh; overflowY: auto`) and auto-migrated legacy `Control+Alt` shortcuts to `Cmd+Option` on load.
- Auto-starts `ollama serve` in the background if not running when clicking **Pull** in Settings.
- Removed `backdropFilter` blur on the HUD and lowered default opacity to `28%` (adjustable `10%–90%`) so the screen behind the HUD is crystal-clear.

## [0.1.10] - 2026-12-28

### Fixed
- Upgraded GitHub Actions (`actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, `actions/download-artifact@v8`) and replaced `softprops/action-gh-release@v2` with `gh release create` to eliminate Node.js 20 deprecation warnings.

## [0.1.9] - 2026-12-28

### Fixed
- Added `stop(silent = true)` on `will-quit` in `apps/desktop/electron/main.ts` and `friendServer.ts` to prevent any shutdown IPC error.
- Added a 4-step First-Run Onboarding Checklist in `SettingsView.tsx` and integration tests for `FriendShareServer` (viewer, notes, friend screen frames, and auth).

## [0.1.8] - 2026-12-28

### Fixed
- Added macOS `.zip` target alongside `.dmg` in `apps/desktop/package.json` and `release.yml` so `electron-updater` auto-updates work without `ZIP file not provided` errors.
- Added two-way Friend Screen sharing (`/friend-frame`) + live chat together in the **Duo Mode** HUD top pane.
- Fixed duplicate modifier display (`Shift + Shift`) in the Settings shortcut tester.

## [0.1.7] - 2026-12-28

### Fixed
- Added Homebrew/local paths (`/opt/homebrew/bin`, `/usr/local/bin`) to `process.env.PATH` on macOS GUI launch so `ollama`, `brew`, `cloudflared`, `claude`, and `codex` are detected inside the `.dmg` app.
- Added live `friend:state-updated` subscription + Copy buttons in Settings and automatic free `localhost.run` SSH tunnel fallback when `cloudflared` is not installed.

## [0.1.6] - 2026-12-28

### Fixed
- Fixed `TypeError: Object has been destroyed` on app quit by guarding `webContents.send()` with `safeSend()`.
- Switched macOS default global shortcuts to `Cmd+Option` (`CommandOrControl+Alt`) so they don't conflict with macOS Spaces/Mission Control `Ctrl+Option+Arrows`.
- Lowered default HUD opacity to `52%` with lighter blur (`5px`) so the background screen remains clearly visible, and added a live **HUD Transparency** slider in Settings.

## [0.1.5] - 2026-12-28

### Fixed
- Fixed transparent rounded corners on `apps/desktop/build/icon.png` (removed white corner artifacts in `.dmg` and macOS Dock/Applications).
- Added `afterPack` ad-hoc `codesign` hook for macOS Apple Silicon so downloaded `.dmg` builds are properly signed.

## [0.1.4] - 2026-12-28

### Fixed
- Tracked `apps/desktop/build/` (`icon.png`, `icon.svg`, `license.txt`) in git so Windows NSIS `.exe` and macOS `.dmg` installers include the app icon and T&C/Privacy license wizard.

## [0.1.3] - 2026-12-28

### Fixed
- Fixed `release.yml` working directory (`working-directory: apps/desktop`) and `CSC_IDENTITY_AUTO_DISCOVERY=false` so macOS `.dmg` and Windows `.exe` installers are reliably built and uploaded to GitHub Releases.

## [0.1.2] - 2026-12-28

### Fixed
- Added `actions/checkout@v4` to the `publish-release` job in `.github/workflows/release.yml` so `CHANGELOG.md`, `RELEASE_NOTES.md`, and `README.md` are attached alongside the `.dmg` and `.exe` installers.

## [0.1.1] - 2026-12-28

### Added
- **Freeze / Pause Toggle (`Ctrl+Alt+F` / `⌃⌥F`)**: Pauses background screen-diff polling and microphone listening to save battery, CPU, and API usage while keeping one-shot manual solve (`Ctrl+Alt+Enter`) available.
- **Frozen HUD Indicator & Settings Toggle**: Shows `Frozen (0% bg)` in the HUD header and a Freeze toggle in Settings.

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
