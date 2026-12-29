import { useEffect, useState } from "react";
import { DEFAULT_SHORTCUTS, type AppSettings } from "@3rdeye/shared";
import { HudView } from "./components/HudView";
import { SettingsView } from "./components/SettingsView";

const FALLBACK_SETTINGS: AppSettings = {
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

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const isSettings = window.location.hash.includes("settings");

  useEffect(() => {
    if (!window.thirdEye) return;
    void window.thirdEye.getSettings().then(setSettings);
    return window.thirdEye.onSettingsUpdated(setSettings);
  }, []);

  const handleSave = async (next: AppSettings) => {
    setSettings(next);
    if (window.thirdEye) {
      await window.thirdEye.saveSettings(next);
    }
  };

  if (isSettings) {
    return <SettingsView settings={settings} onSave={handleSave} />;
  }
  return <HudView settings={settings} />;
}
