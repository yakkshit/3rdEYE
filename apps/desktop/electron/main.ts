import {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  Menu,
  screen,
  session,
  shell,
  systemPreferences,
  Tray,
  nativeImage,
} from "electron";
import { autoUpdater } from "electron-updater";
import { exec } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  DEFAULT_SHORTCUTS,
  getAvailableModelTargets,
  getRecommendedModelCatalog,
  normalizeModelPullTarget,
  recommendOllamaModels,
  type AppSettings,
  type HardwareSpec,
  type HudMode,
  type ProviderId,
  type UpdateState,
} from "@3rdeye/shared";
import { OllamaAdapter } from "@3rdeye/ai-core";
import { FriendShareServer } from "./friendServer";
import { LiveContextEngine } from "./liveEngine";

const execAsync = promisify(exec);

// macOS GUI apps launched from Finder/Applications don't inherit Homebrew/local PATH
if (process.platform === "darwin") {
  const home = os.homedir();
  const extraPaths = [
    "/opt/homebrew/bin",
    "/opt/homebrew/sbin",
    "/usr/local/bin",
    `${home}/.local/bin`,
    `${home}/.bun/bin`,
    `${home}/.npm-global/bin`,
  ];
  const current = process.env.PATH ?? "/usr/bin:/bin:/usr/sbin:/sbin";
  process.env.PATH = [...extraPaths, current].join(":");
}

const DEFAULT_SETTINGS: AppSettings = {
  onboardingComplete: false,
  acceptedTerms: false,
  mode: "interview",
  provider: "auto",
  model: "gemma3:4b",
  ollamaBaseUrl: "http://127.0.0.1:11434",
  ollamaBackupUrl: "",
  whisperLanguage: "en",
  liveModeEnabled: true,
  autoSolveEnabled: false,
  webSearchEnabled: true,
  frozen: false,
  hudOpacity: 0.28,
  autoUpdate: true,
  includeAudioInFriendShare: false,
  tunnelProvider: "localhost.run",
  shortcuts: DEFAULT_SHORTCUTS,
  apiKeys: {},
};

let hudWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let settings: AppSettings = { ...DEFAULT_SETTINGS };
let liveEngine: LiveContextEngine | null = null;
let friendServer: FriendShareServer | null = null;
let hudMouseInteractive = false;
let updateState: UpdateState = {
  status: "idle",
  currentVersion: app.getVersion(),
};

function getSettingsPath(): string {
  return path.join(app.getPath("userData"), "settings.json");
}

function loadSettings(): AppSettings {
  try {
    const raw = fs.readFileSync(getSettingsPath(), "utf-8");
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      shortcuts: { ...DEFAULT_SHORTCUTS, ...(parsed.shortcuts ?? {}) },
    };
    // Migrate legacy shortcuts that conflicted with macOS Spaces / Minimize / Hide Others
    if (
      merged.shortcuts.scrollUp === "Control+Alt+Up" ||
      merged.shortcuts.cycleMode === "CommandOrControl+Alt+M" ||
      merged.shortcuts.toggleHud === "CommandOrControl+Alt+H"
    ) {
      merged.shortcuts = { ...DEFAULT_SHORTCUTS };
    }
    if (merged.hudOpacity === 0.88) {
      merged.hudOpacity = DEFAULT_SETTINGS.hudOpacity;
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function safeSend(
  win: BrowserWindow | null,
  channel: string,
  ...args: unknown[]
): void {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send(channel, ...args);
  }
}

function saveSettings(next: AppSettings): void {
  settings = next;
  fs.mkdirSync(path.dirname(getSettingsPath()), { recursive: true });
  fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), "utf-8");
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.setOpacity(Math.min(1, Math.max(0.1, settings.hudOpacity)));
  }
  safeSend(hudWindow, "settings:updated", settings);
  safeSend(settingsWindow, "settings:updated", settings);
}

function getAppUrl(hashRoute: string): string {
  if (process.env.VITE_DEV_SERVER_URL) {
    return `${process.env.VITE_DEV_SERVER_URL}#${hashRoute}`;
  }
  return `file://${path.join(__dirname, "../dist/index.html")}#${hashRoute}`;
}

function createHudWindow(): void {
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.workAreaSize;
  const hudWidth = Math.min(440, Math.round(width * 0.34));
  const hudHeight = Math.round(height * 0.92);

  hudWindow = new BrowserWindow({
    width: hudWidth,
    height: hudHeight,
    x: width - hudWidth - 16,
    y: Math.round((height - hudHeight) / 2),
    title: "",
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: false,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const enforceStealth = () => {
    if (!hudWindow || hudWindow.isDestroyed()) return;
    hudWindow.setContentProtection(true);
    if (process.platform === "darwin") {
      hudWindow.setWindowButtonVisibility(false);
      hudWindow.setHiddenInMissionControl(true);
    }
    hudWindow.setAlwaysOnTop(true, "screen-saver", 1);
    hudWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  };
  enforceStealth();
  hudWindow.once("ready-to-show", enforceStealth);
  hudWindow.on("show", enforceStealth);
  // Click-through: mouse stays on the real-time screen underneath
  hudWindow.setIgnoreMouseEvents(true, { forward: true });
  hudWindow.setOpacity(Math.min(1, Math.max(0.1, settings.hudOpacity)));

  const keepHudOnPrimary = () => {
    if (!hudWindow || hudWindow.isDestroyed()) return;
    const primary = screen.getPrimaryDisplay();
    const { width: pw, height: ph } = primary.workAreaSize;
    const [hwWidth = 420, hwHeight = 600] = hudWindow.getSize();
    hudWindow.setPosition(
      primary.workArea.x + pw - hwWidth - 16,
      primary.workArea.y + Math.round((ph - hwHeight) / 2)
    );
  };
  screen.on("display-added", keepHudOnPrimary);
  screen.on("display-removed", keepHudOnPrimary);

  hudWindow.loadURL(getAppUrl("/hud"));
}

function openSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 860,
    height: 680,
    title: "3rdeye — Setup & Settings",
    backgroundColor: "#09090b",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  settingsWindow.setContentProtection(true);
  settingsWindow.loadURL(getAppUrl("/settings"));
  settingsWindow.on("closed", () => {
    settingsWindow = null;
  });
}

function moveHud(dx: number, dy: number): void {
  if (!hudWindow || hudWindow.isDestroyed()) return;
  const [x = 0, y = 0] = hudWindow.getPosition();
  hudWindow.setPosition(x + dx, y + dy);
}

function registerShortcuts(): void {
  globalShortcut.unregisterAll();
  const s = settings.shortcuts;

  globalShortcut.register(s.toggleHud, () => {
    if (!hudWindow) return;
    if (hudWindow.isVisible()) {
      hudWindow.hide();
    } else {
      hudWindow.showInactive();
    }
  });

  globalShortcut.register(s.toggleMouse, () => {
    if (!hudWindow || hudWindow.isDestroyed()) return;
    hudMouseInteractive = !hudMouseInteractive;
    hudWindow.setIgnoreMouseEvents(!hudMouseInteractive, { forward: true });
    hudWindow.setFocusable(hudMouseInteractive);
    if (hudMouseInteractive) {
      hudWindow.focus();
    }
    safeSend(hudWindow, "hud:mouse-mode", hudMouseInteractive);
  });

  globalShortcut.register(s.scrollUp, () => {
    safeSend(hudWindow, "hud:scroll", -140);
  });

  globalShortcut.register(s.scrollDown, () => {
    safeSend(hudWindow, "hud:scroll", 140);
  });

  globalShortcut.register(s.scrollLeft, () => {
    safeSend(hudWindow, "hud:scroll-x", -160);
  });

  globalShortcut.register(s.scrollRight, () => {
    safeSend(hudWindow, "hud:scroll-x", 160);
  });

  globalShortcut.register(s.moveUp, () => moveHud(0, -40));
  globalShortcut.register(s.moveDown, () => moveHud(0, 40));
  globalShortcut.register(s.moveLeft, () => moveHud(-40, 0));
  globalShortcut.register(s.moveRight, () => moveHud(40, 0));

  globalShortcut.register(s.captureAndSolve, () => {
    safeSend(hudWindow, "hud:solve-now");
    void liveEngine?.solve("manual");
  });

  globalShortcut.register(s.askAudio, () => {
    safeSend(hudWindow, "hud:ask-audio");
    void liveEngine?.solve("voice");
  });

  globalShortcut.register(s.toggleLiveMode, () => {
    const nextLive = !settings.liveModeEnabled;
    saveSettings({
      ...settings,
      liveModeEnabled: nextLive,
      frozen: nextLive ? false : settings.frozen,
    });
  });

  globalShortcut.register(s.toggleFreeze, () => {
    saveSettings({ ...settings, frozen: !settings.frozen });
  });

  globalShortcut.register(s.opacityUp, () => {
    const next = Math.min(0.95, Number((settings.hudOpacity + 0.08).toFixed(2)));
    saveSettings({ ...settings, hudOpacity: next });
  });

  globalShortcut.register(s.opacityDown, () => {
    const next = Math.max(0.1, Number((settings.hudOpacity - 0.08).toFixed(2)));
    saveSettings({ ...settings, hudOpacity: next });
  });

  globalShortcut.register(s.cycleMode, () => {
    const order: HudMode[] = ["interview", "duo", "friend", "general"];
    const idx = order.indexOf(settings.mode);
    const nextMode = order[(idx + 1) % order.length] ?? "interview";
    saveSettings({ ...settings, mode: nextMode });
  });

  globalShortcut.register(s.cycleProvider, () => {
    void (async () => {
      let ollamaModels: string[] = [];
      try {
        const res = await fetch("http://127.0.0.1:11434/api/tags", {
          signal: AbortSignal.timeout(800),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            models?: Array<{ name?: string }>;
          };
          ollamaModels = (data.models ?? [])
            .map((m) => m.name ?? "")
            .filter((n) => Boolean(n) && !/embed/i.test(n));
        }
      } catch {
        // ignore if Ollama offline
      }

      const checkCli = (bin: string) =>
        new Promise<boolean>((resolve) => {
          const cmd = process.platform === "win32" ? `where ${bin}` : `which ${bin}`;
          exec(cmd, { env: { ...process.env, PATH: `${process.env.PATH ?? ""}:/opt/homebrew/bin:/usr/local/bin:${os.homedir()}/.local/bin:${os.homedir()}/Library/pnpm` } }, (err) =>
            resolve(!err)
          );
        });
      const [claudeCli, codexCli, geminiCli] = await Promise.all([
        checkCli("claude"),
        checkCli("codex"),
        checkCli("gemini"),
      ]);

      const targets = getAvailableModelTargets({
        installedOllamaModels: ollamaModels,
        apiKeys: settings.apiKeys,
        availableClis: { claude: claudeCli, codex: codexCli, gemini: geminiCli },
        preferredModel: settings.model,
      });
      if (targets.length === 0) {
        safeSend(hudWindow, "live:status", "No active models ready — open Settings");
        return;
      }

      const curIdx = targets.findIndex(
        (t) =>
          t.provider === settings.provider &&
          (t.provider === "auto" || t.model === settings.model)
      );
      const next = targets[(curIdx + 1) % targets.length] ?? targets[0]!;
      const prevModel = settings.model;
      saveSettings({
        ...settings,
        provider: next.provider,
        model: next.model,
      });
      void switchOllamaModelSafely(prevModel, next.provider, next.model);
      safeSend(hudWindow, "live:status", `Switched to ${next.label}`);
    })();
  });

  globalShortcut.register(s.restartApp, () => {
    app.relaunch();
    app.exit(0);
  });
}

function createTray(): void {
  const icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setTitle("3rdeye");
  tray.setToolTip("3rdeye — Capture-Protected HUD");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "Show / Hide HUD",
        click: () => {
          if (hudWindow?.isVisible()) hudWindow.hide();
          else hudWindow?.showInactive();
        },
      },
      {
        label: "Switch Mode",
        submenu: [
          {
            label: "Interview Mode",
            click: () => saveSettings({ ...settings, mode: "interview" }),
          },
          {
            label: "Duo Mode (Friend + AI)",
            click: () => saveSettings({ ...settings, mode: "duo" }),
          },
          {
            label: "Friend Mode (Screen + Chat)",
            click: () => saveSettings({ ...settings, mode: "friend" }),
          },
          {
            label: "General Mode",
            click: () => saveSettings({ ...settings, mode: "general" }),
          },
        ],
      },
      {
        label: "Process Audio Prompt",
        click: () => {
          safeSend(hudWindow, "hud:ask-audio");
          void liveEngine?.solve("voice");
        },
      },
      {
        label: "Settings & Onboarding",
        click: () => openSettingsWindow(),
      },
      {
        label: "Check for Updates",
        click: () => {
          void checkForUpdates();
          openSettingsWindow();
        },
      },
      { type: "separator" },
      {
        label: "Restart 3rdeye",
        click: () => {
          app.relaunch();
          app.exit(0);
        },
      },
      { label: "Quit 3rdeye", click: () => app.quit() },
    ])
  );
}

function broadcastUpdateState(next: Partial<UpdateState>): void {
  updateState = { ...updateState, ...next, currentVersion: app.getVersion() };
  safeSend(settingsWindow, "updater:state", updateState);
  safeSend(hudWindow, "updater:state", updateState);
}

async function checkForUpdates(): Promise<UpdateState> {
  try {
    broadcastUpdateState({ status: "checking", error: undefined });
    await autoUpdater.checkForUpdates();
    return updateState;
  } catch (err) {
    broadcastUpdateState({
      status: "error",
      error: err instanceof Error ? err.message : "Failed to check updates",
    });
    return updateState;
  }
}

function setupAutoUpdater(): void {
  autoUpdater.autoDownload = settings.autoUpdate;

  autoUpdater.on("checking-for-update", () => {
    broadcastUpdateState({ status: "checking" });
  });
  autoUpdater.on("update-available", (info) => {
    broadcastUpdateState({ status: "available", availableVersion: info.version });
  });
  autoUpdater.on("update-not-available", () => {
    broadcastUpdateState({ status: "not-available" });
  });
  autoUpdater.on("download-progress", (progress) => {
    broadcastUpdateState({
      status: "downloading",
      progressPercent: Math.round(progress.percent),
    });
  });
  autoUpdater.on("update-downloaded", (info) => {
    broadcastUpdateState({ status: "downloaded", availableVersion: info.version });
  });
  autoUpdater.on("error", (err) => {
    broadcastUpdateState({ status: "error", error: err.message });
  });

  if (settings.autoUpdate && app.isPackaged) {
    void checkForUpdates();
  }
}

function detectHardwareSpec(): HardwareSpec {
  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model ?? "Unknown CPU";
  return {
    platform: process.platform as HardwareSpec["platform"],
    arch: process.arch,
    totalRamGb: Math.round(os.totalmem() / 1024 ** 3),
    cpuModel,
    cpuCores: cpus.length,
    hasAppleSilicon: process.platform === "darwin" && process.arch === "arm64",
  };
}

async function ensureOllamaRunning(): Promise<boolean> {
  const isUp = async () =>
    fetch("http://127.0.0.1:11434/api/tags", {
      signal: AbortSignal.timeout(1000),
    })
      .then((r) => r.ok)
      .catch(() => false);

  if (await isUp()) return true;

  try {
    const { spawn } = await import("node:child_process");
    const extraPath = `${process.env.PATH ?? ""}:/opt/homebrew/bin:/usr/local/bin`;
    const bin = ["/opt/homebrew/bin/ollama", "/usr/local/bin/ollama"].find((p) =>
      fs.existsSync(p)
    ) ?? "ollama";
    const srv = spawn(bin, ["serve"], {
      detached: true,
      stdio: "ignore",
      env: { ...process.env, PATH: extraPath },
    });
    srv.unref();
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (await isUp()) return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function switchOllamaModelSafely(
  prevModel: string,
  nextProvider: ProviderId,
  nextModel: string
): Promise<void> {
  liveEngine?.abortCurrentSolve();
  if (prevModel && prevModel !== nextModel) {
    await OllamaAdapter.unloadModel("http://127.0.0.1:11434", prevModel);
  }
  if (nextProvider === "ollama" || nextProvider === "auto") {
    void OllamaAdapter.warmUpModel("http://127.0.0.1:11434", nextModel);
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle("settings:get", () => settings);
  ipcMain.handle("settings:save", (_e, next: AppSettings) => {
    const prevModel = settings.model;
    const prevProvider = settings.provider;
    saveSettings(next);
    autoUpdater.autoDownload = next.autoUpdate;
    registerShortcuts();
    if (prevModel !== next.model || prevProvider !== next.provider) {
      void switchOllamaModelSafely(prevModel, next.provider, next.model);
    }
    return settings;
  });

  ipcMain.handle("hardware:inspect", async () => {
    const spec = detectHardwareSpec();
    const recommendation = recommendOllamaModels(spec);
    const checkBin = async (bin: string) => {
      try {
        const cmd = process.platform === "win32" ? "where" : "which";
        await execAsync(`${cmd} ${bin}`);
        return true;
      } catch {
        return false;
      }
    };

    const [ollamaInstalled, whisperCli, mlxWhisper, claudeCli, codexCli, geminiCli] =
      await Promise.all([
        checkBin("ollama"),
        checkBin("whisper-cli"),
        checkBin("mlx_whisper"),
        checkBin("claude"),
        checkBin("codex"),
        checkBin("gemini"),
      ]);

    const whisperModelPaths = [
      path.join(os.homedir(), ".cache", "whisper", "ggml-small.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-base.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-tiny.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-base.en.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-tiny.en.bin"),
      "/opt/homebrew/share/whisper-cpp/models/ggml-tiny.bin",
      "/opt/homebrew/share/whisper-cpp/models/ggml-tiny.en.bin",
    ];
    const foundWhisperFiles = whisperModelPaths
      .filter((p) => fs.existsSync(p))
      .map((p) => path.basename(p));
    const activeWhisperModel = foundWhisperFiles[0] ?? (mlxWhisper ? "mlx-whisper (tiny)" : null);
    const whisperReady = Boolean(
      mlxWhisper || (whisperCli && foundWhisperFiles.length > 0)
    );

    const screenAccess =
      process.platform === "darwin"
        ? systemPreferences.getMediaAccessStatus("screen")
        : "granted";
    const micAccess =
      process.platform === "darwin"
        ? systemPreferences.getMediaAccessStatus("microphone")
        : "granted";
    const accessibilityTrusted =
      process.platform === "darwin"
        ? systemPreferences.isTrustedAccessibilityClient(false)
        : true;

    let ollamaRunning = false;
    let installedModels: string[] = [];
    const ollamaUrls = [
      settings.ollamaBaseUrl || "http://127.0.0.1:11434",
      settings.ollamaBackupUrl || "",
    ]
      .map((u) => u.trim().replace(/\/+$/, ""))
      .filter((u, i, a) => Boolean(u) && a.indexOf(u) === i);

    const probeOllama = async (): Promise<void> => {
      for (const baseUrl of ollamaUrls) {
        try {
          const res = await fetch(`${baseUrl}/api/tags`, {
            signal: AbortSignal.timeout(1200),
          });
          if (res.ok) {
            ollamaRunning = true;
            const data = (await res.json()) as {
              models?: Array<{ name?: string }>;
            };
            installedModels = (data.models ?? [])
              .map((m) => m.name ?? "")
              .filter(Boolean);
            return;
          }
        } catch {
          // try backup URL
        }
      }
      ollamaRunning = false;
    };

    await probeOllama();
    const effectiveOllamaInstalled = ollamaInstalled || ollamaRunning;
    if (effectiveOllamaInstalled && !ollamaRunning) {
      await ensureOllamaRunning();
      await probeOllama();
    }

    const modelPulled = installedModels.length > 0;

    const availableClis = {
      claude: claudeCli,
      codex: codexCli,
      gemini: geminiCli,
    };

    return {
      spec,
      recommendation,
      catalog: getRecommendedModelCatalog(spec),
      availableTargets: getAvailableModelTargets({
        installedOllamaModels: installedModels,
        apiKeys: settings.apiKeys,
        availableClis,
        preferredModel: settings.model,
      }),
      ollamaInstalled: effectiveOllamaInstalled,
      ollamaRunning,
      installedModels,
      modelPulled,
      whisperReady,
      activeWhisperModel,
      whisperModels: foundWhisperFiles,
      availableClis,
      screenAccess,
      micAccess,
      accessibilityTrusted,
    };
  });

  ipcMain.handle("permissions:request-all", async () => {
    if (process.platform === "darwin") {
      try {
        await systemPreferences.askForMediaAccess("microphone");
      } catch {
        // ignore if already denied
      }
      systemPreferences.isTrustedAccessibilityClient(true);
      try {
        await desktopCapturer.getSources({
          types: ["screen"],
          thumbnailSize: { width: 1, height: 1 },
        });
      } catch {
        // triggers macOS Screen Recording prompt
      }
      if (systemPreferences.getMediaAccessStatus("screen") !== "granted") {
        await shell.openExternal(
          "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
        );
      }
    }
    return {
      screenAccess:
        process.platform === "darwin"
          ? systemPreferences.getMediaAccessStatus("screen")
          : "granted",
      micAccess:
        process.platform === "darwin"
          ? systemPreferences.getMediaAccessStatus("microphone")
          : "granted",
      accessibilityTrusted:
        process.platform === "darwin"
          ? systemPreferences.isTrustedAccessibilityClient(false)
          : true,
    };
  });

  ipcMain.handle("ollama:install", async () => {
    if (process.platform === "darwin") {
      try {
        await execAsync("brew install ollama");
        return { ok: true, method: "homebrew" };
      } catch (err) {
        return {
          ok: false,
          manualCommands: [
            "brew install ollama",
            "# Or download directly from https://ollama.com/download/mac",
          ],
          error: err instanceof Error ? err.message : "Install failed",
        };
      }
    }
    return {
      ok: false,
      manualCommands: [
        "winget install Ollama.Ollama",
        "# Or download directly from https://ollama.com/download/windows",
      ],
      error: "Run winget or the official Windows installer to complete setup.",
    };
  });

  ipcMain.handle("ollama:pull", async (_e, modelName: string) => {
    const target = normalizeModelPullTarget(modelName);
    if (!target) {
      return { ok: false, error: "Enter a model name or Hugging Face URL." };
    }
    try {
      const ready = await ensureOllamaRunning();
      if (!ready) {
        return {
          ok: false,
          manualCommand: `ollama serve & ollama pull ${target}`,
          error: "Could not start Ollama server automatically.",
        };
      }

      const res = await fetch("http://127.0.0.1:11434/api/pull", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: target, stream: false }),
        signal: AbortSignal.timeout(600000),
      });

      if (!res.ok) {
        return {
          ok: false,
          manualCommand: `ollama pull ${target}`,
          error: `Ollama pull returned ${res.status}: ${await res.text()}`,
        };
      }
      return { ok: true, normalizedModel: target };
    } catch (err) {
      return {
        ok: false,
        manualCommand: `ollama serve & ollama pull ${target}`,
        error: err instanceof Error ? err.message : "Failed to pull model",
      };
    }
  });

  ipcMain.handle("whisper:install", async (_e, requestedFile?: string) => {
    const allowed = new Set([
      "ggml-tiny.en.bin",
      "ggml-tiny.bin",
      "ggml-base.en.bin",
      "ggml-base.bin",
      "ggml-small.bin",
    ]);
    const fileName =
      requestedFile && allowed.has(requestedFile) ? requestedFile : "ggml-tiny.bin";
    const modelDir = path.join(os.homedir(), ".cache", "whisper");
    const modelPath = path.join(modelDir, fileName);
    const url = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${fileName}`;
    const manualCommands = [
      "brew install whisper-cpp",
      `mkdir -p "${modelDir}" && curl -fSL -o "${modelPath}" ${url}`,
    ];
    if (process.platform !== "darwin") {
      return {
        ok: false,
        manualCommands: ["pip install faster-whisper"],
        error: "Install faster-whisper or add an OpenAI/Gemini key for voice.",
      };
    }
    try {
      const extraPath = `${process.env.PATH ?? ""}:/opt/homebrew/bin:/usr/local/bin`;
      const hasWhisper = await new Promise<boolean>((resolve) => {
        exec("which whisper-cli", { env: { ...process.env, PATH: extraPath } }, (err) =>
          resolve(!err)
        );
      });
      if (!hasWhisper) {
        await execAsync("brew install whisper-cpp", {
          timeout: 180000,
          env: { ...process.env, PATH: extraPath },
        });
      }
      if (!fs.existsSync(modelPath)) {
        fs.mkdirSync(modelDir, { recursive: true });
        await execAsync(`curl -fSL -o "${modelPath}" ${url}`, { timeout: 300000 });
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        manualCommands,
        error: err instanceof Error ? err.message : "Whisper install failed",
      };
    }
  });

  ipcMain.handle("whisper:remove-model", async (_e, fileName: string) => {
    const safeName = path.basename(fileName);
    if (!safeName.endsWith(".bin")) {
      return { ok: false, error: "Invalid Whisper model filename." };
    }
    const targetPath = path.join(os.homedir(), ".cache", "whisper", safeName);
    try {
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to remove model",
      };
    }
  });

  ipcMain.handle("system:verify-all", async () => {
    const results: Array<{ name: string; ok: boolean; detail: string }> = [];

    // 1. Screen capture check
    const tScreen = Date.now();
    try {
      const cap = await liveEngine?.captureScreenBase64();
      if (cap?.base64) {
        const kb = Math.round((cap.base64.length * 3) / 4 / 1024);
        results.push({
          name: "Screen Capture",
          ok: true,
          detail: `Captured ${kb} KB JPEG in ${Date.now() - tScreen}ms`,
        });
      } else {
        results.push({
          name: "Screen Capture",
          ok: false,
          detail: "Screen Recording permission missing or returned empty frame.",
        });
      }
    } catch (err) {
      results.push({
        name: "Screen Capture",
        ok: false,
        detail: err instanceof Error ? err.message : "Failed",
      });
    }

    // 2. Local Ollama check (real inference test)
    const tOllama = Date.now();
    try {
      const up = await ensureOllamaRunning();
      if (!up) {
        results.push({
          name: "Local Ollama",
          ok: false,
          detail: "Ollama server is not running. Install or run `ollama serve`.",
        });
      } else {
        const tagsRes = await fetch("http://127.0.0.1:11434/api/tags", {
          signal: AbortSignal.timeout(1500),
        });
        const tags = (await tagsRes.json()) as {
          models?: Array<{ name?: string }>;
        };
        const models = (tags.models ?? []).map((m) => m.name ?? "").filter(Boolean);
        const testModel =
          models.find((m) => m === settings.model) ??
          models.find((m) => !/embed/i.test(m));
        if (!testModel) {
          results.push({
            name: "Local Ollama",
            ok: false,
            detail: "Ollama running, but 0 models pulled. Pull qwen2.5-coder:3b or gemma3:4b.",
          });
        } else {
          const chatRes = await fetch("http://127.0.0.1:11434/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              model: testModel,
              stream: false,
              keep_alive: "10m",
              options: { num_predict: 12 },
              messages: [{ role: "user", content: "Reply with OK" }],
            }),
          });
          if (!chatRes.ok) {
            results.push({
              name: "Local Ollama",
              ok: false,
              detail: `${testModel} returned HTTP ${chatRes.status}`,
            });
          } else {
            const chatJson = (await chatRes.json()) as {
              message?: { content?: string };
            };
            results.push({
              name: "Local Ollama",
              ok: true,
              detail: `${testModel} responded in ${Date.now() - tOllama}ms: "${(chatJson.message?.content ?? "").trim().slice(0, 40)}"`,
            });
          }
        }
      }
    } catch (err) {
      results.push({
        name: "Local Ollama",
        ok: false,
        detail: err instanceof Error ? err.message : "Ollama test failed",
      });
    }

    // 3. Whisper check
    const modelPaths = [
      path.join(os.homedir(), ".cache", "whisper", "ggml-small.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-base.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-tiny.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-tiny.en.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-base.en.bin"),
      "/opt/homebrew/share/whisper-cpp/models/ggml-tiny.bin",
      "/opt/homebrew/share/whisper-cpp/models/ggml-tiny.en.bin",
    ];
    const hasModel = modelPaths.some((p) => fs.existsSync(p));
    const hasCloudVoice = Boolean(
      settings.apiKeys.openai?.trim() ||
        settings.apiKeys.openaiBackup?.trim() ||
        settings.apiKeys.openaiBackup2?.trim() ||
        settings.apiKeys.gemini?.trim() ||
        settings.apiKeys.geminiBackup?.trim() ||
        settings.apiKeys.geminiBackup2?.trim()
    );
    results.push({
      name: "Voice Transcription",
      ok: hasModel || hasCloudVoice,
      detail: hasModel
        ? "Local Whisper model ready offline"
        : hasCloudVoice
          ? "Using Gemini/OpenAI cloud audio transcription"
          : "No local Whisper model or Gemini/OpenAI key found",
    });

    return results;
  });

  ipcMain.handle("system:get-debug-log", async () => {
    const logPath = path.join(os.homedir(), ".3rdeye", "live-debug.log");
    try {
      const content = fs.existsSync(logPath)
        ? fs.readFileSync(logPath, "utf-8").split("\n").slice(-80).join("\n")
        : "No live events logged yet. Start an interview or press Cmd+Opt+Return.";
      return { path: logPath, content };
    } catch (err) {
      return {
        path: logPath,
        content: err instanceof Error ? err.message : "Unable to read log file",
      };
    }
  });

  ipcMain.handle("updater:get-state", () => updateState);
  ipcMain.handle("updater:check", () => checkForUpdates());
  ipcMain.handle("updater:download", async () => {
    await autoUpdater.downloadUpdate();
    return updateState;
  });
  ipcMain.handle("updater:install", () => {
    autoUpdater.quitAndInstall();
  });

  ipcMain.handle("live:append-transcript", (_e, text: string) => {
    liveEngine?.appendTranscript(text);
  });
  ipcMain.handle("live:audio-chunk", (_e, wavBase64: string) =>
    liveEngine?.processAudioChunk(wavBase64)
  );
  ipcMain.handle("live:solve-now", () => liveEngine?.solve("manual"));
  ipcMain.handle("live:ask-audio", () => liveEngine?.solve("voice"));

  ipcMain.handle(
    "friend:start",
    (_e, tunnelProvider?: AppSettings["tunnelProvider"]) =>
      friendServer?.start(tunnelProvider ?? settings.tunnelProvider)
  );
  ipcMain.handle("friend:stop", () => friendServer?.stop());
  ipcMain.handle("friend:state", () => friendServer?.getState());
  ipcMain.handle("friend:push-audio", (_e, base64Chunk: string) => {
    if (settings.includeAudioInFriendShare) {
      friendServer?.pushAudioChunk(base64Chunk);
    }
  });
}

app.whenReady().then(() => {
  if (process.platform === "darwin") {
    app.dock?.hide();
  }
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(permission === "media" || permission === "mediaKeySystem");
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return permission === "media";
  });
  settings = loadSettings();
  liveEngine = new LiveContextEngine(
    () => settings,
    (event) => safeSend(hudWindow, "live:result", event),
    (msg) => safeSend(hudWindow, "live:status", msg),
    () => ensureOllamaRunning(),
    (text) => safeSend(hudWindow, "live:transcript", text)
  );
  friendServer = new FriendShareServer(
    async () => (await liveEngine?.captureScreenBase64())?.base64 ?? null,
    (msg) => safeSend(hudWindow, "friend:note", msg),
    (base64) => safeSend(hudWindow, "friend:frame", base64),
    (state) => {
      safeSend(settingsWindow, "friend:state-updated", state);
      safeSend(hudWindow, "friend:state-updated", state);
    }
  );
  registerIpcHandlers();
  createHudWindow();
  createTray();
  registerShortcuts();
  setupAutoUpdater();
  liveEngine.start();

  if (!settings.onboardingComplete) {
    openSettingsWindow();
  }
});

app.on("will-quit", () => {
  liveEngine?.stop();
  friendServer?.stop(true);
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  // Keep running in tray on macOS/Windows
});
