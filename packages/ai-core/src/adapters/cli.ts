import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AIStreamChunk, LiveContextInput, ProviderAdapter } from "../types.js";

const execFileAsync = promisify(execFile);

/**
 * Wraps local developer CLIs (`claude`, `codex`, or `gemini`) so users or Auto Mode
 * can leverage existing local CLI subscriptions without extra API key setup.
 */
export class CliAdapter implements ProviderAdapter {
  constructor(
    readonly id: "claude-cli" | "codex-cli" | "gemini-cli",
    private readonly binary = id === "claude-cli"
      ? "claude"
      : id === "codex-cli"
        ? "codex"
        : "gemini"
  ) {}

  async isAvailable(): Promise<boolean> {
    try {
      const cmd = process.platform === "win32" ? "where" : "which";
      await execFileAsync(cmd, [this.binary], { timeout: 1500 });
      return true;
    } catch {
      return false;
    }
  }

  async generate(input: LiveContextInput): Promise<AIStreamChunk> {
    const prompt = [
      input.systemPrompt ? `System: ${input.systemPrompt}` : "",
      input.transcriptWindow ? `Audio Context: ${input.transcriptWindow}` : "",
      input.prompt,
    ]
      .filter(Boolean)
      .join("\n\n");

    const args =
      this.id === "codex-cli" ? ["exec", prompt] : ["-p", prompt];

    const { stdout } = await execFileAsync(this.binary, args, {
      timeout: 30000,
      maxBuffer: 1024 * 1024,
    });

    return {
      text: stdout.trim(),
      done: true,
      providerUsed: this.id,
      modelUsed: this.binary,
    };
  }
}
