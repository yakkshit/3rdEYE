import { contextBridge, ipcRenderer } from "electron";
import type {
  AppSettings,
  HardwareSpec,
  OllamaModelRecommendation,
  UpdateState,
} from "@3rdeye/shared";

export interface HardwareInspectResult {
  spec: HardwareSpec;
  recommendation: OllamaModelRecommendation;
  ollamaInstalled: boolean;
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
  onSolveNow: (cb: () => void): (() => void) => {
    const handler = () => cb();
    ipcRenderer.on("hud:solve-now", handler);
    return () => ipcRenderer.removeListener("hud:solve-now", handler);
  },

  inspectHardware: (): Promise<HardwareInspectResult> =>
    ipcRenderer.invoke("hardware:inspect"),
  installOllama: (): Promise<{
    ok: boolean;
    method?: string;
    manualCommands?: string[];
    error?: string;
  }> => ipcRenderer.invoke("ollama:install"),

  getUpdateState: (): Promise<UpdateState> => ipcRenderer.invoke("updater:get-state"),
  checkForUpdates: (): Promise<UpdateState> => ipcRenderer.invoke("updater:check"),
  downloadUpdate: (): Promise<UpdateState> => ipcRenderer.invoke("updater:download"),
  installUpdate: (): Promise<void> => ipcRenderer.invoke("updater:install"),
  onUpdateState: (cb: (state: UpdateState) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, state: UpdateState) => cb(state);
    ipcRenderer.on("updater:state", handler);
    return () => ipcRenderer.removeListener("updater:state", handler);
  },
};

contextBridge.exposeInMainWorld("thirdEye", api);

declare global {
  interface Window {
    thirdEye: typeof api;
  }
}
