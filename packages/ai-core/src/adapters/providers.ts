import type { AIStreamChunk, LiveContextInput, ProviderAdapter } from "../types.js";

export class OllamaAdapter implements ProviderAdapter {
  readonly id = "ollama" as const;
  private cachedModels: string[] = [];
  private cachedAt = 0;
  private activeBaseUrl: string;

  constructor(
    private readonly baseUrl = "http://127.0.0.1:11434",
    private readonly model = "gemma3:4b",
    private readonly visionModel = "gemma3:4b",
    private readonly backupBaseUrl = ""
  ) {
    this.activeBaseUrl = (baseUrl || "http://127.0.0.1:11434").replace(/\/+$/, "");
  }

  private getEndpoints(): string[] {
    return [this.baseUrl, this.backupBaseUrl]
      .map((u) => (u ?? "").trim().replace(/\/+$/, ""))
      .filter((u, i, a) => Boolean(u) && a.indexOf(u) === i);
  }

  private async getInstalledModels(): Promise<string[]> {
    const now = Date.now();
    if (this.cachedModels.length > 0 && now - this.cachedAt < 15_000) {
      return this.cachedModels;
    }
    for (const endpoint of this.getEndpoints()) {
      try {
        const res = await fetch(`${endpoint}/api/tags`, {
          signal: AbortSignal.timeout(3000),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { models?: Array<{ name?: string }> };
        const models = (data.models ?? [])
          .map((m) => m.name ?? "")
          .filter(Boolean);
        this.activeBaseUrl = endpoint;
        this.cachedModels = models;
        this.cachedAt = now;
        return models;
      } catch {
        // try backup endpoint
      }
    }
    return this.cachedModels;
  }

  async isAvailable(): Promise<boolean> {
    const models = await this.getInstalledModels();
    return models.length > 0;
  }

  static async unloadModel(baseUrl: string, modelName: string): Promise<void> {
    if (!modelName.trim()) return;
    try {
      await fetch(`${baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(3000),
        body: JSON.stringify({
          model: modelName,
          prompt: "",
          keep_alive: 0,
        }),
      });
    } catch {
      // ignore if Ollama offline
    }
  }

  static async warmUpModel(baseUrl: string, modelName: string): Promise<void> {
    if (!modelName.trim()) return;
    try {
      await fetch(`${baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model: modelName,
          prompt: "",
          keep_alive: "5m",
        }),
      });
    } catch {
      // ignore warmup errors
    }
  }

  async warmUp(): Promise<void> {
    try {
      const installed = await this.getInstalledModels();
      if (installed.length === 0) return;
      const model =
        installed.find((m) => m === this.model) ??
        installed.find((m) => m.startsWith(`${this.model.split(":")[0]}:`)) ??
        installed.find((m) => !/embed/i.test(m));
      if (!model) return;
      await fetch(`${this.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model,
          prompt: "",
          keep_alive: "10m",
        }),
      });
    } catch {
      // ignore background warmup errors
    }
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    return this.generateStream(input);
  }

  async generateStream(
    input: LiveContextInput,
    onChunk?: (chunk: AIStreamChunk) => void
  ): Promise<AIStreamChunk> {
    const installed = await this.getInstalledModels();
    if (installed.length === 0) {
      throw new Error("No Ollama models installed. Pull qwen2.5-coder:3b or gemma3:4b in Settings.");
    }

    const resolveInstalled = (wanted: string): string | undefined => {
      const exact = installed.find((m) => m === wanted);
      if (exact) return exact;
      const family = wanted.split(":")[0] ?? wanted;
      return installed.find((m) => m === family || m.startsWith(`${family}:`));
    };

    const visionInstalled = installed.find((m) =>
      /vision|llava|moondream|vl|gemma3/i.test(m)
    );
    const textFallback =
      resolveInstalled(this.model) ??
      installed.find((m) => !/embed/i.test(m)) ??
      installed[0]!;

    const prompt = buildPrompt(input);
    const hasOcrText = input.prompt.includes("Extracted Screen Text");
    const visionPattern = /vision|llava|moondream|vl|gemma3/i;
    const textSupportsVision = visionPattern.test(textFallback);
    const resolvedVision = textSupportsVision
      ? textFallback
      : (resolveInstalled(this.visionModel) ?? visionInstalled);
    // Use vision model when the active model supports vision OR when no OCR text was extracted;
    // otherwise honor the user's chosen coding/fine-tuned model (e.g. yakkshit/3rdeye-copilot).
    const useImage = Boolean(
      input.screenshotBase64 &&
        resolvedVision &&
        (textSupportsVision || !hasOcrText)
    );
    let activeModel = useImage && resolvedVision ? resolvedVision : textFallback;
    const shouldStream = Boolean(onChunk);

    const controller = new AbortController();
    const headerTimeout = setTimeout(() => controller.abort(), 45000);
    let res: Response;
    const sendChat = async (modelToUse: string, includeImage: boolean) =>
      fetch(`${this.activeBaseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: modelToUse,
          stream: shouldStream,
          keep_alive: "5m",
          options: {
            num_ctx: 4096,
            num_predict: 650,
            temperature: 0.3,
            repeat_penalty: 1.15,
          },
          messages: [
            ...(input.systemPrompt
              ? [{ role: "system", content: input.systemPrompt }]
              : []),
            {
              role: "user",
              content: prompt,
              ...(includeImage && input.screenshotBase64
                ? { images: [input.screenshotBase64] }
                : {}),
            },
          ],
        }),
      });

    try {
      res = await sendChat(activeModel, useImage);
      if (res.status === 400 && useImage) {
        // Selected model does not support multimodal images; retry text-only on coding/text model
        activeModel = textFallback;
        res = await sendChat(activeModel, false);
      }
    } finally {
      clearTimeout(headerTimeout);
    }

    if (!res.ok) {
      this.cachedAt = 0;
      throw new Error(`Ollama error (${res.status}): ${await res.text()}`);
    }

    if (!shouldStream || !res.body) {
      const data = (await res.json()) as { message?: { content?: string } };
      return {
        text: data.message?.content ?? "",
        done: true,
        providerUsed: "ollama",
        modelUsed: activeModel,
      };
    }

    let fullText = "";
    await readNdjsonStream(res.body, (line) => {
      try {
        const parsed = JSON.parse(line) as {
          message?: { content?: string };
          done?: boolean;
        };
        const delta = parsed.message?.content ?? "";
        if (delta) {
          fullText += delta;
          onChunk?.({
            text: fullText,
            done: Boolean(parsed.done),
            providerUsed: "ollama",
            modelUsed: activeModel,
          });
        }
      } catch {
        // ignore partial JSON line
      }
    });

    return {
      text: fullText,
      done: true,
      providerUsed: "ollama",
      modelUsed: activeModel,
    };
  }
}

export class GeminiAdapter implements ProviderAdapter {
  readonly id = "gemini" as const;
  private readonly keys: string[];

  constructor(
    apiKey?: string | string[],
    private readonly model = "gemini-2.5-flash"
  ) {
    this.keys = normalizeKeys(apiKey);
  }

  async isAvailable(): Promise<boolean> {
    return this.keys.length > 0;
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    return this.generateStream(input);
  }

  async generateStream(
    input: LiveContextInput,
    onChunk?: (chunk: AIStreamChunk) => void
  ): Promise<AIStreamChunk> {
    if (this.keys.length === 0) throw new Error("Gemini API key not configured");
    const parts: Array<Record<string, unknown>> = [{ text: buildPrompt(input) }];
    if (input.screenshotBase64) {
      parts.push({
        inline_data: { mime_type: "image/jpeg", data: input.screenshotBase64 },
      });
    }
    if (input.audioBase64) {
      parts.push({
        inline_data: { mime_type: "audio/wav", data: input.audioBase64 },
      });
    }

    const isDebugging = /wrong answer|expected|runtime error|traceback|failed/i.test(
      input.prompt
    );
    const candidates = [
      this.model,
      ...(isDebugging
        ? ["gemini-2.5-pro", "gemini-2.5-flash"]
        : ["gemini-2.5-flash", "gemini-2.5-pro"]),
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
    ].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i);
    let lastErr = "Gemini request failed";

    for (const apiKey of this.keys) {
      for (const modelName of candidates) {
        try {
          const endpoint = onChunk
            ? `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?alt=sse&key=${apiKey}`
            : `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              ...(input.systemPrompt
                ? { system_instruction: { parts: [{ text: input.systemPrompt }] } }
                : {}),
              generationConfig: {
                maxOutputTokens: 1400,
                temperature: 0.25,
              },
              contents: [{ parts }],
            }),
          });

          if (!res.ok) {
            lastErr = `Gemini (${modelName}) error ${res.status}: ${await res.text()}`;
            continue;
          }

          if (!onChunk || !res.body) {
            const data = (await res.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const text =
              data.candidates?.[0]?.content?.parts
                ?.map((p) => p.text ?? "")
                .join("")
                .trim() ?? "";
            if (!text) {
              lastErr = `Gemini (${modelName}) returned empty response`;
              continue;
            }
            return { text, done: true, providerUsed: "gemini", modelUsed: modelName };
          }

          let fullText = "";
          await readSseStream(res.body, (dataStr) => {
            try {
              const parsed = JSON.parse(dataStr) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              };
              const delta =
                parsed.candidates?.[0]?.content?.parts
                  ?.map((p) => p.text ?? "")
                  .join("") ?? "";
              if (delta) {
                fullText += delta;
                onChunk({
                  text: fullText,
                  done: false,
                  providerUsed: "gemini",
                  modelUsed: modelName,
                });
              }
            } catch {
              // ignore partial SSE payload
            }
          });

          if (!fullText.trim()) {
            lastErr = `Gemini (${modelName}) returned empty stream`;
            continue;
          }
          return {
            text: fullText,
            done: true,
            providerUsed: "gemini",
            modelUsed: modelName,
          };
        } catch (err) {
          lastErr = err instanceof Error ? err.message : "Gemini network error";
          continue;
        }
      }
    }

    throw new Error(lastErr);
  }
}

export class ClaudeAdapter implements ProviderAdapter {
  readonly id = "claude" as const;
  private readonly keys: string[];

  constructor(
    apiKey?: string | string[],
    private readonly model = "claude-3-7-sonnet-latest"
  ) {
    this.keys = normalizeKeys(apiKey);
  }

  async isAvailable(): Promise<boolean> {
    return this.keys.length > 0;
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    return this.generateStream(input);
  }

  async generateStream(
    input: LiveContextInput,
    onChunk?: (chunk: AIStreamChunk) => void
  ): Promise<AIStreamChunk> {
    if (this.keys.length === 0) throw new Error("Claude API key not configured");
    const content: Array<Record<string, unknown>> = [];
    if (input.screenshotBase64) {
      content.push({
        type: "image",
        source: {
          type: "base64",
          media_type: "image/jpeg",
          data: input.screenshotBase64,
        },
      });
    }
    content.push({ type: "text", text: buildPrompt(input) });

    const shouldStream = Boolean(onChunk);
    let lastErr = "Claude request failed";

    for (const apiKey of this.keys) {
      try {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          signal: AbortSignal.timeout(25000),
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: this.model,
            max_tokens: 1024,
            stream: shouldStream,
            ...(input.systemPrompt ? { system: input.systemPrompt } : {}),
            messages: [{ role: "user", content }],
          }),
        });

        if (!res.ok) {
          lastErr = `Claude error (${res.status}): ${await res.text()}`;
          continue;
        }

        if (!shouldStream || !res.body) {
          const data = (await res.json()) as {
            content?: Array<{ type: string; text?: string }>;
          };
          const text = data.content?.find((c) => c.type === "text")?.text ?? "";
          return { text, done: true, providerUsed: "claude", modelUsed: this.model };
        }

        let fullText = "";
        await readSseStream(res.body, (dataStr) => {
          try {
            const parsed = JSON.parse(dataStr) as {
              type?: string;
              delta?: { type?: string; text?: string };
            };
            if (parsed.type === "content_block_delta" && parsed.delta?.text) {
              fullText += parsed.delta.text;
              onChunk?.({
                text: fullText,
                done: false,
                providerUsed: "claude",
                modelUsed: this.model,
              });
            }
          } catch {
            // ignore partial SSE
          }
        });

        return {
          text: fullText,
          done: true,
          providerUsed: "claude",
          modelUsed: this.model,
        };
      } catch (err) {
        lastErr = err instanceof Error ? err.message : "Claude network error";
        continue;
      }
    }

    throw new Error(lastErr);
  }
}

export class OpenAIAdapter implements ProviderAdapter {
  readonly id = "openai" as const;
  private readonly keys: string[];

  constructor(
    apiKey?: string | string[],
    private readonly model = "gpt-4o-mini",
    private readonly baseUrl = "https://api.openai.com/v1"
  ) {
    this.keys = normalizeKeys(apiKey);
  }

  async isAvailable(): Promise<boolean> {
    return this.keys.length > 0;
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    return this.generateStream(input);
  }

  async generateStream(
    input: LiveContextInput,
    onChunk?: (chunk: AIStreamChunk) => void
  ): Promise<AIStreamChunk> {
    if (this.keys.length === 0) throw new Error("OpenAI API key not configured");
    const content: Array<Record<string, unknown>> = [
      { type: "text", text: buildPrompt(input) },
    ];
    if (input.screenshotBase64) {
      content.push({
        type: "image_url",
        image_url: { url: `data:image/jpeg;base64,${input.screenshotBase64}` },
      });
    }

    const shouldStream = Boolean(onChunk);
    let lastErr = "OpenAI request failed";

    for (const apiKey of this.keys) {
      try {
        const res = await fetch(`${this.baseUrl}/chat/completions`, {
          method: "POST",
          signal: AbortSignal.timeout(25000),
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: this.model,
            stream: shouldStream,
            messages: [
              ...(input.systemPrompt
                ? [{ role: "system", content: input.systemPrompt }]
                : []),
              { role: "user", content },
            ],
          }),
        });

        if (!res.ok) {
          lastErr = `OpenAI error (${res.status}): ${await res.text()}`;
          continue;
        }

        if (!shouldStream || !res.body) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = data.choices?.[0]?.message?.content ?? "";
          return { text, done: true, providerUsed: "openai", modelUsed: this.model };
        }

        let fullText = "";
        await readSseStream(res.body, (dataStr) => {
          if (dataStr === "[DONE]") return;
          try {
            const parsed = JSON.parse(dataStr) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content ?? "";
            if (delta) {
              fullText += delta;
              onChunk?.({
                text: fullText,
                done: false,
                providerUsed: "openai",
                modelUsed: this.model,
              });
            }
          } catch {
            // ignore partial SSE
          }
        });

        return {
          text: fullText,
          done: true,
          providerUsed: "openai",
          modelUsed: this.model,
        };
      } catch (err) {
        lastErr = err instanceof Error ? err.message : "OpenAI network error";
        continue;
      }
    }

    throw new Error(lastErr);
  }
}

/**
 * Connects to any Rust-based local OpenAI-compatible inference server
 * (such as mistral.rs or llama-server) running on localhost:1234.
 */
export class RustLocalAdapter extends OpenAIAdapter {
  constructor(baseUrl = "http://127.0.0.1:1234/v1", model = "local-model") {
    super("local-rust", model, baseUrl);
  }

  override async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch("http://127.0.0.1:1234/v1/models", {
        signal: AbortSignal.timeout(1000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}

function normalizeKeys(apiKey?: string | string[]): string[] {
  if (!apiKey) return [];
  const list = Array.isArray(apiKey) ? apiKey : [apiKey];
  return list.map((k) => k.trim()).filter(Boolean);
}

function buildPrompt(input: LiveContextInput): string {
  const sections: string[] = [];
  if (input.transcriptWindow?.trim()) {
    sections.push(`Recent Audio Context:\n${input.transcriptWindow.trim()}`);
  }
  sections.push(input.prompt);
  return sections.join("\n\n");
}

async function readNdjsonStream(
  body: ReadableStream<Uint8Array>,
  onLine: (line: string) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) onLine(trimmed);
      }
    }
    if (buffer.trim()) onLine(buffer.trim());
  } finally {
    reader.releaseLock();
  }
}

async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onData: (data: string) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith("data:")) {
          const payload = trimmed.slice(5).trim();
          if (payload) onData(payload);
        }
      }
    }
    const tail = buffer.trim();
    if (tail.startsWith("data:")) {
      const payload = tail.slice(5).trim();
      if (payload) onData(payload);
    }
  } finally {
    reader.releaseLock();
  }
}
