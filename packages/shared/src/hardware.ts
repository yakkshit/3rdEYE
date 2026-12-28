import type { HardwareSpec, OllamaModelRecommendation } from "./types.js";

export function recommendOllamaModels(spec: HardwareSpec): OllamaModelRecommendation {
  if (spec.totalRamGb >= 32) {
    return {
      tier: "performance",
      textModel: "gemma3:27b",
      visionModel: "gemma3:27b",
      whisperModel: "small",
      reason: `${spec.totalRamGb} GB RAM detected — Gemma 3 27B multimodal + reasoning model.`,
    };
  }

  if (spec.totalRamGb >= 16) {
    return {
      tier: "balanced",
      textModel: "gemma3:12b",
      visionModel: "gemma3:12b",
      whisperModel: "base",
      reason: `${spec.totalRamGb} GB RAM detected — Gemma 3 12B multimodal + coding setup for smooth live responses.`,
    };
  }

  return {
    tier: "light",
    textModel: "gemma3:4b",
    visionModel: "gemma3:4b",
    whisperModel: "tiny",
    reason: `${spec.totalRamGb} GB RAM detected — Gemma 3 4B (3.3 GB) native vision, reasoning & coding model selected for M1/8GB.`,
  };
}
