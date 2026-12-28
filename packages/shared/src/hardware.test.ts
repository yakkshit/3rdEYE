import { describe, expect, it } from "bun:test";
import { recommendOllamaModels } from "./hardware.js";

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
    expect(rec.textModel).toBe("qwen2.5-coder:3b");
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
    expect(rec.textModel).toBe("qwen2.5-coder:14b");
  });
});
