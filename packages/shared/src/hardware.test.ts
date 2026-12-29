import { describe, expect, it } from "bun:test";
import {
  getAvailableModelTargets,
  getRecommendedModelCatalog,
  normalizeModelPullTarget,
  recommendOllamaModels,
} from "./hardware.js";

describe("recommendOllamaModels", () => {
  it("selects light tier for 8GB RAM", () => {
    const rec = recommendOllamaModels({
      platform: "darwin",
      arch: "arm64",
      totalRamGb: 8,
      cpuModel: "Apple M1",
      cpuCores: 8,
      hasAppleSilicon: true,
    });
    expect(rec.tier).toBe("light");
    expect(rec.textModel).toBe("gemma3:4b");
  });

  it("selects performance tier for 32GB+ RAM", () => {
    const rec = recommendOllamaModels({
      platform: "win32",
      arch: "x64",
      totalRamGb: 32,
      cpuModel: "Ryzen 9",
      cpuCores: 16,
      hasAppleSilicon: false,
    });
    expect(rec.tier).toBe("performance");
    expect(rec.textModel).toBe("gemma3:27b");
  });

  it("normalizes Hugging Face URLs to hf.co format and filters PC catalog by RAM", () => {
    expect(
      normalizeModelPullTarget("https://huggingface.co/bartowski/Qwen2.5-Coder-7B-Instruct-GGUF")
    ).toBe("hf.co/bartowski/Qwen2.5-Coder-7B-Instruct-GGUF");
    expect(normalizeModelPullTarget("  gemma3:4b  ")).toBe("gemma3:4b");

    const catalog8 = getRecommendedModelCatalog({
      platform: "darwin",
      arch: "arm64",
      totalRamGb: 8,
      cpuModel: "Apple M1",
      cpuCores: 8,
      hasAppleSilicon: true,
    });
    const gemma4 = catalog8.find((m) => m.id === "gemma3:4b");
    const gemma12 = catalog8.find((m) => m.id === "gemma3:12b");
    expect(gemma4?.fitsPc).toBe(true);
    expect(gemma12?.fitsPc).toBe(false);
  });

  it("returns ONLY active/available models in getAvailableModelTargets", () => {
    const targets = getAvailableModelTargets({
      installedOllamaModels: ["gemma3:4b", "qwen2.5-coder:3b", "nomic-embed-text:latest"],
      apiKeys: { gemini: "AIza-test" },
      availableClis: { claude: true, codex: false, gemini: false },
    });
    expect(targets.some((t) => t.provider === "claude")).toBe(false);
    expect(targets.some((t) => t.provider === "openai")).toBe(false);
    expect(targets.some((t) => t.provider === "codex-cli")).toBe(false);
    expect(targets.some((t) => t.model.includes("embed"))).toBe(false);
    expect(targets.map((t) => t.label)).toEqual([
      "Auto (Best Available)",
      "Gemini 2.5 Pro",
      "Gemini 2.5 Flash",
      "gemma3:4b",
      "qwen2.5-coder:3b",
      "Claude CLI",
    ]);
  });
});
