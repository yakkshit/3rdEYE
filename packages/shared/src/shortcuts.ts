import type { ShortcutMap } from "./types.js";

/**
 * Conflict-free global shortcuts using Ctrl+Alt (Ctrl+Option on macOS).
 * Avoids Option+Arrow word-jump/selection conflicts and Chrome Alt+Left/Right navigation.
 */
export const DEFAULT_SHORTCUTS: ShortcutMap = {
  toggleHud: "CommandOrControl+Alt+\\",
  toggleMouse: "CommandOrControl+Alt+I",
  scrollUp: "CommandOrControl+Alt+Up",
  scrollDown: "CommandOrControl+Alt+Down",
  scrollLeft: "CommandOrControl+Alt+Left",
  scrollRight: "CommandOrControl+Alt+Right",
  moveUp: "CommandOrControl+Alt+Shift+Up",
  moveDown: "CommandOrControl+Alt+Shift+Down",
  moveLeft: "CommandOrControl+Alt+Shift+Left",
  moveRight: "CommandOrControl+Alt+Shift+Right",
  captureAndSolve: "CommandOrControl+Alt+Return",
  askAudio: "CommandOrControl+Alt+A",
  toggleLiveMode: "CommandOrControl+Alt+L",
  toggleFreeze: "CommandOrControl+Alt+F",
  opacityUp: "CommandOrControl+Alt+]",
  opacityDown: "CommandOrControl+Alt+[",
  cycleMode: "CommandOrControl+Alt+/",
  cycleProvider: "CommandOrControl+Alt+P",
  restartApp: "CommandOrControl+Alt+R",
};

export interface ShortcutLegendItem {
  key: keyof ShortcutMap;
  label: string;
  displayMac: string;
  displayWin: string;
}

export const HUD_SHORTCUT_LEGEND: ShortcutLegendItem[] = [
  {
    key: "toggleHud",
    label: "Hide/Show",
    displayMac: "⌘⌥\\",
    displayWin: "Ctrl+Alt+\\",
  },
  {
    key: "toggleMouse",
    label: "Mouse",
    displayMac: "⌘⌥I",
    displayWin: "Ctrl+Alt+I",
  },
  {
    key: "scrollUp",
    label: "Scroll",
    displayMac: "⌘⌥↑↓←→",
    displayWin: "Ctrl+Alt+↑↓←→",
  },
  {
    key: "moveUp",
    label: "Move",
    displayMac: "⌘⌥⇧Arrows",
    displayWin: "Ctrl+Alt+Shift+Arrows",
  },
  {
    key: "captureAndSolve",
    label: "Solve",
    displayMac: "⌘⌥↵",
    displayWin: "Ctrl+Alt+Enter",
  },
  {
    key: "askAudio",
    label: "Audio",
    displayMac: "⌘⌥A",
    displayWin: "Ctrl+Alt+A",
  },
  {
    key: "toggleLiveMode",
    label: "Auto",
    displayMac: "⌘⌥L",
    displayWin: "Ctrl+Alt+L",
  },
  {
    key: "toggleFreeze",
    label: "Freeze",
    displayMac: "⌘⌥F",
    displayWin: "Ctrl+Alt+F",
  },
  {
    key: "opacityDown",
    label: "Opacity",
    displayMac: "⌘⌥[ / ]",
    displayWin: "Ctrl+Alt+[ / ]",
  },
  {
    key: "cycleMode",
    label: "Mode",
    displayMac: "⌘⌥/",
    displayWin: "Ctrl+Alt+/",
  },
  {
    key: "cycleProvider",
    label: "Model",
    displayMac: "⌘⌥P",
    displayWin: "Ctrl+Alt+P",
  },
  {
    key: "restartApp",
    label: "Restart",
    displayMac: "⌘⌥R",
    displayWin: "Ctrl+Alt+R",
  },
];
