import { contextBridge, ipcRenderer } from "electron";
import type {
  AppSettings,
  AvailableModelTarget,
  CatalogModel,
  HardwareSpec,
  OllamaModelRecommendation,
  UpdateState,
} from "@3rdeye/shared";

export interface HardwareInspectResult {
  spec: HardwareSpec;
  recommendation: OllamaModelRecommendation;
  catalog: CatalogModel[];
  availableTargets: AvailableModelTarget[];
  ollamaInstalled: boolean;
  ollamaRunning: boolean;
  installedModels: string[];
  modelPulled: boolean;
  whisperReady: boolean;
  activeWhisperModel: string | null;
  whisperModels: string[];
  availableClis: {
    claude: boolean;
    codex: boolean;
    gemini: boolean;
  };
  screenAccess: string;
  micAccess: string;
  accessibilityTrusted: boolean;
}

const api = {
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke("settings:get"),
  saveSettings: (next: AppSettings): Promise<AppSettings> =>
    ipcRenderer.invoke("settings:save", next),
  onSettingsUpdated: (cb: (next: AppSettings) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, next: AppSettings) => cb(next);
    ipcRenderer.on("settings:updated", handler);
    return () => ipcRenderer.removeListener("settings:updated", handler);
  },

  onHudScroll: (cb: (deltaY: number) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, deltaY: number) => cb(deltaY);
    ipcRenderer.on("hud:scroll", handler);
    return () => ipcRenderer.removeListener("hud:scroll", handler);
  },
  onHudScrollX: (cb: (deltaX: number) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, deltaX: number) => cb(deltaX);
    ipcRenderer.on("hud:scroll-x", handler);
    return () => ipcRenderer.removeListener("hud:scroll-x", handler);
  },
  onHudMouseMode: (cb: (interactive: boolean) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, interactive: boolean) =>
      cb(interactive);
    ipcRenderer.on("hud:mouse-mode", handler);
    return () => ipcRenderer.removeListener("hud:mouse-mode", handler);
  },
  onSolveNow: (cb: () => void): (() => void) => {
    const handler = () => cb();
    ipcRenderer.on("hud:solve-now", handler);
    return () => ipcRenderer.removeListener("hud:solve-now", handler);
  },
  onAskAudio: (cb: () => void): (() => void) => {
    const handler = () => cb();
    ipcRenderer.on("hud:ask-audio", handler);
    return () => ipcRenderer.removeListener("hud:ask-audio", handler);
  },

  inspectHardware: (): Promise<HardwareInspectResult> =>
    ipcRenderer.invoke("hardware:inspect"),
  requestAllPermissions: (): Promise<{
    screenAccess: string;
    micAccess: string;
    accessibilityTrusted: boolean;
  }> => ipcRenderer.invoke("permissions:request-all"),
  installOllama: (): Promise<{
    ok: boolean;
    method?: string;
    manualCommands?: string[];
    error?: string;
  }> => ipcRenderer.invoke("ollama:install"),
  pullOllamaModel: (modelName: string): Promise<{
    ok: boolean;
    normalizedModel?: string;
    manualCommand?: string;
    error?: string;
  }> => ipcRenderer.invoke("ollama:pull", modelName),
  installWhisper: (modelFile?: string): Promise<{
    ok: boolean;
    manualCommands?: string[];
    error?: string;
  }> => ipcRenderer.invoke("whisper:install", modelFile),
  removeWhisperModel: (fileName: string): Promise<{
    ok: boolean;
    error?: string;
  }> => ipcRenderer.invoke("whisper:remove-model", fileName),
  verifyAll: (): Promise<Array<{ name: string; ok: boolean; detail: string }>> =>
    ipcRenderer.invoke("system:verify-all"),
  getDebugLog: (): Promise<{ path: string; content: string }> =>
    ipcRenderer.invoke("system:get-debug-log"),

  getUpdateState: (): Promise<UpdateState> => ipcRenderer.invoke("updater:get-state"),
  checkForUpdates: (): Promise<UpdateState> => ipcRenderer.invoke("updater:check"),
  downloadUpdate: (): Promise<UpdateState> => ipcRenderer.invoke("updater:download"),
  installUpdate: (): Promise<void> => ipcRenderer.invoke("updater:install"),
  onUpdateState: (cb: (state: UpdateState) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, state: UpdateState) => cb(state);
    ipcRenderer.on("updater:state", handler);
    return () => ipcRenderer.removeListener("updater:state", handler);
  },

  appendTranscript: (text: string): Promise<void> =>
    ipcRenderer.invoke("live:append-transcript", text),
  sendAudioChunk: (wavBase64: string): Promise<void> =>
    ipcRenderer.invoke("live:audio-chunk", wavBase64),
  onTranscript: (cb: (text: string) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, text: string) => cb(text);
    ipcRenderer.on("live:transcript", handler);
    return () => ipcRenderer.removeListener("live:transcript", handler);
  },
  solveNow: (): Promise<void> => ipcRenderer.invoke("live:solve-now"),
  askAudio: (): Promise<void> => ipcRenderer.invoke("live:ask-audio"),
  onLiveResult: (
    cb: (ev: {
      id?: string;
      text: string;
      providerUsed: string;
      modelUsed: string;
      trigger: string;
      timestamp: number;
      done?: boolean;
    }) => void
  ): (() => void) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      ev: {
        id?: string;
        text: string;
        providerUsed: string;
        modelUsed: string;
        trigger: string;
        timestamp: number;
        done?: boolean;
      }
    ) => cb(ev);
    ipcRenderer.on("live:result", handler);
    return () => ipcRenderer.removeListener("live:result", handler);
  },
  onLiveStatus: (cb: (msg: string) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, msg: string) => cb(msg);
    ipcRenderer.on("live:status", handler);
    return () => ipcRenderer.removeListener("live:status", handler);
  },

  startFriendShare: (tunnelProvider?: string) =>
    ipcRenderer.invoke("friend:start", tunnelProvider),
  stopFriendShare: () => ipcRenderer.invoke("friend:stop"),
  getFriendShareState: () => ipcRenderer.invoke("friend:state"),
  onFriendStateUpdated: (
    cb: (state: {
      active: boolean;
      lanUrl?: string;
      publicUrl?: string;
      error?: string;
    }) => void
  ): (() => void) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      state: {
        active: boolean;
        lanUrl?: string;
        publicUrl?: string;
        error?: string;
      }
    ) => cb(state);
    ipcRenderer.on("friend:state-updated", handler);
    return () => ipcRenderer.removeListener("friend:state-updated", handler);
  },
  pushFriendAudioChunk: (base64Chunk: string): Promise<void> =>
    ipcRenderer.invoke("friend:push-audio", base64Chunk),
  onFriendNote: (
    cb: (msg: { sender: string; note: string; timestamp: number }) => void
  ): (() => void) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      msg: { sender: string; note: string; timestamp: number }
    ) => cb(msg);
    ipcRenderer.on("friend:note", handler);
    return () => ipcRenderer.removeListener("friend:note", handler);
  },
  onFriendFrame: (cb: (base64Jpeg: string) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, base64Jpeg: string) =>
      cb(base64Jpeg);
    ipcRenderer.on("friend:frame", handler);
    return () => ipcRenderer.removeListener("friend:frame", handler);
  },
};

contextBridge.exposeInMainWorld("thirdEye", api);

declare global {
  interface Window {
    thirdEye: typeof api;
  }
}
