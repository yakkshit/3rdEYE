import crypto from "node:crypto";
import { desktopCapturer, screen } from "electron";
import {
  AutoModeRouter,
  ClaudeAdapter,
  CliAdapter,
  GeminiAdapter,
  OllamaAdapter,
  OpenAIAdapter,
} from "@3rdeye/ai-core";
import type { AppSettings } from "@3rdeye/shared";

interface TranscriptEntry {
  timestamp: number;
  text: string;
}

export interface LiveSolveEvent {
  text: string;
  providerUsed: string;
  modelUsed: string;
  trigger: "auto-screen" | "manual" | "voice";
  timestamp: number;
}

const TRANSCRIPT_WINDOW_MS = 3 * 60 * 1000;
const AUTO_POLL_MS = 3500;
const MIN_AUTO_COOLDOWN_MS = 12000;

export class LiveContextEngine {
  private timer: NodeJS.Timeout | null = null;
  private lastFrameHash = "";
  private lastAutoSolveAt = 0;
  private solving = false;
  private transcript: TranscriptEntry[] = [];
  private latestFrameBase64 = "";

  constructor(
    private readonly getSettings: () => AppSettings,
    private readonly onResult: (event: LiveSolveEvent) => void,
    private readonly onStatus: (msg: string) => void
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, AUTO_POLL_MS);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  appendTranscript(text: string): void {
    const clean = text.trim();
    if (!clean) return;
    const now = Date.now();
    this.transcript.push({ timestamp: now, text: clean });
    this.transcript = this.transcript.filter(
      (entry) => now - entry.timestamp <= TRANSCRIPT_WINDOW_MS
    );
  }

  getLatestFrameBase64(): string {
    return this.latestFrameBase64;
  }

  private getTranscriptWindow(): string {
    const now = Date.now();
    this.transcript = this.transcript.filter(
      (entry) => now - entry.timestamp <= TRANSCRIPT_WINDOW_MS
    );
    return this.transcript.map((e) => e.text).join(" ");
  }

  async captureScreenBase64(): Promise<{ base64: string; hash: string } | null> {
    const primary = screen.getPrimaryDisplay();
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: {
        width: Math.min(1280, primary.size.width),
        height: Math.min(720, primary.size.height),
      },
    });
    const source = sources[0];
    if (!source || source.thumbnail.isEmpty()) {
      this.onStatus(
        "Screen capture empty — enable Screen Recording for 3rdeye in System Settings."
      );
      return null;
    }

    const jpeg = source.thumbnail.toJPEG(72);
    if (jpeg.length === 0) return null;
    const base64 = jpeg.toString("base64");
    this.latestFrameBase64 = base64;

    // Hash a downscaled slice for fast change detection
    const small = source.thumbnail.resize({ width: 64, height: 36 }).toBitmap();
    const hash = crypto.createHash("sha1").update(small).digest("hex");
    return { base64, hash };
  }

  private async tick(): Promise<void> {
    const settings = this.getSettings();
    if (settings.frozen || !settings.liveModeEnabled || this.solving) return;
    if (settings.mode !== "interview" && settings.mode !== "duo") return;

    const now = Date.now();
    if (now - this.lastAutoSolveAt < MIN_AUTO_COOLDOWN_MS) return;

    try {
      const frame = await this.captureScreenBase64();
      if (!frame) return;
      if (frame.hash === this.lastFrameHash) return;

      this.lastFrameHash = frame.hash;
      this.lastAutoSolveAt = now;
      await this.solve("auto-screen", frame.base64);
    } catch {
      // Keep background loop resilient; errors surface on manual solve
    }
  }

  async solve(
    trigger: LiveSolveEvent["trigger"],
    preCapturedBase64?: string
  ): Promise<void> {
    if (this.solving) return;
    this.solving = true;
    const settings = this.getSettings();

    try {
      this.onStatus(
        trigger === "manual"
          ? "Capturing screen & solving..."
          : "Screen change detected — analyzing context..."
      );

      const screenshotBase64 =
        preCapturedBase64 ?? (await this.captureScreenBase64())?.base64;

      const router = this.buildRouter(settings);
      const res = await router.generateWithFallback(settings.provider, {
        screenshotBase64,
        transcriptWindow: this.getTranscriptWindow(),
        systemPrompt:
          "You are 3rdeye, a concise real-time technical assistant in a transparent HUD. Give direct, structured answers, clean code when relevant, and time/space complexity. Keep prose tight.",
        prompt:
          "Analyze the current screen and recent audio context. If there is a coding problem, question, or error, provide the best solution concisely.",
      });

      this.onResult({
        text: res.text,
        providerUsed: res.providerUsed,
        modelUsed: res.modelUsed,
        trigger,
        timestamp: Date.now(),
      });
    } catch (err) {
      this.onStatus(
        err instanceof Error ? err.message : "Failed to generate response."
      );
    } finally {
      this.solving = false;
    }
  }

  private buildRouter(settings: AppSettings): AutoModeRouter {
    const router = new AutoModeRouter();
    router.register(
      new OllamaAdapter("http://127.0.0.1:11434", settings.model, "llama3.2-vision:11b")
    );
    router.register(new GeminiAdapter(settings.apiKeys.gemini));
    router.register(new ClaudeAdapter(settings.apiKeys.claude));
    router.register(new OpenAIAdapter(settings.apiKeys.openai));
    router.register(new CliAdapter("claude-cli"));
    router.register(new CliAdapter("codex-cli"));
    return router;
  }
}
