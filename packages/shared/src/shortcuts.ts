import type { ShortcutMap } from "./types.js";

/**
 * Conflict-free global shortcuts using Ctrl+Alt (Ctrl+Option on macOS).
 * Avoids Option+Arrow word-jump/selection conflicts and Chrome Alt+Left/Right navigation.
 */
export const DEFAULT_SHORTCUTS: ShortcutMap = {
  toggleHud: "CommandOrControl+Alt+H",
  scrollUp: "Control+Alt+Up",
  scrollDown: "Control+Alt+Down",
  moveUp: "Control+Alt+Shift+Up",
  moveDown: "Control+Alt+Shift+Down",
  moveLeft: "Control+Alt+Shift+Left",
  moveRight: "Control+Alt+Shift+Right",
  captureAndSolve: "Control+Alt+Return",
  toggleLiveMode: "Control+Alt+L",
  toggleFreeze: "Control+Alt+F",
  cycleMode: "Control+Alt+M",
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
    displayMac: "⌘⌥H",
    displayWin: "Ctrl+Alt+H",
  },
  {
    key: "scrollUp",
    label: "Scroll",
    displayMac: "⌃⌥↑↓",
    displayWin: "Ctrl+Alt+↑↓",
  },
  {
    key: "moveUp",
    label: "Move",
    displayMac: "⌃⌥⇧Arrows",
    displayWin: "Ctrl+Alt+Shift+Arrows",
  },
  {
    key: "captureAndSolve",
    label: "Solve",
    displayMac: "⌃⌥↵",
    displayWin: "Ctrl+Alt+Enter",
  },
  {
    key: "toggleLiveMode",
    label: "Live",
    displayMac: "⌃⌥L",
    displayWin: "Ctrl+Alt+L",
  },
  {
    key: "toggleFreeze",
    label: "Freeze",
    displayMac: "⌃⌥F",
    displayWin: "Ctrl+Alt+F",
  },
  {
    key: "cycleMode",
    label: "Mode",
    displayMac: "⌃⌥M",
    displayWin: "Ctrl+Alt+M",
  },
];
