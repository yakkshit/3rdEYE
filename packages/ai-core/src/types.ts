import type { ProviderId } from "@3rdeye/shared";

export interface LiveContextInput {
  prompt: string;
  transcriptWindow?: string;
  screenshotBase64?: string;
  audioBase64?: string;
  systemPrompt?: string;
}

export interface AIStreamChunk {
  text: string;
  done: boolean;
  providerUsed: Exclude<ProviderId, "auto">;
  modelUsed: string;
}

export interface ProviderAdapter {
  readonly id: Exclude<ProviderId, "auto">;
  isAvailable(): Promise<boolean>;
  generate(input: LiveContextInput): Promise<AIStreamChunk>;
  generateStream?(
    input: LiveContextInput,
    onChunk: (chunk: AIStreamChunk) => void
  ): Promise<AIStreamChunk>;
}
