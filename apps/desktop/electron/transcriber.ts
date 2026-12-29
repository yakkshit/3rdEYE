import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { AppSettings } from "@3rdeye/shared";

const execFileAsync = promisify(execFile);

const NOISE_ONLY_RE =
  /^\s*(\[[^\]]*\]|\([^)]*\)|\.+|you\.?|yeah\.?|thank you( for watching)?\.?|thanks( for watching)?\.?|subscribe\.?|bye\.?)\s*$/i;

const EXTRA_PATH = [
  process.env.PATH ?? "",
  "/opt/homebrew/bin",
  "/usr/local/bin",
  path.join(os.homedir(), ".local", "bin"),
].join(":");

export interface TranscribeResult {
  text: string;
  error?: string;
}

/**
 * Transcribes a 16kHz mono WAV audio chunk using local Whisper (if installed)
 * or falls back to OpenAI Whisper / Gemini multimodal audio transcription.
 */
export async function transcribeAudioChunk(
  wavBase64: string,
  settings: AppSettings
): Promise<TranscribeResult> {
  if (!wavBase64) return { text: "" };

  const hasCloud = Boolean(
    settings.apiKeys.openai?.trim() ||
      settings.apiKeys.openaiBackup?.trim() ||
      settings.apiKeys.openaiBackup2?.trim() ||
      settings.apiKeys.gemini?.trim() ||
      settings.apiKeys.geminiBackup?.trim() ||
      settings.apiKeys.geminiBackup2?.trim()
  );

  // 1. Local Whisper CLI (whisper-cli / whisper-cpp / mlx_whisper / whisper)
  const localAttempt = await tryLocalWhisper(
    wavBase64,
    settings.whisperLanguage ?? "en"
  );
  if (localAttempt.found) {
    return { text: cleanTranscript(localAttempt.text) };
  }

  // 2. OpenAI Whisper API (primary + backup + 3rd backup)
  for (const key of [
    settings.apiKeys.openai,
    settings.apiKeys.openaiBackup,
    settings.apiKeys.openaiBackup2,
  ]) {
    if (key?.trim()) {
      const text = await tryOpenAiWhisper(wavBase64, key.trim());
      if (text) return { text: cleanTranscript(text) };
    }
  }

  // 3. Gemini native audio understanding (primary + backup + 3rd backup)
  for (const key of [
    settings.apiKeys.gemini,
    settings.apiKeys.geminiBackup,
    settings.apiKeys.geminiBackup2,
  ]) {
    if (key?.trim()) {
      const text = await tryGeminiAudio(wavBase64, key.trim());
      if (text) return { text: cleanTranscript(text) };
    }
  }

  if (!hasCloud) {
    return {
      text: "",
      error: "Install Local Whisper or add a Gemini/OpenAI key in Settings for voice.",
    };
  }

  return { text: "" };
}

function cleanTranscript(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed || NOISE_ONLY_RE.test(trimmed)) return "";
  return trimmed;
}

async function tryLocalWhisper(
  wavBase64: string,
  language: "en" | "auto" = "en"
): Promise<{ found: boolean; text: string }> {
  const tmpWav = path.join(os.tmpdir(), `3rdeye-aud-${Date.now()}.wav`);
  try {
    fs.writeFileSync(tmpWav, Buffer.from(wavBase64, "base64"));

    const multilingualModels = [
      path.join(os.homedir(), ".cache", "whisper", "ggml-small.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-base.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-tiny.bin"),
      "/opt/homebrew/share/whisper-cpp/models/ggml-tiny.bin",
    ];
    const englishModels = [
      path.join(os.homedir(), ".cache", "whisper", "ggml-base.en.bin"),
      path.join(os.homedir(), ".cache", "whisper", "ggml-tiny.en.bin"),
      "/opt/homebrew/share/whisper-cpp/models/ggml-tiny.en.bin",
    ];
    const multiModel = multilingualModels.find((p) => fs.existsSync(p));
    const englishModel = englishModels.find((p) => fs.existsSync(p));
    const existingModel =
      language === "auto"
        ? (multiModel ?? englishModel)
        : (englishModel ?? multiModel);
    if (existingModel) {
      try {
        const isMultilingualFile = existingModel === multiModel && !existingModel.includes(".en.");
        const args = [
          "-m",
          existingModel,
          "-f",
          tmpWav,
          "-nt",
          "-np",
          "--no-speech-thold",
          "0.65",
          ...(isMultilingualFile ? ["-l", language] : []),
        ];
        const { stdout } = await execFileAsync("whisper-cli", args, {
          timeout: 5500,
          env: { ...process.env, PATH: EXTRA_PATH },
        });
        return { found: true, text: stdout };
      } catch {
        // try next whisper binary
      }
    }

    // Try mlx_whisper (Apple Silicon) or openai-whisper CLI
    for (const bin of ["mlx_whisper", "whisper"]) {
      try {
        const { stdout } = await execFileAsync(
          bin,
          [tmpWav, "--model", "tiny", "--output_format", "txt"],
          {
            timeout: 5500,
            env: { ...process.env, PATH: EXTRA_PATH },
          }
        );
        const txtFile = tmpWav.replace(/\.wav$/, ".txt");
        if (fs.existsSync(txtFile)) {
          const text = fs.readFileSync(txtFile, "utf-8");
          fs.unlink(txtFile, () => {});
          return { found: true, text };
        }
        return { found: true, text: stdout };
      } catch {
        // binary not installed or failed
      }
    }

    return { found: false, text: "" };
  } finally {
    fs.unlink(tmpWav, () => {});
  }
}

async function tryOpenAiWhisper(wavBase64: string, apiKey: string): Promise<string> {
  try {
    const buf = Buffer.from(wavBase64, "base64");
    const form = new FormData();
    form.append("file", new Blob([buf], { type: "audio/wav" }), "audio.wav");
    form.append("model", "whisper-1");

    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return "";
    const data = (await res.json()) as { text?: string };
    return data.text ?? "";
  } catch {
    return "";
  }
}

async function tryGeminiAudio(wavBase64: string, apiKey: string): Promise<string> {
  for (const model of ["gemini-2.5-flash", "gemini-2.0-flash"]) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(7000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: "Transcribe only the clearly spoken English words in this short audio clip. If there is only silence or background noise, return an empty string.",
                  },
                  { inline_data: { mime_type: "audio/wav", data: wavBase64 } },
                ],
              },
            ],
          }),
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("") ?? "";
      if (text.trim()) return text;
    } catch {
      // try next Gemini model
    }
  }
  return "";
}
