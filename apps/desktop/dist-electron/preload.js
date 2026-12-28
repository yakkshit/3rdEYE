"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const api = {
    getSettings: () => electron_1.ipcRenderer.invoke("settings:get"),
    saveSettings: (next) => electron_1.ipcRenderer.invoke("settings:save", next),
    onSettingsUpdated: (cb) => {
        const handler = (_e, next) => cb(next);
        electron_1.ipcRenderer.on("settings:updated", handler);
        return () => electron_1.ipcRenderer.removeListener("settings:updated", handler);
    },
    onHudScroll: (cb) => {
        const handler = (_e, deltaY) => cb(deltaY);
        electron_1.ipcRenderer.on("hud:scroll", handler);
        return () => electron_1.ipcRenderer.removeListener("hud:scroll", handler);
    },
    onSolveNow: (cb) => {
        const handler = () => cb();
        electron_1.ipcRenderer.on("hud:solve-now", handler);
        return () => electron_1.ipcRenderer.removeListener("hud:solve-now", handler);
    },
    inspectHardware: () => electron_1.ipcRenderer.invoke("hardware:inspect"),
    installOllama: () => electron_1.ipcRenderer.invoke("ollama:install"),
    getUpdateState: () => electron_1.ipcRenderer.invoke("updater:get-state"),
    checkForUpdates: () => electron_1.ipcRenderer.invoke("updater:check"),
    downloadUpdate: () => electron_1.ipcRenderer.invoke("updater:download"),
    installUpdate: () => electron_1.ipcRenderer.invoke("updater:install"),
    onUpdateState: (cb) => {
        const handler = (_e, state) => cb(state);
        electron_1.ipcRenderer.on("updater:state", handler);
        return () => electron_1.ipcRenderer.removeListener("updater:state", handler);
    },
};
electron_1.contextBridge.exposeInMainWorld("thirdEye", api);
