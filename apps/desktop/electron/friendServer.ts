import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import dns from "node:dns/promises";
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
  private activeViewerId = "";
  private activeSharerId = "";
  private lastShareAt = 0;
  private cachedHostFrame: string | null = null;
  private cachedHostFrameAt = 0;

  constructor(
    private readonly getLatestFrame: () => Promise<string | null>,
    private readonly onFriendNote: (msg: FriendMessage) => void,
    private readonly onFriendFrame: (base64Jpeg: string) => void,
    private readonly onStateChange: (state: FriendShareState) => void
  ) {}

  getState(): FriendShareState {
    return this.state;
  }

  async start(tunnelProvider: "cloudflared" | "localhost.run" | "ngrok" | "lan-only"): Promise<FriendShareState> {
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

    if (tunnelProvider === "localhost.run") {
      this.startLocalhostRun();
    } else if (tunnelProvider === "cloudflared") {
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
    this.activeViewerId = "";
    this.activeSharerId = "";
    this.lastShareAt = 0;
    this.cachedHostFrame = null;
    this.cachedHostFrameAt = 0;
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
      const extraPath = `${process.env.PATH ?? ""}:/opt/homebrew/bin:/usr/local/bin`;
      const proc = spawn(
        "cloudflared",
        ["tunnel", "--url", `http://127.0.0.1:${this.port}`],
        {
          env: { ...process.env, PATH: extraPath },
          stdio: ["ignore", "pipe", "pipe"],
        }
      );
      this.tunnelProc = proc;
      let resolvedOrFallenBack = false;

      const fallback = () => {
        if (resolvedOrFallenBack || this.tunnelProc !== proc || !this.server) return;
        resolvedOrFallenBack = true;
        proc.kill();
        this.startLocalhostRun();
      };

      const verifyAndPublish = async (baseUrl: string) => {
        const hostname = new URL(baseUrl).hostname;
        for (let i = 0; i < 5; i++) {
          if (resolvedOrFallenBack || this.tunnelProc !== proc || !this.server) return;
          try {
            await dns.lookup(hostname);
            if (resolvedOrFallenBack || this.tunnelProc !== proc || !this.server) return;
            resolvedOrFallenBack = true;
            this.state = {
              ...this.state,
              publicUrl: `${baseUrl}/?token=${this.token}`,
              error: undefined,
            };
            this.onStateChange(this.state);
            return;
          } catch {
            await new Promise((r) => setTimeout(r, 1000));
          }
        }
        // trycloudflare.com failed DNS propagation — fall back to localhost.run
        fallback();
      };

      let candidateFound = false;
      const onData = (chunk: Buffer) => {
        if (candidateFound || resolvedOrFallenBack) return;
        const text = chunk.toString();
        const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
        if (match) {
          candidateFound = true;
          void verifyAndPublish(match[0]);
        }
      };

      proc.stdout.on("data", onData);
      proc.stderr.on("data", onData);
      proc.on("error", fallback);
      proc.on("exit", fallback);
    } catch {
      this.startLocalhostRun();
    }
  }

  private startLocalhostRun(): void {
    if (!this.server) return;
    try {
      const proc = spawn(
        "ssh",
        [
          "-o",
          "StrictHostKeyChecking=no",
          "-o",
          "BatchMode=yes",
          "-o",
          "ServerAliveInterval=30",
          "-T",
          "-R",
          `80:127.0.0.1:${this.port}`,
          "nokey@localhost.run",
        ],
        { stdio: ["ignore", "pipe", "pipe"] }
      );
      this.tunnelProc = proc;
      let published = false;

      const onData = (chunk: Buffer) => {
        if (this.tunnelProc !== proc || !this.server) return;
        const text = chunk.toString();
        const match = text.match(/https:\/\/[a-z0-9.-]+\.lhr\.life/i);
        if (match) {
          published = true;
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
      const onFail = () => {
        if (published || this.tunnelProc !== proc || !this.server) return;
        this.state = {
          ...this.state,
          error: "Tunnel unavailable — LAN URL is still active on same Wi-Fi.",
        };
        this.onStateChange(this.state);
      };
      proc.on("error", onFail);
      proc.on("exit", onFail);
    } catch {
      // LAN URL remains active
    }
  }

  private startNgrok(): void {
    try {
      const extraPath = `${process.env.PATH ?? ""}:/opt/homebrew/bin:/usr/local/bin`;
      const proc = spawn(
        "ngrok",
        ["http", String(this.port), "--log", "stdout"],
        {
          env: { ...process.env, PATH: extraPath },
          stdio: ["ignore", "pipe", "pipe"],
        }
      );
      this.tunnelProc = proc;
      let published = false;

      const onData = (chunk: Buffer) => {
        if (this.tunnelProc !== proc || !this.server) return;
        const text = chunk.toString();
        const match = text.match(/url=(https:\/\/[^\s]+)/i);
        if (match?.[1]) {
          published = true;
          this.state = {
            ...this.state,
            publicUrl: `${match[1]}/?token=${this.token}`,
            error: undefined,
          };
          this.onStateChange(this.state);
        }
      };

      const onFail = () => {
        if (published || this.tunnelProc !== proc || !this.server) return;
        this.state = {
          ...this.state,
          error:
            "ngrok failed (check ngrok CLI/authtoken or switch to localhost.run) — LAN URL is still active.",
        };
        this.onStateChange(this.state);
      };

      proc.stdout.on("data", onData);
      proc.stderr.on("data", onData);
      proc.on("error", onFail);
      proc.on("exit", onFail);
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

    if (url.pathname === "/claim-viewer" && req.method === "POST") {
      const body = await readJsonBody<{ clientId?: string }>(req);
      if (body.clientId) {
        this.activeViewerId = body.clientId;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, activeViewerId: this.activeViewerId }));
      return;
    }

    if (url.pathname === "/release-share" && req.method === "POST") {
      const body = await readJsonBody<{ clientId?: string }>(req);
      if (!body.clientId || body.clientId === this.activeSharerId) {
        this.activeSharerId = "";
        this.lastShareAt = 0;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (url.pathname === "/frame.jpg") {
      const clientId = url.searchParams.get("clientId");
      if (clientId && this.activeViewerId && clientId !== this.activeViewerId) {
        res.writeHead(409, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, reason: "Replaced by newer tab" }));
        return;
      }
      const now = Date.now();
      let base64 = this.cachedHostFrame;
      if (!base64 || now - this.cachedHostFrameAt >= 500) {
        base64 = await this.getLatestFrame();
        this.cachedHostFrame = base64;
        this.cachedHostFrameAt = now;
      }
      if (!base64) {
        res.writeHead(204, { "Cache-Control": "no-store" });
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
      const body = await readJsonBody<{ image?: string; clientId?: string }>(req);
      const clientId = body.clientId ?? "default";
      const now = Date.now();
      if (
        this.activeSharerId &&
        this.activeSharerId !== clientId &&
        now - this.lastShareAt < 5000
      ) {
        res.writeHead(409, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            ok: false,
            reason: "Another viewer is already sharing their screen.",
          })
        );
        return;
      }
      this.activeSharerId = clientId;
      this.lastShareAt = now;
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

async function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  if (chunks.length === 0) return {} as T;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf-8")) as T;
  } catch {
    return {} as T;
  }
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
  <div class="screen" style="position:relative;">
    <div style="text-align:center;width:100%;">
      <img id="feed" alt="Host Screen" style="display:none;margin:0 auto;" />
      <div id="feedStatus" style="color:#a1a1aa;font-size:13px;">Connecting to host screen...</div>
    </div>
    <div id="takeoverBanner" style="display:none;position:absolute;inset:0;background:rgba(9,9,11,0.9);align-items:center;justify-content:center;flex-direction:column;gap:12px;padding:20px;text-align:center;">
      <div style="font-size:15px;font-weight:600;">Opened in another tab or window</div>
      <div style="font-size:12px;color:#a1a1aa;max-width:320px;">Only one active screen stream runs at a time to keep performance fast and prevent duplicate screens.</div>
      <button onclick="claimViewer(true)">Resume Here</button>
    </div>
  </div>
  <div class="side">
    <strong>3rdeye • Friend Mode</strong>
    <button id="shareBtn" style="background:#38bdf8" onclick="toggleFriendScreen()">Share My Screen to Duo HUD</button>
    <button id="audioBtn" style="background:#27272a;color:#f4f4f5;border:1px solid #3f3f46" onclick="toggleHostAudio()">Listen to Host Audio: OFF</button>
    <span style="font-size:12px;color:#a1a1aa">Chat / hints (appears with your screen in the Duo HUD):</span>
    <div id="chatLog" style="flex:1;overflow-y:auto;font-size:12px;color:#d4d4d8;display:flex;flex-direction:column;gap:6px;"></div>
    <textarea id="note" placeholder="Type a hint or solution snippet..."></textarea>
    <button onclick="sendNote()">Send to Duo HUD</button>
    <span id="status" style="font-size:12px;color:#34d399"></span>
  </div>
  <script>
    const token = ${JSON.stringify(token)};
    const clientId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
    const img = document.getElementById('feed');
    const feedStatus = document.getElementById('feedStatus');
    const takeoverBanner = document.getElementById('takeoverBanner');
    let viewerActive = true;
    let pollTimer = null;

    async function claimViewer(resume) {
      try {
        await fetch('/claim-viewer?token=' + token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clientId })
        });
      } catch {
        // Tunnel may still be warming up; keep polling
      }
      viewerActive = true;
      takeoverBanner.style.display = 'none';
      if (resume) loadNextFrame();
    }

    async function loadNextFrame() {
      if (!viewerActive) return;
      try {
        const res = await fetch('/frame.jpg?token=' + token + '&clientId=' + clientId + '&t=' + Date.now());
        if (res.status === 409) {
          viewerActive = false;
          stopFriendScreen(true);
          takeoverBanner.style.display = 'flex';
          return;
        }
        if (res.status === 204) {
          feedStatus.textContent = 'Waiting for host screen (grant Screen Recording on host)...';
          feedStatus.style.display = 'block';
        } else if (res.status === 200) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const prevUrl = img.dataset.objUrl;
          img.src = url;
          img.dataset.objUrl = url;
          if (prevUrl) URL.revokeObjectURL(prevUrl);
          img.style.display = 'block';
          feedStatus.style.display = 'none';
        }
      } catch {
        feedStatus.textContent = 'Connecting to host screen...';
        feedStatus.style.display = 'block';
      }
      if (viewerActive) {
        pollTimer = setTimeout(loadNextFrame, 500);
      }
    }
    claimViewer(true);

    let audioSource = null;
    let playbackCtx = null;
    function toggleHostAudio() {
      const btn = document.getElementById('audioBtn');
      if (audioSource) {
        audioSource.close();
        audioSource = null;
        btn.textContent = 'Listen to Host Audio: OFF';
        btn.style.background = '#27272a';
        return;
      }
      playbackCtx = playbackCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (playbackCtx.state === 'suspended') playbackCtx.resume();
      audioSource = new EventSource('/audio-stream?token=' + token);
      btn.textContent = 'Listen to Host Audio: ON';
      btn.style.background = '#065f46';
      audioSource.onmessage = async (ev) => {
        try {
          const bin = atob(ev.data);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const decoded = await playbackCtx.decodeAudioData(bytes.buffer);
          const src = playbackCtx.createBufferSource();
          src.buffer = decoded;
          src.connect(playbackCtx.destination);
          src.start();
        } catch {}
      };
    }

    let shareTimer = null;
    let shareStream = null;
    function stopFriendScreen(silent) {
      if (shareTimer) {
        clearInterval(shareTimer);
        shareTimer = null;
      }
      shareStream?.getTracks().forEach(t => t.stop());
      shareStream = null;
      document.getElementById('shareBtn').textContent = 'Share My Screen to Duo HUD';
      if (!silent) {
        navigator.sendBeacon?.('/release-share?token=' + token, JSON.stringify({ clientId }));
      }
    }
    window.addEventListener('beforeunload', () => stopFriendScreen(false));

    async function toggleFriendScreen() {
      const btn = document.getElementById('shareBtn');
      if (shareTimer) {
        stopFriendScreen(false);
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
        const r = await fetch('/friend-frame?token=' + token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: base64, clientId })
        });
        if (r.status === 409) {
          stopFriendScreen(true);
          document.getElementById('status').textContent = 'Another tab/viewer is already sharing their screen.';
        }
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
