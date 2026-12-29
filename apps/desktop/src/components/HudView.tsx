import { useEffect, useRef, useState } from "react";
import {
  HUD_SHORTCUT_LEGEND,
  type AppSettings,
  type HudMode,
} from "@3rdeye/shared";
import { Eye, PauseCircle, Radio, Sparkles, Users, ShieldCheck } from "lucide-react";
import { useVoiceContext } from "../hooks/useVoiceContext";
import { MarkdownView } from "./MarkdownView";

const MODE_META: Record<HudMode, { label: string; badge: string }> = {
  interview: { label: "Interview Mode", badge: "Live Context" },
  duo: { label: "Duo Mode", badge: "Friend + AI Split" },
  friend: { label: "Friend Mode", badge: "Friend PC + Chat" },
  general: { label: "General Mode", badge: "Coming Soon" },
};

export function HudView({ settings }: { settings: AppSettings }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { listening, lastPhrase, micError } = useVoiceContext(
    settings.liveModeEnabled
  );
  const [activityPhase, setActivityPhase] = useState<
    "idle" | "transcribing" | "processing" | "responding"
  >("idle");
  const [statusNote, setStatusNote] = useState(
    "Listening to live screen & audio context. Press Ctrl+Alt+Enter to force solve."
  );
  const [turns, setTurns] = useState<
    Array<{
      id: string;
      text: string;
      providerUsed: string;
      modelUsed: string;
      trigger: string;
      timestamp: number;
    }>
  >([]);
  const [activeModelLabel, setActiveModelLabel] = useState<string>(settings.model);
  const [friendNotes, setFriendNotes] = useState<string[]>([]);
  const [friendFrame, setFriendFrame] = useState<string>("");
  const [autoShowDuo, setAutoShowDuo] = useState<boolean>(false);
  const [transcriptHistory, setTranscriptHistory] = useState<string[]>([]);
  const [mouseInteractive, setMouseInteractive] = useState<boolean>(false);

  useEffect(() => {
    if (!lastPhrase) return;
    setTranscriptHistory((prev) => {
      if (prev[prev.length - 1] === lastPhrase) return prev;
      return [...prev.slice(-4), lastPhrase];
    });
  }, [lastPhrase]);

  useEffect(() => {
    setAutoShowDuo(false);
  }, [settings.mode]);

  useEffect(() => {
    if (!window.thirdEye) return;
    const unsubScroll = window.thirdEye.onHudScroll((deltaY) => {
      scrollRef.current?.scrollBy({ top: deltaY, behavior: "smooth" });
    });
    const unsubScrollX = window.thirdEye.onHudScrollX((deltaX) => {
      const container = scrollRef.current;
      if (!container) return;
      container.scrollBy({ left: deltaX, behavior: "smooth" });
      container.querySelectorAll("pre, .hud-scroll-x").forEach((el) => {
        el.scrollBy({ left: deltaX, behavior: "smooth" });
      });
    });
    const unsubMouse = window.thirdEye.onHudMouseMode(setMouseInteractive);
    const unsubSolve = window.thirdEye.onSolveNow(() => {
      setActivityPhase("processing");
      setStatusNote("Processing screen & audio...");
    });
    const unsubAskAudio = window.thirdEye.onAskAudio(() => {
      setActivityPhase("processing");
      setStatusNote("Processing audio prompt...");
    });
    const unsubResult = window.thirdEye.onLiveResult((ev) => {
      setActivityPhase(ev.done ? "idle" : "responding");
      const turnId = ev.id ?? String(ev.timestamp);
      const el = scrollRef.current;
      const wasNearBottom =
        !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      let isNewTurn = false;

      setTurns((prev) => {
        const idx = prev.findIndex((t) => t.id === turnId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx]!,
            text: ev.text,
            providerUsed: ev.providerUsed,
            modelUsed: ev.modelUsed,
          };
          return next;
        }
        const last = prev[prev.length - 1];
        if (
          ev.done &&
          last &&
          last.text.trim().replace(/\s+/g, " ") ===
            ev.text.trim().replace(/\s+/g, " ")
        ) {
          return prev;
        }
        isNewTurn = true;
        return [
          ...prev.slice(-14),
          {
            id: turnId,
            text: ev.text,
            providerUsed: ev.providerUsed,
            modelUsed: ev.modelUsed,
            trigger: ev.trigger,
            timestamp: ev.timestamp,
          },
        ];
      });

      setActiveModelLabel(`${ev.providerUsed}/${ev.modelUsed}`);
      setStatusNote(`Live (${ev.trigger})`);
      if (el && wasNearBottom) {
        requestAnimationFrame(() => {
          el.scrollTop = el.scrollHeight;
        });
      }
    });
    const unsubStatus = window.thirdEye.onLiveStatus((msg) => {
      const lower = msg.toLowerCase();
      if (lower.includes("transcribing")) {
        setActivityPhase("transcribing");
      } else if (lower.includes("processing")) {
        setActivityPhase("processing");
      } else if (
        lower.includes("listening") ||
        lower.includes("error") ||
        lower.includes("unavailable")
      ) {
        setActivityPhase("idle");
      }
      setStatusNote(msg);
    });
    const unsubFriend = window.thirdEye.onFriendNote((msg) => {
      setFriendNotes((prev) => [...prev.slice(-8), msg.note]);
      setAutoShowDuo(true);
    });
    const unsubFriendFrame = window.thirdEye.onFriendFrame((base64) => {
      setFriendFrame(base64);
      setAutoShowDuo(true);
    });
    return () => {
      unsubScroll();
      unsubScrollX();
      unsubMouse();
      unsubSolve();
      unsubAskAudio();
      unsubResult();
      unsubStatus();
      unsubFriend();
      unsubFriendFrame();
    };
  }, []);

  const isMac = navigator.userAgent.toLowerCase().includes("mac");
  const modeInfo = MODE_META[settings.mode];

  return (
    <div
      style={{
        height: "100vh",
        width: "100vw",
        display: "flex",
        flexDirection: "column",
        borderRadius: 16,
        background: `rgba(9, 9, 11, ${settings.hudOpacity})`,
        border: "1px solid rgba(255, 255, 255, 0.16)",
        textShadow: "0 1px 2px rgba(0, 0, 0, 0.85)",
        color: "#f4f4f5",
        overflow: "hidden",
        userSelect: mouseInteractive ? "text" : "none",
      }}
    >
      {/* Top Status Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 14px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          fontSize: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Eye size={15} color="#10b981" />
          <span style={{ fontWeight: 600 }}>3rdeye</span>
          <span
            style={{
              fontSize: 10,
              padding: "2px 7px",
              borderRadius: 999,
              background: "rgba(16, 185, 129, 0.16)",
              color: "#34d399",
            }}
          >
            {modeInfo.label}
          </span>
          {mouseInteractive && (
            <span
              style={{
                fontSize: 10,
                padding: "2px 7px",
                borderRadius: 999,
                background: "rgba(56, 189, 248, 0.2)",
                color: "#38bdf8",
              }}
            >
              Mouse ON
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#a1a1aa" }}>
          {settings.frozen ? (
            <PauseCircle size={13} color="#fbbf24" />
          ) : activityPhase !== "idle" || listening || settings.liveModeEnabled ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
              <span className="hud-wave-bar" style={{ animationDelay: "0ms" }} />
              <span className="hud-wave-bar" style={{ animationDelay: "180ms" }} />
              <span className="hud-wave-bar" style={{ animationDelay: "360ms" }} />
            </span>
          ) : (
            <ShieldCheck size={13} color="#34d399" />
          )}
          <span
            style={{
              fontSize: 11,
              color: settings.frozen
                ? "#fbbf24"
                : activityPhase === "transcribing"
                  ? "#a7f3d0"
                  : activityPhase === "processing"
                    ? "#38bdf8"
                    : activityPhase === "responding"
                      ? "#34d399"
                      : undefined,
            }}
          >
            {settings.frozen
              ? "AI Paused (Transcript Live)"
              : activityPhase === "transcribing"
                ? "Transcribing..."
                : activityPhase === "processing"
                  ? "Processing..."
                  : activityPhase === "responding"
                    ? "Responding..."
                    : settings.liveModeEnabled
                      ? settings.autoSolveEnabled
                        ? listening
                          ? "Autonomous • Listening"
                          : "Autonomous"
                        : "Context Saved • ⌘⌥↵ to Solve"
                      : "Manual"}{" "}
            • {settings.provider === "auto" ? "auto" : `${settings.provider} (${settings.model})`}
          </span>
          <button
            onClick={() =>
              void window.thirdEye?.saveSettings({
                ...settings,
                autoSolveEnabled: !settings.autoSolveEnabled,
              })
            }
            title="Toggle Autonomous Audio/Screen Mode (great for local models & behavioral interviews)"
            style={{
              marginLeft: 6,
              padding: "2px 8px",
              borderRadius: 999,
              fontSize: 10,
              fontWeight: 600,
              cursor: "pointer",
              border: settings.autoSolveEnabled
                ? "1px solid rgba(56,189,248,0.5)"
                : "1px solid rgba(255,255,255,0.16)",
              background: settings.autoSolveEnabled
                ? "rgba(56,189,248,0.18)"
                : "rgba(255,255,255,0.06)",
              color: settings.autoSolveEnabled ? "#bae6fd" : "#a1a1aa",
            }}
          >
            {settings.autoSolveEnabled ? "⚡ Auto: ON" : "⚡ Auto: OFF"}
          </button>
          <button
            onClick={() =>
              void window.thirdEye?.saveSettings({
                ...settings,
                frozen: !settings.frozen,
              })
            }
            title="Pause/Resume automatic AI responses while keeping live transcript active"
            style={{
              marginLeft: 6,
              padding: "2px 8px",
              borderRadius: 999,
              fontSize: 10,
              fontWeight: 600,
              cursor: "pointer",
              border: settings.frozen
                ? "1px solid rgba(52,211,153,0.45)"
                : "1px solid rgba(251,191,36,0.45)",
              background: settings.frozen
                ? "rgba(16,185,129,0.18)"
                : "rgba(251,191,36,0.14)",
              color: settings.frozen ? "#6ee7b7" : "#fde68a",
            }}
          >
            {settings.frozen ? "▶ Resume AI" : "⏸ Pause AI"}
          </button>
        </div>
      </div>

      {/* Live 2-Line Rolling Audio Transcript Bar (stays active even when Auto-AI is paused) */}
      {(settings.liveModeEnabled ||
        transcriptHistory.length > 0 ||
        micError ||
        activityPhase === "transcribing") && (
          <div
            style={{
              padding: "6px 14px",
              borderBottom: "1px solid rgba(255,255,255,0.08)",
              background: micError
                ? "rgba(239, 68, 68, 0.14)"
                : "rgba(16, 185, 129, 0.08)",
              fontSize: 11,
              lineHeight: 1.4,
              color: micError ? "#fca5a5" : "#a7f3d0",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            <strong style={{ color: micError ? "#f87171" : "#34d399" }}>
              {micError
                ? "Mic Error: "
                : activityPhase === "transcribing"
                  ? "Transcribing: "
                  : "Audio: "}
            </strong>
            {micError
              ? micError
              : transcriptHistory.length > 0
                ? transcriptHistory.join(" • ")
                : listening
                  ? "Listening for interviewer & candidate speech..."
                  : "Mic ready — press ⌘⌥L for Autonomous or ⌘⌥A for Audio Prompt."}
          </div>
        )}

      {/* Main Content Area */}
      {settings.mode === "friend" ? (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
          {/* Top Half: Friend's PC Screen */}
          <div
            style={{
              flex: 1.15,
              padding: 12,
              borderBottom: "1px solid rgba(255,255,255,0.12)",
              display: "flex",
              flexDirection: "column",
              minHeight: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 11,
                color: "#a1a1aa",
                marginBottom: 8,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Users size={13} color="#38bdf8" />
                <span>Friend&apos;s PC Screen</span>
              </span>
              <span style={{ color: friendFrame ? "#34d399" : "#a1a1aa", fontSize: 10 }}>
                {friendFrame ? "● Live" : "Waiting for share"}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                minHeight: 0,
                borderRadius: 10,
                border: "1px dashed rgba(255,255,255,0.16)",
                background: "rgba(0,0,0,0.35)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                padding: friendFrame ? 4 : 12,
                textAlign: "center",
                fontSize: 12,
                color: "#a1a1aa",
              }}
            >
              {friendFrame ? (
                <img
                  src={`data:image/jpeg;base64,${friendFrame}`}
                  alt="Friend PC Screen"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    borderRadius: 6,
                  }}
                />
              ) : (
                <span>
                  Open Settings → Friend Mode &amp; Share the URL so your friend can click &ldquo;Share My Screen&rdquo; to display their PC here.
                </span>
              )}
            </div>
          </div>

          {/* Bottom Half: Friend's Chat Responses */}
          <div
            ref={scrollRef}
            style={{
              flex: 0.85,
              padding: 12,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#38bdf8", marginBottom: 4 }}>
              <Users size={13} />
              <span>Friend&apos;s Chat</span>
            </div>
            {friendNotes.length === 0 ? (
              <p style={{ margin: 0, color: "#a1a1aa", fontSize: 12 }}>
                Messages sent by your friend from the shared link will appear here in real time.
              </p>
            ) : (
              friendNotes.map((n, i) => (
                <div
                  key={i}
                  style={{
                    width: "100%",
                    background: "rgba(56, 189, 248, 0.16)",
                    border: "1px solid rgba(56, 189, 248, 0.25)",
                    borderRadius: 8,
                    padding: "7px 10px",
                    color: "#f4f4f5",
                  }}
                >
                  <MarkdownView content={n} />
                </div>
              ))
            )}
          </div>
        </div>
      ) : settings.mode === "duo" || autoShowDuo ? (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
          {/* Top: Full-Size Friend's Screen */}
          <div
            style={{
              flex: 1.15,
              padding: "10px 12px",
              borderBottom: "1px solid rgba(255,255,255,0.1)",
              display: "flex",
              flexDirection: "column",
              minHeight: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 11,
                color: "#a1a1aa",
                marginBottom: 6,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Users size={13} color="#38bdf8" />
                <span>Friend&apos;s Screen</span>
              </span>
              <span style={{ color: friendFrame ? "#34d399" : "#a1a1aa", fontSize: 10 }}>
                {friendFrame ? "● Live" : "Waiting for share"}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                minHeight: 0,
                borderRadius: 10,
                border: "1px dashed rgba(255,255,255,0.16)",
                background: "rgba(0,0,0,0.4)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                padding: friendFrame ? 4 : 10,
                textAlign: "center",
                fontSize: 12,
                color: "#a1a1aa",
              }}
            >
              {friendFrame ? (
                <img
                  src={`data:image/jpeg;base64,${friendFrame}`}
                  alt="Friend Screen"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    borderRadius: 6,
                  }}
                />
              ) : (
                <span>
                  Share your LAN or public link from Settings to view your friend&apos;s screen here.
                </span>
              )}
            </div>
          </div>

          {/* Separate Friend Chat Box */}
          {friendNotes.length > 0 && (
            <div
              style={{
                maxHeight: 84,
                padding: "8px 12px",
                borderBottom: "1px solid rgba(255,255,255,0.1)",
                background: "rgba(56, 189, 248, 0.08)",
                overflowY: "auto",
                overscrollBehavior: "contain",
                display: "flex",
                flexDirection: "column",
                gap: 4,
                fontSize: 12,
              }}
            >
              <div style={{ fontSize: 10, color: "#38bdf8", fontWeight: 600 }}>
                Friend Chat
              </div>
              {friendNotes.map((n, i) => (
                <div
                  key={i}
                  style={{
                    background: "rgba(56, 189, 248, 0.14)",
                    borderRadius: 6,
                    padding: "4px 8px",
                    color: "#f4f4f5",
                  }}
                >
                  {n}
                </div>
              ))}
            </div>
          )}

          {/* Bottom: AI Responses Area */}
          <div
            ref={scrollRef}
            style={{
              flex: 1,
              minHeight: 0,
              padding: 12,
              overflowY: "auto",
              overscrollBehavior: "contain",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, color: "#a1a1aa", marginBottom: 8 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Sparkles size={13} color="#10b981" />
                <span>AI Conversation ({activeModelLabel})</span>
              </span>
              {mouseInteractive && turns.length > 0 && (
                <button
                  onClick={() => setTurns([])}
                  style={{
                    background: "rgba(255,255,255,0.08)",
                    border: "none",
                    color: "#d4d4d8",
                    borderRadius: 4,
                    padding: "2px 6px",
                    fontSize: 10,
                    cursor: "pointer",
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            <ResponseThread turns={turns} fallback={statusNote} />
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          style={{
            flex: 1,
            padding: 14,
            overflowY: "auto",
            overscrollBehavior: "contain",
            fontSize: 13,
            lineHeight: 1.6,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: 11,
              color: "#34d399",
              marginBottom: 10,
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Radio size={13} />
              <span>{modeInfo.badge}</span>
            </span>
            {mouseInteractive && turns.length > 0 && (
              <button
                onClick={() => setTurns([])}
                style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "none",
                  color: "#d4d4d8",
                  borderRadius: 4,
                  padding: "2px 6px",
                  fontSize: 10,
                  cursor: "pointer",
                }}
              >
                Clear
              </button>
            )}
          </div>
          {settings.mode === "general" ? (
            <p style={{ margin: 0, color: "#a1a1aa" }}>
              General Mode is on the roadmap for autonomous desktop &amp; meeting copilot workflows.
            </p>
          ) : (
            <ResponseThread turns={turns} fallback={statusNote} />
          )}
        </div>
      )}

      {/* Always-Visible Keyboard Shortcut Legend Bar */}
      <div
        style={{
          padding: "7px 10px",
          borderTop: "1px solid rgba(255,255,255,0.08)",
          background: "rgba(0, 0, 0, 0.35)",
          display: "flex",
          flexWrap: "wrap",
          gap: "6px 10px",
          fontSize: 10,
          color: "#a1a1aa",
        }}
      >
        {HUD_SHORTCUT_LEGEND.map((item) => (
          <span key={item.key}>
            <strong style={{ color: "#e4e4e7" }}>
              {isMac ? item.displayMac : item.displayWin}
            </strong>{" "}
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function ResponseThread({
  turns,
  fallback,
}: {
  turns: Array<{
    id: string;
    text: string;
    providerUsed: string;
    modelUsed: string;
    trigger: string;
    timestamp: number;
  }>;
  fallback: string;
}) {
  if (turns.length === 0) {
    return <p style={{ margin: 0, color: "#e4e4e7" }}>{fallback}</p>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {turns.map((turn, idx) => (
        <div
          key={turn.id}
          style={{
            paddingTop: idx > 0 ? 10 : 0,
            borderTop: idx > 0 ? "1px solid rgba(255,255,255,0.1)" : undefined,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 10,
              color: "#71717a",
              marginBottom: 6,
            }}
          >
            <span style={{ color: "#34d399" }}>
              {turn.trigger === "voice" ? "Voice" : "Screen"} • {turn.providerUsed}/{turn.modelUsed}
            </span>
            <span>{new Date(turn.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
          </div>
          <MarkdownView content={turn.text} />
        </div>
      ))}
    </div>
  );
}
