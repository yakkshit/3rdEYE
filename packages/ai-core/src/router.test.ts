import { describe, expect, it } from "bun:test";
import { AutoModeRouter } from "./router.js";
import type { ProviderAdapter } from "./types.js";

function mockAdapter(
  id: ProviderAdapter["id"],
  opts: { available: boolean; fail?: boolean; reply?: string }
): ProviderAdapter {
  return {
    id,
    async isAvailable() {
      return opts.available;
    },
    async generate() {
      if (opts.fail) throw new Error(`${id} failed`);
      return {
        text: opts.reply ?? `ok:${id}`,
        done: true,
        providerUsed: id,
        modelUsed: "test-model",
      };
    },
  };
}

describe("AutoModeRouter", () => {
  it("falls back to local ollama when primary cloud provider fails", async () => {
    const router = new AutoModeRouter();
    router.register(mockAdapter("gemini", { available: true, fail: true }));
    router.register(mockAdapter("ollama", { available: true, reply: "local-ok" }));

    const result = await router.generateWithFallback("auto", { prompt: "hello" });
    expect(result.providerUsed).toBe("ollama");
    expect(result.text).toBe("local-ok");
  });

  it("prefers local ollama over slow claude-cli in auto mode when cloud keys are absent", async () => {
    const router = new AutoModeRouter();
    router.register(mockAdapter("claude-cli", { available: true, reply: "cli-slow" }));
    router.register(mockAdapter("ollama", { available: true, reply: "local-fast" }));

    const result = await router.generateWithFallback("auto", { prompt: "hello" });
    expect(result.providerUsed).toBe("ollama");
    expect(result.text).toBe("local-fast");
  });

  it("uses ONLY the selected provider when not in auto mode", async () => {
    const router = new AutoModeRouter();
    router.register(mockAdapter("claude-cli", { available: true, fail: true }));
    router.register(mockAdapter("ollama", { available: true, reply: "local-ok" }));

    await expect(
      router.generateWithFallback("claude-cli", { prompt: "hello" })
    ).rejects.toThrow("claude-cli failed");
  });

  it("throws a clear error when no providers are available", async () => {
    const router = new AutoModeRouter();
    router.register(mockAdapter("ollama", { available: false }));

    await expect(
      router.generateWithFallback("auto", { prompt: "hello" })
    ).rejects.toThrow("No AI providers are available");
  });
});
