import type { AIStreamChunk, LiveContextInput, ProviderAdapter } from "../types.js";

export class OllamaAdapter implements ProviderAdapter {
  readonly id = "ollama" as const;

  constructor(
    private readonly baseUrl = "http://127.0.0.1:11434",
    private readonly model = "qwen2.5-coder:7b",
    private readonly visionModel = "llama3.2-vision:11b"
  ) {}

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { models?: Array<{ name?: string }> };
      return (data.models?.length ?? 0) > 0;
    } catch {
      return false;
    }
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    let installed: string[] = [];
    try {
      const tagsRes = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(1500),
      });
      if (tagsRes.ok) {
        const tags = (await tagsRes.json()) as {
          models?: Array<{ name?: string }>;
        };
        installed = (tags.models ?? [])
          .map((m) => m.name ?? "")
          .filter(Boolean);
      }
    } catch {
      // ignore tag probe errors
    }

    const hasModel = (name: string) =>
      installed.some((m) => m === name || m.startsWith(`${name.split(":")[0]}:`));

    const visionInstalled = installed.find((m) =>
      /vision|llava|moondream|vl/i.test(m)
    );
    const textFallback =
      (hasModel(this.model) ? this.model : undefined) ??
      installed.find((m) => !/embed/i.test(m)) ??
      this.model;

    const useImage = Boolean(
      input.screenshotBase64 && (hasModel(this.visionModel) || visionInstalled)
    );
    const activeModel = useImage
      ? hasModel(this.visionModel)
        ? this.visionModel
        : (visionInstalled ?? textFallback)
      : textFallback;

    const prompt = buildPrompt(input);

    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        model: activeModel,
        stream: false,
        messages: [
          ...(input.systemPrompt
            ? [{ role: "system", content: input.systemPrompt }]
            : []),
          {
            role: "user",
            content: prompt,
            ...(useImage && input.screenshotBase64
              ? { images: [input.screenshotBase64] }
              : {}),
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Ollama error (${res.status}): ${await res.text()}`);
    }

    const data = (await res.json()) as { message?: { content?: string } };
    return {
      text: data.message?.content ?? "",
      done: true,
      providerUsed: "ollama",
      modelUsed: activeModel,
    };
  }
}

export class GeminiAdapter implements ProviderAdapter {
  readonly id = "gemini" as const;

  constructor(
    private readonly apiKey?: string,
    private readonly model = "gemini-2.5-flash"
  ) {}

  async isAvailable(): Promise<boolean> {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    if (!this.apiKey) throw new Error("Gemini API key not configured");
    const parts: Array<Record<string, unknown>> = [{ text: buildPrompt(input) }];
    if (input.screenshotBase64) {
      parts.push({
        inline_data: { mime_type: "image/jpeg", data: input.screenshotBase64 },
      });
    }

    const candidates = [this.model, "gemini-2.0-flash"].filter(
      (v, i, a) => a.indexOf(v) === i
    );
    let lastErr = "Gemini request failed";

    for (const modelName of candidates) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${this.apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            ...(input.systemPrompt
              ? { system_instruction: { parts: [{ text: input.systemPrompt }] } }
              : {}),
            contents: [{ parts }],
          }),
        }
      );

      if (!res.ok) {
        lastErr = `Gemini (${modelName}) error ${res.status}: ${await res.text()}`;
        continue;
      }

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

    throw new Error(lastErr);
  }
}

export class ClaudeAdapter implements ProviderAdapter {
  readonly id = "claude" as const;

  constructor(
    private readonly apiKey?: string,
    private readonly model = "claude-3-7-sonnet-latest"
  ) {}

  async isAvailable(): Promise<boolean> {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    if (!this.apiKey) throw new Error("Claude API key not configured");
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

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(25000),
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 1024,
        ...(input.systemPrompt ? { system: input.systemPrompt } : {}),
        messages: [{ role: "user", content }],
      }),
    });

    if (!res.ok) {
      throw new Error(`Claude error (${res.status}): ${await res.text()}`);
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = data.content?.find((c) => c.type === "text")?.text ?? "";
    return { text, done: true, providerUsed: "claude", modelUsed: this.model };
  }
}

export class OpenAIAdapter implements ProviderAdapter {
  readonly id = "openai" as const;

  constructor(
    private readonly apiKey?: string,
    private readonly model = "gpt-4o-mini",
    private readonly baseUrl = "https://api.openai.com/v1"
  ) {}

  async isAvailable(): Promise<boolean> {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    if (!this.apiKey) throw new Error("OpenAI API key not configured");
    const content: Array<Record<string, unknown>> = [
      { type: "text", text: buildPrompt(input) },
    ];
    if (input.screenshotBase64) {
      content.push({
        type: "image_url",
        image_url: { url: `data:image/jpeg;base64,${input.screenshotBase64}` },
      });
    }

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(25000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          ...(input.systemPrompt
            ? [{ role: "system", content: input.systemPrompt }]
            : []),
          { role: "user", content },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI error (${res.status}): ${await res.text()}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? "";
    return { text, done: true, providerUsed: "openai", modelUsed: this.model };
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

function buildPrompt(input: LiveContextInput): string {
  const sections: string[] = [];
  if (input.transcriptWindow?.trim()) {
    sections.push(`Recent Audio Context:\n${input.transcriptWindow.trim()}`);
  }
  sections.push(input.prompt);
  return sections.join("\n\n");
}
