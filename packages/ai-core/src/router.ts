import type { ProviderId } from "@3rdeye/shared";
import type { AIStreamChunk, LiveContextInput, ProviderAdapter } from "./types.js";

/**
 * Resilient Auto Mode router: tries the preferred provider first, then falls
 * back through healthy registered providers so the HUD never crashes mid-call.
 */
export class AutoModeRouter {
  private readonly adapters = new Map<Exclude<ProviderId, "auto">, ProviderAdapter>();

  register(adapter: ProviderAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  async resolveOrder(preferred: ProviderId): Promise<ProviderAdapter[]> {
    const order: Exclude<ProviderId, "auto">[] =
      preferred === "auto"
        ? ["gemini", "claude", "openai", "claude-cli", "codex-cli", "ollama"]
        : [
            preferred,
            ...(["ollama", "gemini", "claude", "openai"] as const).filter(
              (id) => id !== preferred
            ),
          ];

    const available: ProviderAdapter[] = [];
    for (const id of order) {
      const adapter = this.adapters.get(id);
      if (adapter && (await adapter.isAvailable().catch(() => false))) {
        available.push(adapter);
      }
    }
    return available;
  }

  async generateWithFallback(
    preferred: ProviderId,
    input: LiveContextInput
  ): Promise<AIStreamChunk> {
    const candidates = await this.resolveOrder(preferred);
    if (candidates.length === 0) {
      throw new Error(
        "No AI providers are available. Configure Ollama locally or add an API key in Settings."
      );
    }

    let lastError: unknown;
    for (const adapter of candidates) {
      try {
        return await adapter.generate(input);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error("All configured AI providers failed.");
  }

  async generateStreamWithFallback(
    preferred: ProviderId,
    input: LiveContextInput,
    onChunk: (chunk: AIStreamChunk) => void
  ): Promise<AIStreamChunk> {
    const candidates = await this.resolveOrder(preferred);
    if (candidates.length === 0) {
      throw new Error(
        "No AI providers are available. Configure Ollama locally or add an API key in Settings."
      );
    }

    let lastError: unknown;
    for (const adapter of candidates) {
      try {
        if (adapter.generateStream) {
          return await adapter.generateStream(input, onChunk);
        }
        const res = await adapter.generate(input);
        onChunk(res);
        return res;
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error("All configured AI providers failed.");
  }
}
