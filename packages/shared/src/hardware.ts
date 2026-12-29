import type {
  CatalogModel,
  HardwareSpec,
  OllamaModelRecommendation,
} from "./types.js";

export function normalizeModelPullTarget(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const hfUrlMatch = trimmed.match(
    /^https?:\/\/huggingface\.co\/([^/\s]+\/[^/\s#?]+)(?:\/.*)?$/i
  );
  if (hfUrlMatch?.[1]) {
    return `hf.co/${hfUrlMatch[1]}`;
  }
  if (/^huggingface\.co\//i.test(trimmed)) {
    return trimmed.replace(/^huggingface\.co\//i, "hf.co/");
  }
  return trimmed;
}

export function getRecommendedModelCatalog(spec: HardwareSpec): CatalogModel[] {
  const ram = spec.totalRamGb;
  const models: Omit<CatalogModel, "fitsPc">[] = [
    {
      id: "gemma3:4b",
      label: "Gemma 3 4B",
      source: "ollama",
      sizeLabel: "3.4 GB",
      minRamGb: 8,
      capabilities: ["Vision", "Reasoning", "Code"],
      note: "Recommended default for 8 GB Macs — sees screen + solves code.",
    },
    {
      id: "qwen2.5-coder:3b",
      label: "Qwen 2.5 Coder 3B",
      source: "ollama",
      sizeLabel: "1.9 GB",
      minRamGb: 8,
      capabilities: ["Code", "Fast"],
      note: "Ultra-fast local coding model (uses macOS OCR for screen text).",
    },
    {
      id: "hf.co/bartowski/Qwen2.5-Coder-7B-Instruct-GGUF:Q4_K_M",
      label: "Qwen 2.5 Coder 7B (HF GGUF)",
      source: "huggingface",
      sizeLabel: "4.7 GB",
      minRamGb: 8,
      capabilities: ["Code", "Hugging Face"],
      note: "Direct Hugging Face GGUF pull for stronger coding answers.",
    },
    {
      id: "hf.co/lmstudio-community/DeepSeek-R1-Distill-Qwen-7B-GGUF:Q4_K_M",
      label: "DeepSeek-R1 7B (HF GGUF)",
      source: "huggingface",
      sizeLabel: "4.7 GB",
      minRamGb: 8,
      capabilities: ["Reasoning", "Hugging Face"],
      note: "Step-by-step reasoning model from Hugging Face.",
    },
    {
      id: "gemma3:12b",
      label: "Gemma 3 12B",
      source: "ollama",
      sizeLabel: "8.1 GB",
      minRamGb: 16,
      capabilities: ["Vision", "Reasoning", "Code"],
      note: "Balanced multimodal model for 16 GB+ RAM systems.",
    },
    {
      id: "hf.co/bartowski/Qwen2.5-Coder-14B-Instruct-GGUF:Q4_K_M",
      label: "Qwen 2.5 Coder 14B (HF GGUF)",
      source: "huggingface",
      sizeLabel: "9.0 GB",
      minRamGb: 16,
      capabilities: ["Code", "Hugging Face"],
      note: "High-accuracy 14B coding model for 16 GB+ RAM.",
    },
    {
      id: "gemma3:27b",
      label: "Gemma 3 27B",
      source: "ollama",
      sizeLabel: "17 GB",
      minRamGb: 32,
      capabilities: ["Vision", "Reasoning", "Code"],
      note: "Flagship local multimodal model for 32 GB+ RAM.",
    },
  ];

  return models
    .map((m) => ({ ...m, fitsPc: ram >= m.minRamGb }))
    .sort((a, b) => Number(b.fitsPc) - Number(a.fitsPc));
}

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
