import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";
import os from "node:os";

export interface FriendShareState {
  active: boolean;
  lanUrl?: string;
  publicUrl?: string;
  token?: string;
  error?: string;
}

export interface FriendMessage {
  sender: "friend";
  note: string;
  timestamp: number;
}

export class FriendShareServer {
  private server: http.Server | null = null;
  private tunnelProc: ChildProcess | null = null;
  private state: FriendShareState = { active: false };
  private token = "";
  private port = 0;
  private audioClients = new Set<http.ServerResponse>();

  constructor(
    private readonly getLatestFrame: () => Promise<string | null>,
    private readonly onFriendNote: (msg: FriendMessage) => void,
    private readonly onFriendFrame: (base64Jpeg: string) => void,
    private readonly onStateChange: (state: FriendShareState) => void
  ) {}

  getState(): FriendShareState {
    return this.state;
  }

  async start(tunnelProvider: "cloudflared" | "ngrok" | "lan-only"): Promise<FriendShareState> {
    if (this.server) return this.state;

    this.token = crypto.randomBytes(8).toString("hex");
    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });

    await new Promise<void>((resolve) => {
      this.server!.listen(0, "0.0.0.0", () => resolve());
    });

    const addr = this.server.address();
    this.port = typeof addr === "object" && addr ? addr.port : 43123;
    const lanIp = getLocalLanIp();
    const lanUrl = `http://${lanIp}:${this.port}/?token=${this.token}`;

    this.state = { active: true, lanUrl, token: this.token };
    this.onStateChange(this.state);

    if (tunnelProvider === "cloudflared") {
      this.startCloudflared();
    } else if (tunnelProvider === "ngrok") {
      this.startNgrok();
    }

    return this.state;
  }

  stop(silent = false): FriendShareState {
    for (const client of this.audioClients) {
      client.end();
    }
    this.audioClients.clear();
    this.tunnelProc?.kill();
    this.tunnelProc = null;
    this.server?.close();
    this.server = null;
    this.state = { active: false };
    if (!silent) {
      this.onStateChange(this.state);
    }
    return this.state;
  }

  pushAudioChunk(base64Chunk: string): void {
    const payload = `data: ${base64Chunk}\n\n`;
    for (const client of this.audioClients) {
      client.write(payload);
    }
  }

  private startCloudflared(): void {
    try {
      const proc = spawn("cloudflared", [
        "tunnel",
        "--url",
        `http://127.0.0.1:${this.port}`,
      ]);
      this.tunnelProc = proc;

      const onData = (chunk: Buffer) => {
        const text = chunk.toString();
        const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
        if (match) {
          this.state = {
            ...this.state,
            publicUrl: `${match[0]}/?token=${this.token}`,
          };
          this.onStateChange(this.state);
        }
      };

      proc.stdout.on("data", onData);
      proc.stderr.on("data", onData);
      proc.on("error", () => {
        this.startLocalhostRun();
      });
    } catch {
      this.startLocalhostRun();
    }
  }

  private startLocalhostRun(): void {
    try {
      const proc = spawn("ssh", [
        "-o",
        "StrictHostKeyChecking=no",
        "-o",
        "ServerAliveInterval=30",
        "-R",
        `80:127.0.0.1:${this.port}`,
        "nokey@localhost.run",
      ]);
      this.tunnelProc = proc;

      const onData = (chunk: Buffer) => {
        const text = chunk.toString();
        const match = text.match(/https:\/\/[a-z0-9.-]+\.(?:lhr\.life|localhost\.run)/i);
        if (match) {
          this.state = {
            ...this.state,
            publicUrl: `${match[0]}/?token=${this.token}`,
            error: undefined,
          };
          this.onStateChange(this.state);
        }
      };

      proc.stdout.on("data", onData);
      proc.stderr.on("data", onData);
      proc.on("error", () => {
        this.state = {
          ...this.state,
          error: "Tunnel unavailable — LAN URL is still active on same Wi-Fi.",
        };
        this.onStateChange(this.state);
      });
    } catch {
      // LAN URL remains active
    }
  }

  private startNgrok(): void {
    try {
      const proc = spawn("ngrok", [
        "http",
        String(this.port),
        "--log",
        "stdout",
      ]);
      this.tunnelProc = proc;

      const onData = (chunk: Buffer) => {
        const text = chunk.toString();
        const match = text.match(/url=(https:\/\/[^\s]+)/i);
        if (match?.[1]) {
          this.state = {
            ...this.state,
            publicUrl: `${match[1]}/?token=${this.token}`,
          };
          this.onStateChange(this.state);
        }
      };

      proc.stdout.on("data", onData);
      proc.stderr.on("data", onData);
      proc.on("error", () => {
        this.state = {
          ...this.state,
          error: "ngrok CLI not found — LAN URL is still active on same Wi-Fi.",
        };
        this.onStateChange(this.state);
      });
    } catch {
      // LAN URL remains active
    }
  }

  private async handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${this.port}`);
    if (url.searchParams.get("token") !== this.token) {
      res.writeHead(401, { "Content-Type": "text/plain" });
      res.end("Invalid or missing room token");
      return;
    }

    if (url.pathname === "/frame.jpg") {
      const base64 = await this.getLatestFrame();
      if (!base64) {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
      res.end(Buffer.from(base64, "base64"));
      return;
    }

    if (url.pathname === "/audio-stream") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      this.audioClients.add(res);
      req.on("close", () => this.audioClients.delete(res));
      return;
    }

    if (url.pathname === "/friend-frame" && req.method === "POST") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf-8")) as {
        image?: string;
      };
      if (body.image) {
        this.onFriendFrame(body.image);
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (url.pathname === "/note" && req.method === "POST") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf-8")) as {
        note?: string;
      };
      if (body.note?.trim()) {
        this.onFriendNote({
          sender: "friend",
          note: body.note.trim(),
          timestamp: Date.now(),
        });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(renderViewerHtml(this.token));
  }
}

function getLocalLanIp(): string {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "127.0.0.1";
}

function renderViewerHtml(token: string): string {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>3rdeye Friend Mode</title>
  <style>
    body { margin:0; background:#09090b; color:#f4f4f5; font-family:system-ui,sans-serif; display:grid; grid-template-columns:1fr 320px; height:100vh; }
    @media (max-width:860px){ body { grid-template-columns:1fr; grid-template-rows:1fr auto; } }
    .screen { display:flex; align-items:center; justify-content:center; padding:16px; background:#000; }
    .screen img { max-width:100%; max-height:100%; border-radius:8px; border:1px solid #27272a; }
    .side { border-left:1px solid #27272a; padding:16px; display:flex; flex-direction:column; gap:12px; }
    textarea { width:100%; height:140px; background:#18181b; color:#f4f4f5; border:1px solid #27272a; border-radius:8px; padding:10px; font-size:13px; }
    button { background:#10b981; color:#09090b; border:none; border-radius:8px; padding:10px; font-weight:600; cursor:pointer; }
  </style>
</head>
<body>
  <div class="screen">
    <div style="text-align:center;width:100%;">
      <img id="feed" alt="Host Screen" style="display:none;margin:0 auto;" />
      <div id="feedStatus" style="color:#a1a1aa;font-size:13px;">Connecting to host screen...</div>
    </div>
  </div>
  <div class="side">
    <strong>3rdeye • Friend Mode</strong>
    <button id="shareBtn" style="background:#38bdf8" onclick="toggleFriendScreen()">Share My Screen to Duo HUD</button>
    <span style="font-size:12px;color:#a1a1aa">Chat / hints (appears with your screen in the Duo HUD):</span>
    <div id="chatLog" style="flex:1;overflow-y:auto;font-size:12px;color:#d4d4d8;display:flex;flex-direction:column;gap:6px;"></div>
    <textarea id="note" placeholder="Type a hint or solution snippet..."></textarea>
    <button onclick="sendNote()">Send to Duo HUD</button>
    <span id="status" style="font-size:12px;color:#34d399"></span>
  </div>
  <script>
    const token = ${JSON.stringify(token)};
    const img = document.getElementById('feed');
    const feedStatus = document.getElementById('feedStatus');
    function loadNextFrame() {
      const next = new Image();
      next.onload = () => {
        if (next.naturalWidth > 0) {
          img.src = next.src;
          img.style.display = 'block';
          feedStatus.style.display = 'none';
        }
        setTimeout(loadNextFrame, 500);
      };
      next.onerror = () => {
        feedStatus.textContent = 'Waiting for host screen (check Screen Recording permission on host)...';
        feedStatus.style.display = 'block';
        setTimeout(loadNextFrame, 1000);
      };
      next.src = '/frame.jpg?token=' + token + '&t=' + Date.now();
    }
    loadNextFrame();
    let shareTimer = null;
    let shareStream = null;
    async function toggleFriendScreen() {
      const btn = document.getElementById('shareBtn');
      if (shareTimer) {
        clearInterval(shareTimer);
        shareTimer = null;
        shareStream?.getTracks().forEach(t => t.stop());
        shareStream = null;
        btn.textContent = 'Share My Screen to Duo HUD';
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        document.getElementById('status').textContent =
          'Screen sharing from browser requires the HTTPS Public URL (not http:// LAN IP).';
        return;
      }
      try {
        shareStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      } catch (err) {
        document.getElementById('status').textContent = 'Screen share cancelled or blocked: ' + err.message;
        return;
      }
      const video = document.createElement('video');
      video.srcObject = shareStream;
      await video.play();
      const canvas = document.createElement('canvas');
      btn.textContent = 'Stop Sharing My Screen';
      document.getElementById('status').textContent = 'Sharing your screen to Host Duo HUD!';
      shareTimer = setInterval(async () => {
        if (!video.videoWidth) return;
        canvas.width = Math.min(960, video.videoWidth);
        canvas.height = Math.round((video.videoHeight / video.videoWidth) * canvas.width);
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        const base64 = dataUrl.split(',')[1];
        await fetch('/friend-frame?token=' + token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: base64 })
        });
      }, 900);
    }
    async function sendNote() {
      const el = document.getElementById('note');
      const text = el.value.trim();
      if (!text) return;
      await fetch('/note?token=' + token, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ note: text }) });
      const log = document.getElementById('chatLog');
      const item = document.createElement('div');
      item.textContent = 'You: ' + text;
      log.appendChild(item);
      document.getElementById('status').textContent = 'Sent to HUD!';
      el.value = '';
    }
  </script>
</body>
</html>`;
}
