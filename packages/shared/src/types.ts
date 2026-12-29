export type HudMode = "interview" | "friend" | "duo" | "general";

export type ProviderId =
  | "auto"
  | "ollama"
  | "gemini"
  | "claude"
  | "openai"
  | "claude-cli"
  | "codex-cli"
  | "gemini-cli";

export interface ShortcutMap {
  toggleHud: string;
  toggleMouse: string;
  scrollUp: string;
  scrollDown: string;
  scrollLeft: string;
  scrollRight: string;
  moveUp: string;
  moveDown: string;
  moveLeft: string;
  moveRight: string;
  captureAndSolve: string;
  askAudio: string;
  toggleLiveMode: string;
  toggleFreeze: string;
  opacityUp: string;
  opacityDown: string;
  cycleMode: string;
  cycleProvider: string;
  restartApp: string;
}

export interface UpdateState {
  status:
    | "idle"
    | "checking"
    | "available"
    | "not-available"
    | "downloading"
    | "downloaded"
    | "error";
  currentVersion: string;
  availableVersion?: string;
  progressPercent?: number;
  error?: string;
}

export interface HardwareSpec {
  platform: "darwin" | "win32" | "linux";
  arch: string;
  totalRamGb: number;
  cpuModel: string;
  cpuCores: number;
  hasAppleSilicon: boolean;
  gpuName?: string;
}

export interface OllamaModelRecommendation {
  tier: "light" | "balanced" | "performance";
  textModel: string;
  visionModel: string;
  whisperModel: "tiny" | "base" | "small";
  reason: string;
}

export interface CatalogModel {
  id: string;
  label: string;
  source: "ollama" | "huggingface";
  sizeLabel: string;
  minRamGb: number;
  fitsPc: boolean;
  capabilities: string[];
  note: string;
}

export interface AvailableModelTarget {
  provider: ProviderId;
  model: string;
  label: string;
  badge: "auto" | "local" | "cloud" | "cli";
}

export interface AppSettings {
  onboardingComplete: boolean;
  acceptedTerms: boolean;
  mode: HudMode;
  provider: ProviderId;
  model: string;
  ollamaBaseUrl?: string;
  ollamaBackupUrl?: string;
  whisperLanguage?: "en" | "auto";
  liveModeEnabled: boolean;
  autoSolveEnabled?: boolean;
  webSearchEnabled: boolean;
  frozen: boolean;
  hudOpacity: number;
  autoUpdate: boolean;
  includeAudioInFriendShare: boolean;
  tunnelProvider: "cloudflared" | "localhost.run" | "ngrok" | "lan-only";
  ngrokAuthToken?: string;
  shortcuts: ShortcutMap;
  apiKeys: {
    gemini?: string;
    geminiBackup?: string;
    geminiBackup2?: string;
    claude?: string;
    claudeBackup?: string;
    claudeBackup2?: string;
    openai?: string;
    openaiBackup?: string;
    openaiBackup2?: string;
    tavily?: string;
    firecrawl?: string;
  };
}
