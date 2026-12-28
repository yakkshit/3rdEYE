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
  friend: { label: "Friend Share", badge: "LAN / Tunnel" },
  general: { label: "General Mode", badge: "Coming Soon" },
};

export function HudView({ settings }: { settings: AppSettings }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { listening, lastPhrase } = useVoiceContext(
    settings.liveModeEnabled && !settings.frozen
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusNote, setStatusNote] = useState(
    "Listening to live screen & audio context. Press Ctrl+Alt+Enter to force solve."
  );
  const [aiResponse, setAiResponse] = useState<string>("");
  const [activeModelLabel, setActiveModelLabel] = useState<string>(settings.model);
  const [friendNotes, setFriendNotes] = useState<string[]>([]);
  const [friendFrame, setFriendFrame] = useState<string>("");
  const [autoShowDuo, setAutoShowDuo] = useState<boolean>(false);

  useEffect(() => {
    if (!window.thirdEye) return;
    const unsubScroll = window.thirdEye.onHudScroll((deltaY) => {
      scrollRef.current?.scrollBy({ top: deltaY, behavior: "smooth" });
    });
    const unsubSolve = window.thirdEye.onSolveNow(() => {
      setIsProcessing(true);
      setStatusNote("Capturing screen & rolling audio transcript...");
    });
    const unsubResult = window.thirdEye.onLiveResult((ev) => {
      setIsProcessing(false);
      setAiResponse(ev.text);
      setActiveModelLabel(`${ev.providerUsed}/${ev.modelUsed}`);
      setStatusNote(`Updated (${ev.trigger})`);
    });
    const unsubStatus = window.thirdEye.onLiveStatus((msg) => {
      if (msg.toLowerCase().includes("capturing") || msg.toLowerCase().includes("analyzing")) {
        setIsProcessing(true);
      } else if (msg.toLowerCase().includes("error") || msg.toLowerCase().includes("unavailable")) {
        setIsProcessing(false);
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
      unsubSolve();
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
        userSelect: "none",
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
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#a1a1aa" }}>
          {settings.frozen ? (
            <PauseCircle size={13} color="#fbbf24" />
          ) : isProcessing || listening ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
              <span className="hud-wave-bar" style={{ animationDelay: "0ms" }} />
              <span className="hud-wave-bar" style={{ animationDelay: "180ms" }} />
              <span className="hud-wave-bar" style={{ animationDelay: "360ms" }} />
            </span>
          ) : (
            <ShieldCheck size={13} color="#34d399" />
          )}
          <span style={{ fontSize: 11, color: settings.frozen ? "#fbbf24" : isProcessing ? "#38bdf8" : undefined }}>
            {settings.frozen
              ? "Frozen (0% bg)"
              : isProcessing
                ? "Processing..."
                : settings.liveModeEnabled
                  ? listening
                    ? "Listening + Screen"
                    : "Live Screen"
                  : "Manual"}{" "}
            • {settings.provider}
          </span>
        </div>
      </div>

      {/* Live Audio Transcript Ticker */}
      {lastPhrase && !settings.frozen && (
        <div
          style={{
            padding: "5px 14px",
            borderBottom: "1px solid rgba(255,255,255,0.06)",
            background: "rgba(16, 185, 129, 0.08)",
            fontSize: 11,
            color: "#a7f3d0",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          Mic: &ldquo;{lastPhrase}&rdquo;
        </div>
      )}

      {/* Main Content Area */}
      {settings.mode === "duo" || settings.mode === "friend" || autoShowDuo ? (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
          {/* Top Half: Friend's View Area */}
          <div
            style={{
              flex: 1,
              padding: 12,
              borderBottom: "1px solid rgba(255,255,255,0.1)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#a1a1aa" }}>
              <Users size={13} color="#38bdf8" />
              <span>Friend&apos;s View Area</span>
            </div>
            <div
              style={{
                flex: 1,
                marginTop: 8,
                borderRadius: 10,
                border: "1px dashed rgba(255,255,255,0.16)",
                display: "flex",
                flexDirection: "column",
                alignItems: friendNotes.length ? "flex-start" : "center",
                justifyContent: friendNotes.length ? "flex-start" : "center",
                textAlign: friendNotes.length ? "left" : "center",
                padding: 10,
                fontSize: 12,
                color: "#d4d4d8",
                overflowY: "auto",
                gap: 6,
              }}
            >
              {friendFrame && (
                <img
                  src={`data:image/jpeg;base64,${friendFrame}`}
                  alt="Friend Screen"
                  style={{
                    width: "100%",
                    maxHeight: 150,
                    objectFit: "contain",
                    borderRadius: 6,
                    background: "rgba(0,0,0,0.4)",
                  }}
                />
              )}
              {!friendFrame && friendNotes.length === 0 ? (
                <span style={{ color: "#a1a1aa" }}>
                  Share your LAN or public link from Settings to see your friend&apos;s live screen &amp; chat here.
                </span>
              ) : (
                friendNotes.map((n, i) => (
                  <div
                    key={i}
                    style={{
                      width: "100%",
                      background: "rgba(56, 189, 248, 0.14)",
                      borderRadius: 8,
                      padding: "6px 8px",
                    }}
                  >
                    {n}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Bottom Half: AI Responses Area */}
          <div
            ref={scrollRef}
            style={{
              flex: 1,
              padding: 12,
              overflowY: "auto",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#a1a1aa", marginBottom: 8 }}>
              <Sparkles size={13} color="#10b981" />
              <span>AI Responses ({activeModelLabel})</span>
            </div>
            {aiResponse ? (
              <MarkdownView content={aiResponse} />
            ) : (
              <p style={{ margin: 0, color: "#d4d4d8" }}>{statusNote}</p>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          style={{
            flex: 1,
            padding: 14,
            overflowY: "auto",
            fontSize: 13,
            lineHeight: 1.6,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 11,
              color: "#34d399",
              marginBottom: 10,
            }}
          >
            <Radio size={13} />
            <span>{modeInfo.badge}</span>
          </div>
          {settings.mode === "general" ? (
            <p style={{ margin: 0, color: "#a1a1aa" }}>
              General Mode is on the roadmap for autonomous desktop &amp; meeting copilot workflows.
            </p>
          ) : aiResponse ? (
            <MarkdownView content={aiResponse} />
          ) : (
            <p style={{ margin: 0, color: "#e4e4e7" }}>{statusNote}</p>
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
