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

  private getOrderedIds(preferred: ProviderId): Exclude<ProviderId, "auto">[] {
    return preferred === "auto"
      ? ["gemini", "claude", "openai", "ollama", "claude-cli", "codex-cli", "gemini-cli"]
      : [preferred];
  }

  async resolveOrder(preferred: ProviderId): Promise<ProviderAdapter[]> {
    const order = this.getOrderedIds(preferred);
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
    const order = this.getOrderedIds(preferred);
    let lastError: unknown;
    let anyAvailable = false;

    for (const id of order) {
      const adapter = this.adapters.get(id);
      if (!adapter || !(await adapter.isAvailable().catch(() => false))) {
        continue;
      }
      anyAvailable = true;
      try {
        return await adapter.generate(input);
      } catch (error) {
        lastError = error;
      }
    }

    if (!anyAvailable) {
      throw new Error(
        preferred === "auto"
          ? "No AI providers are available. Configure Ollama locally or add an API key in Settings."
          : `Selected provider '${preferred}' is not available or configured. Check Settings.`
      );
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
    const order = this.getOrderedIds(preferred);
    let lastError: unknown;
    let anyAvailable = false;

    for (const id of order) {
      const adapter = this.adapters.get(id);
      if (!adapter || !(await adapter.isAvailable().catch(() => false))) {
        continue;
      }
      anyAvailable = true;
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

    if (!anyAvailable) {
      throw new Error(
        preferred === "auto"
          ? "No AI providers are available. Configure Ollama locally or add an API key in Settings."
          : `Selected provider '${preferred}' is not available or configured. Check Settings.`
      );
    }

    throw lastError instanceof Error
      ? lastError
      : new Error("All configured AI providers failed.");
  }
}
