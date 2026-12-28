import { useEffect, useRef, useState } from "react";
import {
  HUD_SHORTCUT_LEGEND,
  type AppSettings,
  type HudMode,
} from "@3rdeye/shared";
import { Eye, Radio, Sparkles, Users, ShieldCheck } from "lucide-react";

const MODE_META: Record<HudMode, { label: string; badge: string }> = {
  interview: { label: "Interview Mode", badge: "Live Context" },
  duo: { label: "Duo Mode", badge: "Friend + AI Split" },
  friend: { label: "Friend Share", badge: "LAN / Tunnel" },
  general: { label: "General Mode", badge: "Coming Soon" },
};

export function HudView({ settings }: { settings: AppSettings }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [statusNote, setStatusNote] = useState(
    "Listening to live screen & audio context. Press Ctrl+Alt+Enter to force solve."
  );

  useEffect(() => {
    if (!window.thirdEye) return;
    const unsubScroll = window.thirdEye.onHudScroll((deltaY) => {
      scrollRef.current?.scrollBy({ top: deltaY, behavior: "smooth" });
    });
    const unsubSolve = window.thirdEye.onSolveNow(() => {
      setStatusNote("Capturing screen & rolling audio transcript...");
    });
    return () => {
      unsubScroll();
      unsubSolve();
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
        border: "1px solid rgba(255, 255, 255, 0.14)",
        backdropFilter: "blur(18px)",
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
          <ShieldCheck size={13} color="#34d399" />
          <span style={{ fontSize: 11 }}>
            {settings.liveModeEnabled ? "Live On" : "Manual"} • {settings.provider}
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      {settings.mode === "duo" ? (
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
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                padding: 12,
                fontSize: 12,
                color: "#a1a1aa",
              }}
            >
              Share your LAN or cloudflared link from Settings to see your friend&apos;s live notes &amp; screen here.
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
              <span>AI Responses ({settings.model})</span>
            </div>
            <p style={{ margin: 0, color: "#d4d4d8" }}>{statusNote}</p>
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
