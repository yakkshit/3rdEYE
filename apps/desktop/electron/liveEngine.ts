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
  searchWebForContext,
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
const AUTO_POLL_MS = 2000;
const POST_RESPONSE_COOLDOWN_MS = 8500;

export class LiveContextEngine {
  private timer: NodeJS.Timeout | null = null;
  private lastFrameHash = "";
  private lastAutoSolveAt = 0;
  private lastSolveCompletedAt = 0;
  private solving = false;
  private solveGeneration = 0;
  private pendingVoiceSolve = false;
  private transcribing = false;
  private pendingAudioChunk: string | null = null;
  private lastSolvedTranscript = "";
  private latestUtterance = "";
  private transcript: TranscriptEntry[] = [];
  private conversationHistory: ConversationTurn[] = [];
  private latestFrameBase64 = "";
  private latestAudioWavBase64 = "";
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
    const settings = this.getSettings();
    if (settings.provider === "auto" || settings.provider === "ollama") {
      void new OllamaAdapter(
        settings.ollamaBaseUrl || "http://127.0.0.1:11434",
        settings.model,
        "gemma3:4b",
        settings.ollamaBackupUrl || ""
      ).warmUp();
    }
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

  abortCurrentSolve(): void {
    this.solveGeneration++;
    this.solving = false;
    this.pendingVoiceSolve = false;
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
    appendDebugLog("whisper_transcript", clean);
    saveContextBuffer(this.transcript, this.lastFrameHash);

    const settings = this.getSettings();
    const wordCount = clean.split(/\s+/).length;
    const fullWindow = this.getTranscriptWindow();
    if (
      settings.liveModeEnabled &&
      settings.autoSolveEnabled === true &&
      !settings.frozen &&
      (settings.mode === "interview" || settings.mode === "duo") &&
      (clean.endsWith("?") || wordCount >= 4) &&
      fullWindow !== this.lastSolvedTranscript
    ) {
      if (this.solving) {
        this.pendingVoiceSolve = true;
      } else if (
        now - this.lastAutoSolveAt >= POST_RESPONSE_COOLDOWN_MS &&
        now - this.lastSolveCompletedAt >= POST_RESPONSE_COOLDOWN_MS
      ) {
        this.lastAutoSolveAt = now;
        this.lastSolvedTranscript = fullWindow;
        void this.solve("voice");
      }
    }
  }

  async processAudioChunk(wavBase64: string): Promise<void> {
    const settings = this.getSettings();
    if (!settings.liveModeEnabled) return;
    this.latestAudioWavBase64 = wavBase64;
    if (this.transcribing) {
      this.pendingAudioChunk = wavBase64;
      return;
    }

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
      const queued = this.pendingAudioChunk;
      this.pendingAudioChunk = null;
      if (queued) {
        void this.processAudioChunk(queued);
      }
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

  async captureScreenBase64(
    forceFresh = false
  ): Promise<{ base64: string; hash: string } | null> {
    const now = Date.now();
    if (!forceFresh && this.latestFrameBase64 && now - this.lastCaptureAt < 1200) {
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

    if (img.getSize().width > 1280) {
      img = img.resize({ width: 1280 });
    }

    const jpeg = img.toJPEG(62);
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

    try {
      const frame = await this.captureScreenBase64(true);
      if (!frame) return;
      const now = Date.now();
      if (
        settings.autoSolveEnabled === true &&
        frame.hash !== this.lastFrameHash &&
        now - this.lastAutoSolveAt >= POST_RESPONSE_COOLDOWN_MS &&
        now - this.lastSolveCompletedAt >= POST_RESPONSE_COOLDOWN_MS
      ) {
        this.lastFrameHash = frame.hash;
        this.lastAutoSolveAt = now;
        void this.solve("auto-screen", frame.base64);
      }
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
    const myGen = ++this.solveGeneration;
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

      const previousHash = this.lastFrameHash;
      const freshFrame = preCapturedBase64
        ? null
        : await this.captureScreenBase64(true);
      const screenshotBase64 = preCapturedBase64 ?? freshFrame?.base64;
      const sameScreenRetry =
        trigger === "manual" &&
        Boolean(freshFrame?.hash) &&
        freshFrame?.hash === previousHash;
      if (freshFrame?.hash) {
        this.lastFrameHash = freshFrame.hash;
      }

      const needsOcrNow =
        Boolean(screenshotBase64) &&
        process.platform === "darwin" &&
        (settings.provider === "ollama" ||
          settings.provider === "auto" ||
          settings.provider === "claude-cli" ||
          settings.provider === "codex-cli" ||
          settings.provider === "gemini-cli" ||
          !hasCloudKey);

      let screenOcr =
        needsOcrNow && screenshotBase64
          ? await extractTextOnMac(screenshotBase64)
          : "";

      const hasErrorOnScreen =
        /wrong answer|runtime error|compile error|time limit|expected|traceback/i.test(
          screenOcr
        );
      const transcriptWindow = this.getTranscriptWindow().slice(-900);
      const solveId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const solveStartedAt = Date.now();
      appendDebugLog(
        "solve_start",
        `trigger=${trigger} provider=${settings.provider} model=${settings.model} hash=${freshFrame?.hash ?? "pre"} sameScreen=${sameScreenRetry} hasErr=${hasErrorOnScreen} transcript="${transcriptWindow.slice(-120)}"`
      );

      let webContext = "";
      const rawSearchSeed = (
        this.latestUtterance ||
        transcriptWindow ||
        screenOcr.slice(0, 200)
      ).trim();
      const explicitSearchCmd =
        /duck\s*duck\s*go|duckduckgo|search\s+(the\s+)?web|look\s+(it\s+)?up|search\s+online|check\s+online/i.test(
          rawSearchSeed
        );
      const searchSeed = rawSearchSeed
        .replace(/^(please\s+)?(duck\s*duck\s*go|duckduckgo|search\s+(the\s+)?web|look\s+(it\s+)?up|search\s+online|check\s+online)\s*/i, "")
        .trim() || screenOcr.slice(0, 180).trim();
      const shouldSearchWeb =
        settings.webSearchEnabled &&
        searchSeed.length >= 6 &&
        (explicitSearchCmd ||
          settings.mode === "general" ||
          /latest|2025|2026|version|api|rate limit|benchmark|compare|vs\b|architecture|system design|how does|what is|explain|difference between|cap theorem|consistent hashing|kafka|redis|postgres|react|next\.js|kubernetes/i.test(
            searchSeed
          ));
      if (shouldSearchWeb) {
        const searchRes = await searchWebForContext(searchSeed, {
          tavilyKey: settings.apiKeys.tavily,
          firecrawlKey: settings.apiKeys.firecrawl,
        });
        if (searchRes) {
          webContext = `Verified Web Search Context (${searchRes.provider}):\n${searchRes.summary}`;
          appendDebugLog("web_search", `provider=${searchRes.provider} query="${searchSeed.slice(0, 80)}"`);
        }
      }

      const recentTurns =
        hasErrorOnScreen || sameScreenRetry
          ? ""
          : this.conversationHistory
              .slice(-4)
              .map(
                (t) => `${t.role === "question" ? "Q" : "A"}: ${t.text.slice(0, 260)}`
              )
              .join("\n");

      const spokenSnippet = (this.latestUtterance || transcriptWindow).slice(-400).trim();
      const basePrompt =
        hasErrorOnScreen || sameScreenRetry
          ? `DEBUG & FIX MODE: The screen shows a failing/wrong solution or the candidate is requesting a fresh fix.${spokenSnippet ? ` Spoken audio context: "${spokenSnippet}".` : ""} Inspect the failing test case (e.g. Expected vs Output, negative numbers, zero, empty input, or edge cases), explain the exact bug in 1 sentence, and write the COMPLETE, verified, bug-free optimal code (plus briefly note the brute-force vs optimal trade-off if helpful).`
          : spokenSnippet
            ? `Primary Audio Context (interviewer/candidate speech): "${spokenSnippet}"\nUse BOTH this spoken audio AND the current screen image/text together as primary context. For coding problems, ALWAYS present **1. Brute Force (Naive Approach + complexity + bottleneck)** FIRST, then **2. Optimal Solution (complete bug-free code + inline WHY comments + complexity)**.`
            : "Use BOTH the current screen image/text and any spoken audio context as primary context. For coding problems, ALWAYS present **1. Brute Force (Naive Approach + complexity + bottleneck)** FIRST, then **2. Optimal Solution (complete bug-free code + inline WHY comments + complexity)**.";

      const buildFullPrompt = (ocr: string) => {
        const parts = [basePrompt];
        if (recentTurns) {
          parts.push(`Prior:\n${recentTurns}`);
        }
        if (webContext) {
          parts.push(webContext);
        }
        if (ocr.trim()) {
          parts.push(
            `Extracted Screen Text (OCR hint only — ALWAYS trust the screenshot image for exact operators like == vs =, !=, and indentation):\n${ocr.trim().slice(0, 1600)}`
          );
        }
        return parts.join("\n\n");
      };

      const router = this.buildRouter(settings);
      const systemPrompt =
        settings.mode === "general"
          ? "You are 3rdeye, a crisp, accurate desktop copilot. Answer the user's question or screen task directly and concisely. Trust the screenshot image over OCR for exact syntax (`==` vs `=`). Use plain code formatting and plain complexity like `O(n)` — NEVER use LaTeX dollar signs."
          : "You are 3rdeye, an elite real-time interview copilot helping the candidate get hired. Put yourself in the candidate's shoes and use BOTH the screen image/text and spoken audio transcript as primary context (plus any Verified Web Search Context):\n- **Image + Audio Ground Truth:** ALWAYS read the attached screenshot image for exact code syntax (`==` vs `=`, `!=`, operators, indentation) rather than trusting fuzzy OCR, and combine it with what the interviewer/candidate just said in the audio transcript.\n- **Coding / Algorithm Problems (Brute Force FIRST, then Optimal):** ALWAYS structure coding answers in two clear parts so the candidate can walk the interviewer through both:\n  1. **Brute Force (Naive / Baseline):** Brief spoken intuition (1-2 sentences), short brute-force code or clear steps, `O(...)` time/space complexity, and 1 sentence on the bottleneck.\n  2. **Optimal (Best Way):** 1-2 sentences on why it beats brute force, then **complete, verified, bug-free optimal code** with **concise inline comments explaining WHY each key step/data structure is chosen** (mentally verify edge cases: `n < 0`, `0`, empty input, duplicates, overflow), plus `O(...)` time/space complexity.\n- **Debugging (`Wrong Answer` / `Expected vs Output`):** Explicitly identify the exact bug in 1 sentence and provide the complete, verified, bug-free fix.\n- **AI-Assisted Round:** If the interviewer asks the candidate to use AI/Copilot, give: (1) a crisp copy-paste prompt for the AI tool, (2) step-by-step verification/testing steps, and (3) the verified solution.\n- **System Design / Architecture:** Concise requirements, core components, data flow, and scaling trade-offs.\n- **Behavioral / HR:** Natural, first-person STAR talking points the candidate can speak directly (no unnecessary code).\n- **Conceptual / Follow-up:** Direct, high-signal explanation + concrete example.\nNEVER critique the candidate, NEVER repeat buggy code, and NEVER use LaTeX `$` (write plain backticks like `O(n)`).";

      const emitChunk = (chunk: {
        text: string;
        done: boolean;
        providerUsed: string;
        modelUsed: string;
      }) => {
        if (myGen !== this.solveGeneration) return;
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
            audioBase64: this.latestAudioWavBase64 || undefined,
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

      if (myGen !== this.solveGeneration) return;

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
      appendDebugLog(
        "solve_done",
        `provider=${res.providerUsed} model=${res.modelUsed} ms=${Date.now() - solveStartedAt} preview="${res.text.replace(/\s+/g, " ").slice(0, 140)}"`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to generate response.";
      appendDebugLog("solve_error", msg);
      this.onStatus(
        err instanceof Error ? `AI Error: ${msg}` : "Failed to generate response."
      );
    } finally {
      clearTimeout(watchdog);
      this.solving = false;
      this.lastSolveCompletedAt = Date.now();
      if (this.pendingVoiceSolve) {
        this.pendingVoiceSolve = false;
        const s = this.getSettings();
        if (!s.frozen) {
          this.lastAutoSolveAt = Date.now();
          this.lastSolvedTranscript = this.getTranscriptWindow();
          void this.solve("voice");
        }
      }
    }
  }

  private buildRouter(settings: AppSettings): AutoModeRouter {
    const router = new AutoModeRouter();
    router.register(
      new OllamaAdapter(
        settings.ollamaBaseUrl || "http://127.0.0.1:11434",
        settings.model,
        "gemma3:4b",
        settings.ollamaBackupUrl || ""
      )
    );
    router.register(
      new GeminiAdapter(
        [
          settings.apiKeys.gemini ?? "",
          settings.apiKeys.geminiBackup ?? "",
          settings.apiKeys.geminiBackup2 ?? "",
        ],
        settings.model.startsWith("gemini-") ? settings.model : undefined
      )
    );
    router.register(
      new ClaudeAdapter(
        [
          settings.apiKeys.claude ?? "",
          settings.apiKeys.claudeBackup ?? "",
          settings.apiKeys.claudeBackup2 ?? "",
        ],
        settings.model.startsWith("claude-") ? settings.model : undefined
      )
    );
    router.register(
      new OpenAIAdapter(
        [
          settings.apiKeys.openai ?? "",
          settings.apiKeys.openaiBackup ?? "",
          settings.apiKeys.openaiBackup2 ?? "",
        ],
        settings.model.startsWith("gpt-") || settings.model.startsWith("o3-")
          ? settings.model
          : undefined
      )
    );
    router.register(new CliAdapter("claude-cli"));
    router.register(new CliAdapter("codex-cli"));
    router.register(new CliAdapter("gemini-cli"));
    return router;
  }
}

function saveContextBuffer(
  transcript: TranscriptEntry[],
  frameHash: string
): void {
  try {
    const dir = path.join(os.homedir(), ".3rdeye");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "context-buffer.json"),
      JSON.stringify(
        {
          updatedAt: new Date().toISOString(),
          frameHash,
          transcript: transcript.slice(-20),
        },
        null,
        2
      )
    );
  } catch {
    // ignore buffer write errors
  }
}

function appendDebugLog(event: string, detail: string): void {
  try {
    const dir = path.join(os.homedir(), ".3rdeye");
    fs.mkdirSync(dir, { recursive: true });
    const logPath = path.join(dir, "live-debug.log");
    if (fs.existsSync(logPath) && fs.statSync(logPath).size > 512 * 1024) {
      const tail = fs.readFileSync(logPath, "utf-8").slice(-128 * 1024);
      fs.writeFileSync(logPath, tail);
    }
    const line = `[${new Date().toISOString()}] [${event}] ${detail}\n`;
    fs.appendFileSync(logPath, line);
  } catch {
    // ignore debug log errors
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

async function extractTextOnMac(base64Jpeg: string): Promise<string> {
  const tmpFile = path.join(os.tmpdir(), `3rdeye-ocr-${Date.now()}.jpg`);
  try {
    fs.writeFileSync(tmpFile, Buffer.from(base64Jpeg, "base64"));
    const jxaScript = `
ObjC.import("Foundation");
ObjC.import("Vision");
const url = $.NSURL.fileURLWithPath(${JSON.stringify(tmpFile)});
const req = $.VNRecognizeTextRequest.alloc.init;
const handler = $.VNImageRequestHandler.alloc.initWithURLOptions(url, $.NSDictionary.dictionary);
handler.performRequestsError($([req]), Ref());
const results = req.results;
const lines = [];
if (results) {
  for (let i = 0; i < results.count; i++) {
    const obs = results.objectAtIndex(i);
    const cand = obs.topCandidates(1);
    if (cand && cand.count > 0) lines.push(cand.objectAtIndex(0).string.js);
  }
}
lines.join("\\n");
`;
    const { stdout } = await execFileAsync(
      "/usr/bin/osascript",
      ["-l", "JavaScript", "-e", jxaScript],
      { timeout: 4500, maxBuffer: 512 * 1024 }
    );
    return stdout.trim();
  } catch {
    return "";
  } finally {
    fs.unlink(tmpFile, () => {});
  }
}
