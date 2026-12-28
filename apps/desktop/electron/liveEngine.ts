import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { desktopCapturer, nativeImage, screen } from "electron";
import {
  AutoModeRouter,
  ClaudeAdapter,
  CliAdapter,
  GeminiAdapter,
  OllamaAdapter,
  OpenAIAdapter,
} from "@3rdeye/ai-core";
import type { AppSettings } from "@3rdeye/shared";
import { transcribeAudioChunk } from "./transcriber";

const execFileAsync = promisify(execFile);

interface TranscriptEntry {
  timestamp: number;
  text: string;
}

export interface LiveSolveEvent {
  id: string;
  text: string;
  providerUsed: string;
  modelUsed: string;
  trigger: "auto-screen" | "manual" | "voice";
  timestamp: number;
  done: boolean;
}

interface ConversationTurn {
  role: "question" | "answer";
  text: string;
}

const TRANSCRIPT_WINDOW_MS = 3 * 60 * 1000;
const AUTO_POLL_MS = 1600;
const MIN_AUTO_COOLDOWN_MS = 2500;

export class LiveContextEngine {
  private timer: NodeJS.Timeout | null = null;
  private lastFrameHash = "";
  private lastAutoSolveAt = 0;
  private solving = false;
  private pendingVoiceSolve = false;
  private transcribing = false;
  private lastSolvedTranscript = "";
  private latestUtterance = "";
  private transcript: TranscriptEntry[] = [];
  private conversationHistory: ConversationTurn[] = [];
  private latestFrameBase64 = "";
  private lastCaptureAt = 0;

  constructor(
    private readonly getSettings: () => AppSettings,
    private readonly onResult: (event: LiveSolveEvent) => void,
    private readonly onStatus: (msg: string) => void,
    private readonly ensureOllama?: () => Promise<boolean>,
    private readonly onTranscript?: (text: string) => void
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
    const last = this.transcript[this.transcript.length - 1];
    if (last && last.text === clean && now - last.timestamp < 4000) return;

    this.latestUtterance = clean;
    this.transcript.push({ timestamp: now, text: clean });
    this.transcript = this.transcript.filter(
      (entry) => now - entry.timestamp <= TRANSCRIPT_WINDOW_MS
    );
    this.onTranscript?.(clean);

    const settings = this.getSettings();
    const wordCount = clean.split(/\s+/).length;
    const fullWindow = this.getTranscriptWindow();
    if (
      settings.liveModeEnabled &&
      !settings.frozen &&
      (settings.mode === "interview" || settings.mode === "duo") &&
      (clean.endsWith("?") || wordCount >= 2) &&
      fullWindow !== this.lastSolvedTranscript
    ) {
      if (this.solving) {
        this.pendingVoiceSolve = true;
      } else if (now - this.lastAutoSolveAt >= MIN_AUTO_COOLDOWN_MS) {
        this.lastAutoSolveAt = now;
        this.lastSolvedTranscript = fullWindow;
        void this.solve("voice");
      }
    }
  }

  async processAudioChunk(wavBase64: string): Promise<void> {
    if (this.transcribing) return;
    const settings = this.getSettings();
    if (settings.frozen || !settings.liveModeEnabled) return;

    this.transcribing = true;
    this.onStatus("Transcribing audio...");
    try {
      const result = await transcribeAudioChunk(wavBase64, settings);
      if (result.text) {
        this.appendTranscript(result.text);
      } else if (result.error) {
        this.onStatus(result.error);
      } else {
        this.onStatus("Listening");
      }
    } catch (err) {
      this.onStatus(
        err instanceof Error ? `Audio error: ${err.message}` : "Listening"
      );
    } finally {
      this.transcribing = false;
    }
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
    const now = Date.now();
    if (this.latestFrameBase64 && now - this.lastCaptureAt < 1200) {
      return { base64: this.latestFrameBase64, hash: this.lastFrameHash };
    }

    const primary = screen.getPrimaryDisplay();
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: {
        width: Math.min(1280, primary.size.width),
        height: Math.min(720, primary.size.height),
      },
    });

    const source =
      sources.find((s) => s.display_id === String(primary.id)) ?? sources[0];

    let img = source && !source.thumbnail.isEmpty() ? source.thumbnail : null;

    if (!img || isBlackBitmap(img.resize({ width: 32, height: 18 }).toBitmap())) {
      const fallback = await captureViaMacScreencapture();
      if (fallback) {
        img = fallback;
      }
    }

    if (!img || img.isEmpty()) {
      this.onStatus(
        "Screen capture unavailable — enable Screen Recording for 3rdeye in System Settings."
      );
      return null;
    }

    const jpeg = img.toJPEG(65);
    if (jpeg.length === 0) return null;

    const base64 = jpeg.toString("base64");
    const small = img.resize({ width: 64, height: 36 }).toBitmap();
    const hash = crypto.createHash("sha1").update(small).digest("hex");

    this.latestFrameBase64 = base64;
    this.lastCaptureAt = now;
    return { base64, hash };
  }

  private async tick(): Promise<void> {
    const settings = this.getSettings();
    if (settings.frozen || !settings.liveModeEnabled || this.solving) return;
    if (settings.mode !== "interview" && settings.mode !== "duo") return;

    // Keep latest screen frame warm in memory without spamming duplicate AI solves.
    // AI solves are triggered on Enter (manual) or new spoken audio context (voice).
    try {
      await this.captureScreenBase64();
    } catch {
      // Keep background capture resilient; errors surface on manual solve
    }
  }

  async solve(
    trigger: LiveSolveEvent["trigger"],
    preCapturedBase64?: string
  ): Promise<void> {
    if (this.solving) return;
    this.solving = true;
    const settings = this.getSettings();
    const watchdog = setTimeout(() => {
      this.solving = false;
    }, 62000);

    try {
      this.onStatus(
        trigger === "voice" ? "Processing audio..." : "Processing..."
      );

      const hasCloudKey = Boolean(
        settings.apiKeys.gemini?.trim() ||
          settings.apiKeys.geminiBackup?.trim() ||
          settings.apiKeys.geminiBackup2?.trim() ||
          settings.apiKeys.claude?.trim() ||
          settings.apiKeys.claudeBackup?.trim() ||
          settings.apiKeys.claudeBackup2?.trim() ||
          settings.apiKeys.openai?.trim() ||
          settings.apiKeys.openaiBackup?.trim() ||
          settings.apiKeys.openaiBackup2?.trim()
      );
      if (
        this.ensureOllama &&
        (settings.provider === "ollama" ||
          (settings.provider === "auto" && !hasCloudKey))
      ) {
        await this.ensureOllama();
      }

      const screenshotBase64 =
        preCapturedBase64 ?? (await this.captureScreenBase64())?.base64;

      const needsOcrNow =
        Boolean(screenshotBase64) &&
        process.platform === "darwin" &&
        (settings.provider === "ollama" ||
          settings.provider === "auto" ||
          !hasCloudKey);

      let screenOcr =
        needsOcrNow && screenshotBase64
          ? await extractTextOnMac(screenshotBase64)
          : "";

      const transcriptWindow = this.getTranscriptWindow();
      const solveId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const recentTurns = this.conversationHistory
        .slice(-6)
        .map((t) => `${t.role === "question" ? "Context" : "Prior Answer"}: ${t.text}`)
        .join("\n");

      const basePrompt =
        trigger === "voice" && transcriptWindow
          ? `Latest Spoken Input: "${this.latestUtterance || transcriptWindow}"\n\nAnswer ONLY this latest spoken question or follow-up concisely using the conversation history and current screen. If it builds on your prior answer, extend it directly instead of repeating the whole solution. Lead with a 1-sentence explanation to say out loud, then clean optimal code (if coding) and complexity.`
          : "Analyze the current screen and audio context to help the candidate crack the interview. Lead with a 1-sentence intuition to say out loud, then clean optimal code and complexity + edge cases.";

      const buildFullPrompt = (ocr: string) => {
        const parts = [basePrompt];
        if (recentTurns) {
          parts.push(`Previous Conversation:\n${recentTurns}`);
        }
        if (ocr.trim()) {
          parts.push(`Extracted Screen Text:\n${ocr.trim().slice(0, 3500)}`);
        }
        return parts.join("\n\n");
      };

      const router = this.buildRouter(settings);
      const systemPrompt =
        "You are 3rdeye, a real-time interview copilot in a transparent HUD. Help the candidate crack the interview: give a crisp 1-sentence approach to speak aloud, clean bug-free optimal code, and complexity + edge cases. Keep prose tight, remember prior turns for follow-ups, and NEVER use LaTeX dollar signs like $O(1)$ — write plain complexity like `O(1)` or `O(n log n)`.";

      const emitChunk = (chunk: {
        text: string;
        done: boolean;
        providerUsed: string;
        modelUsed: string;
      }) => {
        if (chunk.text.trim()) {
          this.onResult({
            id: solveId,
            text: chunk.text,
            providerUsed: chunk.providerUsed,
            modelUsed: chunk.modelUsed,
            trigger,
            timestamp: Date.now(),
            done: chunk.done,
          });
        }
      };

      let res;
      try {
        res = await router.generateStreamWithFallback(
          settings.provider,
          {
            screenshotBase64,
            transcriptWindow,
            systemPrompt,
            prompt: buildFullPrompt(screenOcr),
          },
          emitChunk
        );
      } catch (primaryErr) {
        // If cloud/auto failed, ensure local Ollama is running + extract OCR text for local model
        if (settings.provider === "auto" && this.ensureOllama) {
          const ok = await this.ensureOllama();
          if (ok) {
            if (!screenOcr && screenshotBase64 && process.platform === "darwin") {
              screenOcr = await extractTextOnMac(screenshotBase64);
            }
            res = await router.generateStreamWithFallback(
              "ollama",
              {
                screenshotBase64,
                transcriptWindow,
                systemPrompt,
                prompt: buildFullPrompt(screenOcr),
              },
              emitChunk
            );
          } else {
            throw primaryErr;
          }
        } else {
          throw primaryErr;
        }
      }

      if (!res.text.trim()) {
        throw new Error(`${res.providerUsed} returned an empty response.`);
      }

      this.conversationHistory.push(
        {
          role: "question",
          text: (transcriptWindow || `[${trigger} screen check]`).slice(-300),
        },
        { role: "answer", text: res.text.slice(0, 1200) }
      );
      if (this.conversationHistory.length > 8) {
        this.conversationHistory = this.conversationHistory.slice(-8);
      }

      this.onResult({
        id: solveId,
        text: res.text,
        providerUsed: res.providerUsed,
        modelUsed: res.modelUsed,
        trigger,
        timestamp: Date.now(),
        done: true,
      });
    } catch (err) {
      this.onStatus(
        err instanceof Error ? `AI Error: ${err.message}` : "Failed to generate response."
      );
    } finally {
      clearTimeout(watchdog);
      this.solving = false;
      if (this.pendingVoiceSolve) {
        this.pendingVoiceSolve = false;
        this.lastAutoSolveAt = Date.now();
        this.lastSolvedTranscript = this.getTranscriptWindow();
        void this.solve("voice");
      }
    }
  }

  private buildRouter(settings: AppSettings): AutoModeRouter {
    const router = new AutoModeRouter();
    router.register(
      new OllamaAdapter("http://127.0.0.1:11434", settings.model, "gemma3:4b")
    );
    router.register(
      new GeminiAdapter([
        settings.apiKeys.gemini ?? "",
        settings.apiKeys.geminiBackup ?? "",
        settings.apiKeys.geminiBackup2 ?? "",
      ])
    );
    router.register(
      new ClaudeAdapter([
        settings.apiKeys.claude ?? "",
        settings.apiKeys.claudeBackup ?? "",
        settings.apiKeys.claudeBackup2 ?? "",
      ])
    );
    router.register(
      new OpenAIAdapter([
        settings.apiKeys.openai ?? "",
        settings.apiKeys.openaiBackup ?? "",
        settings.apiKeys.openaiBackup2 ?? "",
      ])
    );
    router.register(new CliAdapter("claude-cli"));
    router.register(new CliAdapter("codex-cli"));
    return router;
  }
}

function isBlackBitmap(buf: Buffer): boolean {
  if (buf.length === 0) return true;
  let nonBlackSamples = 0;
  for (let i = 0; i < buf.length; i += 16) {
    const b = buf[i] ?? 0;
    const g = buf[i + 1] ?? 0;
    const r = buf[i + 2] ?? 0;
    if (r + g + b > 15) {
      nonBlackSamples++;
      if (nonBlackSamples >= 4) return false;
    }
  }
  return true;
}

async function captureViaMacScreencapture(): Promise<Electron.NativeImage | null> {
  if (process.platform !== "darwin") return null;
  const tmpFile = path.join(os.tmpdir(), `3rdeye-cap-${Date.now()}.jpg`);
  try {
    await execFileAsync("screencapture", ["-x", "-t", "jpg", tmpFile], {
      timeout: 4000,
    });
    const img = nativeImage.createFromPath(tmpFile);
    return img.isEmpty() ? null : img;
  } catch {
    return null;
  } finally {
    fs.unlink(tmpFile, () => {});
  }
}

let compiledOcrBinPromise: Promise<string | null> | null = null;

async function ensureCompiledOcrBinary(): Promise<string | null> {
  if (compiledOcrBinPromise) return compiledOcrBinPromise;
  compiledOcrBinPromise = (async () => {
    const binPath = path.join(os.tmpdir(), "3rdeye-ocr-bin");
    if (fs.existsSync(binPath)) return binPath;
    const srcPath = path.join(os.tmpdir(), "3rdeye-ocr.swift");
    const swiftSource = `
import Foundation
import Vision
import AppKit
let url = URL(fileURLWithPath: CommandLine.arguments[1])
if let img = NSImage(contentsOf: url), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) {
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .fast
  let handler = VNImageRequestHandler(cgImage: cg, options: [:])
  try? handler.perform([req])
  let lines = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }
  print(lines.joined(separator: "\\n"))
}
`;
    try {
      fs.writeFileSync(srcPath, swiftSource);
      await execFileAsync("/usr/bin/swiftc", ["-O", srcPath, "-o", binPath], {
        timeout: 15000,
      });
      return binPath;
    } catch {
      return null;
    } finally {
      fs.unlink(srcPath, () => {});
    }
  })();
  return compiledOcrBinPromise;
}

async function extractTextOnMac(base64Jpeg: string): Promise<string> {
  const tmpFile = path.join(os.tmpdir(), `3rdeye-ocr-${Date.now()}.jpg`);
  try {
    fs.writeFileSync(tmpFile, Buffer.from(base64Jpeg, "base64"));
    const binPath = await ensureCompiledOcrBinary();
    if (binPath) {
      const { stdout } = await execFileAsync(binPath, [tmpFile], {
        timeout: 1500,
        maxBuffer: 512 * 1024,
      });
      return stdout;
    }
    const swiftScript = `
import Foundation
import Vision
import AppKit
let url = URL(fileURLWithPath: CommandLine.arguments[1])
if let img = NSImage(contentsOf: url), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) {
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .fast
  let handler = VNImageRequestHandler(cgImage: cg, options: [:])
  try? handler.perform([req])
  let lines = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }
  print(lines.joined(separator: "\\n"))
}
`;
    const { stdout } = await execFileAsync(
      "/usr/bin/swift",
      ["-e", swiftScript, tmpFile],
      { timeout: 2500, maxBuffer: 512 * 1024 }
    );
    return stdout;
  } catch {
    return "";
  } finally {
    fs.unlink(tmpFile, () => {});
  }
}
