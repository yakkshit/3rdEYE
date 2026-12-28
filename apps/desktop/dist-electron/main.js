"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const electron_updater_1 = require("electron-updater");
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const shared_1 = require("@3rdeye/shared");
const execAsync = (0, node_util_1.promisify)(node_child_process_1.exec);
const DEFAULT_SETTINGS = {
    onboardingComplete: false,
    acceptedTerms: false,
    mode: "interview",
    provider: "auto",
    model: "qwen2.5-coder:7b",
    liveModeEnabled: true,
    hudOpacity: 0.88,
    autoUpdate: true,
    includeAudioInFriendShare: false,
    tunnelProvider: "cloudflared",
    shortcuts: shared_1.DEFAULT_SHORTCUTS,
    apiKeys: {},
};
let hudWindow = null;
let settingsWindow = null;
let tray = null;
let settings = { ...DEFAULT_SETTINGS };
let updateState = {
    status: "idle",
    currentVersion: electron_1.app.getVersion(),
};
function getSettingsPath() {
    return node_path_1.default.join(electron_1.app.getPath("userData"), "settings.json");
}
function loadSettings() {
    try {
        const raw = node_fs_1.default.readFileSync(getSettingsPath(), "utf-8");
        return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
    catch {
        return { ...DEFAULT_SETTINGS };
    }
}
function saveSettings(next) {
    settings = next;
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(getSettingsPath()), { recursive: true });
    node_fs_1.default.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), "utf-8");
    hudWindow?.webContents.send("settings:updated", settings);
    settingsWindow?.webContents.send("settings:updated", settings);
}
function getAppUrl(hashRoute) {
    if (process.env.VITE_DEV_SERVER_URL) {
        return `${process.env.VITE_DEV_SERVER_URL}#${hashRoute}`;
    }
    return `file://${node_path_1.default.join(__dirname, "../dist/index.html")}#${hashRoute}`;
}
function createHudWindow() {
    const display = electron_1.screen.getPrimaryDisplay();
    const { width, height } = display.workAreaSize;
    const hudWidth = Math.min(440, Math.round(width * 0.34));
    const hudHeight = Math.round(height * 0.92);
    hudWindow = new electron_1.BrowserWindow({
        width: hudWidth,
        height: hudHeight,
        x: width - hudWidth - 16,
        y: Math.round((height - hudHeight) / 2),
        transparent: true,
        frame: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        hasShadow: false,
        resizable: false,
        focusable: false,
        webPreferences: {
            preload: node_path_1.default.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    // Apply OS-level screen-share capture protection
    hudWindow.setContentProtection(true);
    // Click-through: mouse stays on the real-time screen underneath
    hudWindow.setIgnoreMouseEvents(true, { forward: true });
    hudWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    hudWindow.loadURL(getAppUrl("/hud"));
}
function openSettingsWindow() {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.show();
        settingsWindow.focus();
        return;
    }
    settingsWindow = new electron_1.BrowserWindow({
        width: 860,
        height: 680,
        title: "3rdeye — Setup & Settings",
        backgroundColor: "#09090b",
        webPreferences: {
            preload: node_path_1.default.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    settingsWindow.loadURL(getAppUrl("/settings"));
    settingsWindow.on("closed", () => {
        settingsWindow = null;
    });
}
function moveHud(dx, dy) {
    if (!hudWindow || hudWindow.isDestroyed())
        return;
    const [x = 0, y = 0] = hudWindow.getPosition();
    hudWindow.setPosition(x + dx, y + dy);
}
function registerShortcuts() {
    electron_1.globalShortcut.unregisterAll();
    const s = settings.shortcuts;
    electron_1.globalShortcut.register(s.toggleHud, () => {
        if (!hudWindow)
            return;
        if (hudWindow.isVisible()) {
            hudWindow.hide();
        }
        else {
            hudWindow.showInactive();
        }
    });
    electron_1.globalShortcut.register(s.scrollUp, () => {
        hudWindow?.webContents.send("hud:scroll", -140);
    });
    electron_1.globalShortcut.register(s.scrollDown, () => {
        hudWindow?.webContents.send("hud:scroll", 140);
    });
    electron_1.globalShortcut.register(s.moveUp, () => moveHud(0, -40));
    electron_1.globalShortcut.register(s.moveDown, () => moveHud(0, 40));
    electron_1.globalShortcut.register(s.moveLeft, () => moveHud(-40, 0));
    electron_1.globalShortcut.register(s.moveRight, () => moveHud(40, 0));
    electron_1.globalShortcut.register(s.captureAndSolve, () => {
        hudWindow?.webContents.send("hud:solve-now");
    });
    electron_1.globalShortcut.register(s.toggleLiveMode, () => {
        saveSettings({ ...settings, liveModeEnabled: !settings.liveModeEnabled });
    });
    electron_1.globalShortcut.register(s.cycleMode, () => {
        const order = ["interview", "duo", "friend", "general"];
        const idx = order.indexOf(settings.mode);
        const nextMode = order[(idx + 1) % order.length] ?? "interview";
        saveSettings({ ...settings, mode: nextMode });
    });
}
function createTray() {
    const icon = electron_1.nativeImage.createEmpty();
    tray = new electron_1.Tray(icon);
    tray.setTitle("3rdeye");
    tray.setToolTip("3rdeye — Capture-Protected HUD");
    tray.setContextMenu(electron_1.Menu.buildFromTemplate([
        {
            label: "Show / Hide HUD",
            click: () => {
                if (hudWindow?.isVisible())
                    hudWindow.hide();
                else
                    hudWindow?.showInactive();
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
        { label: "Quit 3rdeye", click: () => electron_1.app.quit() },
    ]));
}
function broadcastUpdateState(next) {
    updateState = { ...updateState, ...next, currentVersion: electron_1.app.getVersion() };
    settingsWindow?.webContents.send("updater:state", updateState);
    hudWindow?.webContents.send("updater:state", updateState);
}
async function checkForUpdates() {
    try {
        broadcastUpdateState({ status: "checking", error: undefined });
        await electron_updater_1.autoUpdater.checkForUpdates();
        return updateState;
    }
    catch (err) {
        broadcastUpdateState({
            status: "error",
            error: err instanceof Error ? err.message : "Failed to check updates",
        });
        return updateState;
    }
}
function setupAutoUpdater() {
    electron_updater_1.autoUpdater.autoDownload = settings.autoUpdate;
    electron_updater_1.autoUpdater.on("checking-for-update", () => {
        broadcastUpdateState({ status: "checking" });
    });
    electron_updater_1.autoUpdater.on("update-available", (info) => {
        broadcastUpdateState({ status: "available", availableVersion: info.version });
    });
    electron_updater_1.autoUpdater.on("update-not-available", () => {
        broadcastUpdateState({ status: "not-available" });
    });
    electron_updater_1.autoUpdater.on("download-progress", (progress) => {
        broadcastUpdateState({
            status: "downloading",
            progressPercent: Math.round(progress.percent),
        });
    });
    electron_updater_1.autoUpdater.on("update-downloaded", (info) => {
        broadcastUpdateState({ status: "downloaded", availableVersion: info.version });
    });
    electron_updater_1.autoUpdater.on("error", (err) => {
        broadcastUpdateState({ status: "error", error: err.message });
    });
    if (settings.autoUpdate && electron_1.app.isPackaged) {
        void checkForUpdates();
    }
}
function detectHardwareSpec() {
    const cpus = node_os_1.default.cpus();
    const cpuModel = cpus[0]?.model ?? "Unknown CPU";
    return {
        platform: process.platform,
        arch: process.arch,
        totalRamGb: Math.round(node_os_1.default.totalmem() / 1024 ** 3),
        cpuModel,
        cpuCores: cpus.length,
        hasAppleSilicon: process.platform === "darwin" && process.arch === "arm64",
    };
}
function registerIpcHandlers() {
    electron_1.ipcMain.handle("settings:get", () => settings);
    electron_1.ipcMain.handle("settings:save", (_e, next) => {
        saveSettings(next);
        electron_updater_1.autoUpdater.autoDownload = next.autoUpdate;
        registerShortcuts();
        return settings;
    });
    electron_1.ipcMain.handle("hardware:inspect", async () => {
        const spec = detectHardwareSpec();
        const recommendation = (0, shared_1.recommendOllamaModels)(spec);
        let ollamaInstalled = false;
        try {
            const cmd = process.platform === "win32" ? "where ollama" : "which ollama";
            await execAsync(cmd);
            ollamaInstalled = true;
        }
        catch {
            ollamaInstalled = false;
        }
        return { spec, recommendation, ollamaInstalled };
    });
    electron_1.ipcMain.handle("ollama:install", async () => {
        if (process.platform === "darwin") {
            try {
                await execAsync("brew install ollama");
                return { ok: true, method: "homebrew" };
            }
            catch (err) {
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
    electron_1.ipcMain.handle("updater:get-state", () => updateState);
    electron_1.ipcMain.handle("updater:check", () => checkForUpdates());
    electron_1.ipcMain.handle("updater:download", async () => {
        await electron_updater_1.autoUpdater.downloadUpdate();
        return updateState;
    });
    electron_1.ipcMain.handle("updater:install", () => {
        electron_updater_1.autoUpdater.quitAndInstall();
    });
}
electron_1.app.whenReady().then(() => {
    if (process.platform === "darwin") {
        electron_1.app.dock?.hide();
    }
    settings = loadSettings();
    registerIpcHandlers();
    createHudWindow();
    createTray();
    registerShortcuts();
    setupAutoUpdater();
    if (!settings.onboardingComplete) {
        openSettingsWindow();
    }
});
electron_1.app.on("will-quit", () => {
    electron_1.globalShortcut.unregisterAll();
});
electron_1.app.on("window-all-closed", () => {
    // Keep running in tray on macOS/Windows
});
