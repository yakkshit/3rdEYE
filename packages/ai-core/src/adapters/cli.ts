import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { AIStreamChunk, LiveContextInput, ProviderAdapter } from "../types.js";

const execFileAsync = promisify(execFile);

const CLI_ENV = {
  ...process.env,
  PATH: [
    process.env.PATH ?? "",
    "/opt/homebrew/bin",
    "/usr/local/bin",
    path.join(os.homedir(), ".local", "bin"),
    path.join(os.homedir(), ".npm-global", "bin"),
    path.join(os.homedir(), ".bun", "bin"),
    path.join(os.homedir(), "Library", "pnpm"),
  ]
    .filter(Boolean)
    .join(process.platform === "win32" ? ";" : ":"),
};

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
      await execFileAsync(cmd, [this.binary], { timeout: 1500, env: CLI_ENV });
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
      this.id === "codex-cli"
        ? ["exec", prompt]
        : this.id === "gemini-cli"
          ? ["-m", "gemini-2.5-pro", "-p", prompt]
          : ["-p", prompt];

    try {
      const { stdout } = await execFileAsync(this.binary, args, {
        timeout: 45000,
        maxBuffer: 2 * 1024 * 1024,
        env: CLI_ENV,
      });

      return {
        text: stdout.trim(),
        done: true,
        providerUsed: this.id,
        modelUsed: this.id === "gemini-cli" ? "gemini-2.5-pro" : this.binary,
      };
    } catch (err) {
      if (this.id === "gemini-cli") {
        // Fallback to default model if CLI version doesn't accept -m gemini-2.5-pro
        const { stdout } = await execFileAsync(this.binary, ["-p", prompt], {
          timeout: 45000,
          maxBuffer: 2 * 1024 * 1024,
          env: CLI_ENV,
        });
        return {
          text: stdout.trim(),
          done: true,
          providerUsed: this.id,
          modelUsed: this.binary,
        };
      }
      throw err;
    }
  }
}
