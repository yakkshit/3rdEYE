import type { HardwareSpec, OllamaModelRecommendation } from "./types.js";

export function recommendOllamaModels(spec: HardwareSpec): OllamaModelRecommendation {
  if (spec.totalRamGb >= 32) {
    return {
      tier: "performance",
      textModel: "qwen2.5-coder:14b",
      visionModel: "llama3.2-vision:11b",
      whisperModel: "small",
      reason: `${spec.totalRamGb} GB RAM detected — optimal for high-accuracy 14B coding + 11B vision models.`,
    };
  }

  if (spec.totalRamGb >= 16) {
    return {
      tier: "balanced",
      textModel: "qwen2.5-coder:7b",
      visionModel: "llama3.2-vision:11b",
      whisperModel: "base",
      reason: `${spec.totalRamGb} GB RAM detected — balanced 7B coder + vision setup for smooth live responses.`,
    };
  }

  return {
    tier: "light",
    textModel: "qwen2.5-coder:3b",
    visionModel: "moondream:latest",
    whisperModel: "tiny",
    reason: `${spec.totalRamGb} GB RAM detected — lightweight models selected to keep CPU/RAM responsive during calls.`,
  };
}
