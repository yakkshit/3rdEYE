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

  it("throws a clear error when no providers are available", async () => {
    const router = new AutoModeRouter();
    router.register(mockAdapter("ollama", { available: false }));

    await expect(
      router.generateWithFallback("auto", { prompt: "hello" })
    ).rejects.toThrow("No AI providers are available");
  });
});
