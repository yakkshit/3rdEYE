import { useEffect, useState } from "react";
import type { AppSettings, ProviderId, UpdateState } from "@3rdeye/shared";
import type { HardwareInspectResult } from "../../electron/preload";
import { CheckCircle2, Cpu, Download, RefreshCw, Shield, Sparkles, Users } from "lucide-react";

export function SettingsView({
  settings,
  onSave,
}: {
  settings: AppSettings;
  onSave: (next: AppSettings) => Promise<void>;
}) {
  const [hw, setHw] = useState<HardwareInspectResult | null>(null);
  const [installMsg, setInstallMsg] = useState<string>("");
  const [manualCmds, setManualCmds] = useState<string[]>([]);
  const [verifyResults, setVerifyResults] = useState<
    Array<{ name: string; ok: boolean; detail: string }>
  >([]);
  const [verifying, setVerifying] = useState(false);
  const [showThirdBackupKeys, setShowThirdBackupKeys] = useState(false);
  const [customModelInput, setCustomModelInput] = useState("");
  const [pullingModel, setPullingModel] = useState<string | null>(null);
  const [debugLog, setDebugLog] = useState<{ path: string; content: string } | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: "idle",
    currentVersion: "0.1.0",
  });
  const [friendState, setFriendState] = useState<{
    active: boolean;
    lanUrl?: string;
    publicUrl?: string;
    error?: string;
  }>({ active: false });
  const [lastKeyPressed, setLastKeyPressed] = useState<string>(
    "Press any shortcut combo (e.g. Ctrl+Alt+Up) to test..."
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.altKey && !e.metaKey) return;
      const parts = [
        e.metaKey ? "Cmd" : "",
        e.ctrlKey ? "Ctrl" : "",
        e.altKey ? "Alt/Opt" : "",
        e.shiftKey ? "Shift" : "",
        ["Shift", "Control", "Alt", "Meta"].includes(e.key) ? "" : e.key,
      ].filter(Boolean);
      setLastKeyPressed(`Detected: ${parts.join(" + ")}`);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!window.thirdEye) return;
    void window.thirdEye.inspectHardware().then((res) => {
      setHw(res);
      if (res.ollamaInstalled && !res.modelPulled) {
        setInstallMsg(`Auto-downloading ${res.recommendation.textModel} via Ollama...`);
        void window.thirdEye
          ?.pullOllamaModel(res.recommendation.textModel)
          .then((pullRes) => {
            if (pullRes.ok) {
              setInstallMsg(`${res.recommendation.textModel} is ready!`);
              void window.thirdEye?.inspectHardware().then(setHw);
            } else {
              setInstallMsg(pullRes.error ?? "Run manually:");
              if (pullRes.manualCommand) setManualCmds([pullRes.manualCommand]);
            }
          });
      }
    });
    void window.thirdEye.getUpdateState().then(setUpdateState);
    void window.thirdEye.getFriendShareState().then(setFriendState);
    const unsubUpdate = window.thirdEye.onUpdateState(setUpdateState);
    const unsubFriend = window.thirdEye.onFriendStateUpdated(setFriendState);
    return () => {
      unsubUpdate();
      unsubFriend();
    };
  }, []);

  const handleInstallOllama = async () => {
    if (!window.thirdEye) return;
    setInstallMsg("Checking & installing Ollama...");
    const res = await window.thirdEye.installOllama();
    if (res.ok) {
      setInstallMsg("Ollama installed! Re-scanning hardware...");
      setManualCmds([]);
      setHw(await window.thirdEye.inspectHardware());
    } else {
      setInstallMsg(res.error ?? "Auto-install needs manual step:");
      setManualCmds(res.manualCommands ?? []);
    }
  };

  return (
    <div
      style={{
        height: "100vh",
        background: "#09090b",
        color: "#f4f4f5",
        padding: 28,
        overflowY: "auto",
        fontFamily: "inherit",
      }}
    >
      <div style={{ maxWidth: 760, margin: "0 auto", display: "grid", gap: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>
            3rdeye Setup &amp; Settings
          </h1>
          <p style={{ margin: "6px 0 0", color: "#a1a1aa", fontSize: 14 }}>
            Configure local Ollama models, Auto Mode providers, Friend Mode sharing, and automatic updates.
          </p>
        </div>

        {/* System Readiness Checklist */}
        {hw && (() => {
          const hasCloudVoice = Boolean(
            settings.apiKeys.gemini?.trim() ||
              settings.apiKeys.geminiBackup?.trim() ||
              settings.apiKeys.geminiBackup2?.trim() ||
              settings.apiKeys.openai?.trim() ||
              settings.apiKeys.openaiBackup?.trim() ||
              settings.apiKeys.openaiBackup2?.trim()
          );
          const hasAnyAiKey = Boolean(
            hasCloudVoice ||
              settings.apiKeys.claude?.trim() ||
              settings.apiKeys.claudeBackup?.trim() ||
              settings.apiKeys.claudeBackup2?.trim()
          );
          const checklist = [
            {
              label: "Screen Recording",
              ok: hw.screenAccess === "granted",
              detail: hw.screenAccess === "granted" ? "Connected" : "Needs permission",
            },
            {
              label: "Microphone Access",
              ok: hw.micAccess === "granted",
              detail: hw.micAccess === "granted" ? "Connected" : "Needs permission",
            },
            {
              label: "Global Shortcuts",
              ok: hw.accessibilityTrusted,
              detail: hw.accessibilityTrusted ? "Ready" : "Needs Accessibility",
            },
            {
              label: "Local Ollama Server",
              ok: hw.ollamaRunning,
              detail: hw.ollamaRunning
                ? "Running"
                : hw.ollamaInstalled
                  ? "Installed (stopped)"
                  : "Not installed",
            },
            {
              label: "Local AI Model",
              ok: hw.modelPulled,
              detail: hw.modelPulled
                ? hw.installedModels.slice(0, 2).join(", ")
                : "No model pulled",
            },
            {
              label: "Voice Transcription",
              ok: hw.whisperReady || hasCloudVoice,
              detail: hw.whisperReady
                ? "Local Whisper ready"
                : hasCloudVoice
                  ? "Cloud audio ready"
                  : "Install Whisper or add key",
            },
            {
              label: "AI Provider Ready",
              ok: hw.modelPulled || hasAnyAiKey,
              detail:
                hasAnyAiKey && hw.modelPulled
                  ? `Cloud + Local (${hw.installedModels.slice(0, 2).join(", ")})`
                  : hasAnyAiKey
                    ? "Cloud ready"
                    : hw.modelPulled
                      ? `Local (${hw.installedModels.slice(0, 2).join(", ")})`
                      : "Configure below",
            },
            {
              label: "Voice Whisper",
              ok: hw.whisperReady,
              detail: hw.activeWhisperModel
                ? `${hw.activeWhisperModel}${hw.activeWhisperModel.includes(".en.") ? " (EN)" : " (Multi-lang)"}`
                : "Not installed",
            },
            {
              label: "Setup & Onboarding",
              ok: settings.onboardingComplete && settings.acceptedTerms,
              detail: settings.onboardingComplete ? "Complete" : "Pending",
            },
          ];
          const readyCount = checklist.filter((c) => c.ok).length;
          const pct = Math.round((readyCount / checklist.length) * 100);
          return (
            <section
              style={{
                ...cardStyle,
                borderColor: readyCount === checklist.length ? "#10b981" : "#3f3f46",
                background: "linear-gradient(180deg, rgba(16,185,129,0.06) 0%, #111114 45%)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={cardHeaderStyle}>
                  <CheckCircle2 size={17} color={readyCount === checklist.length ? "#10b981" : "#fbbf24"} />
                  <span>System Readiness Checklist</span>
                  <span
                    style={{
                      fontSize: 11,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: readyCount === checklist.length ? "rgba(16,185,129,0.16)" : "rgba(251,191,36,0.16)",
                      color: readyCount === checklist.length ? "#34d399" : "#fbbf24",
                    }}
                  >
                    {readyCount} / {checklist.length} Ready ({pct}%)
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    style={secondaryBtnStyle}
                    onClick={() =>
                      void window.thirdEye?.requestAllPermissions().then(() =>
                        window.thirdEye?.inspectHardware().then(setHw)
                      )
                    }
                  >
                    Grant Permissions
                  </button>
                  <button
                    style={primaryBtnStyle}
                    disabled={verifying}
                    onClick={() => {
                      setVerifying(true);
                      void Promise.all([
                        window.thirdEye?.inspectHardware().then(setHw),
                        window.thirdEye?.verifyAll().then((res) => setVerifyResults(res)),
                      ]).finally(() => setVerifying(false));
                    }}
                  >
                    {verifying ? "Checking..." : "Run Live Check"}
                  </button>
                </div>
              </div>
              <div
                style={{
                  marginTop: 10,
                  height: 5,
                  borderRadius: 999,
                  background: "#27272a",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: "100%",
                    background: readyCount === checklist.length ? "#10b981" : "#fbbf24",
                    transition: "width 250ms ease",
                  }}
                />
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
                  gap: 8,
                  marginTop: 12,
                }}
              >
                {checklist.map((item) => (
                  <div
                    key={item.label}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 8,
                      border: `1px solid ${item.ok ? "rgba(16,185,129,0.28)" : "rgba(251,191,36,0.28)"}`,
                      background: item.ok ? "rgba(16,185,129,0.06)" : "rgba(251,191,36,0.06)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 2,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 600, color: item.ok ? "#34d399" : "#fbbf24" }}>
                      {item.ok ? "✓" : "!"} {item.label}
                    </div>
                    <div style={{ fontSize: 11, color: "#d4d4d8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {item.detail}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* Terms & Onboarding */}
        {!settings.onboardingComplete && (
          <section
            style={{
              ...cardStyle,
              borderColor: "rgba(16,185,129,0.5)",
              background:
                "linear-gradient(135deg, rgba(16,185,129,0.08), rgba(56,189,248,0.05))",
            }}
          >
            <div style={cardHeaderStyle}>
              <Shield size={17} color="#10b981" />
              <span>Welcome to 3rdeye — Quick Setup</span>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                gap: 10,
                margin: "12px 0",
              }}
            >
              <div
                style={{
                  padding: 10,
                  borderRadius: 10,
                  background: "rgba(0,0,0,0.28)",
                  border: "1px solid #27272a",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: "#34d399" }}>
                  1. Permissions
                </div>
                <div style={{ fontSize: 11, color: "#a1a1aa", marginTop: 4 }}>
                  Screen Recording, Microphone &amp; Accessibility for global shortcuts.
                </div>
              </div>
              <div
                style={{
                  padding: 10,
                  borderRadius: 10,
                  background: "rgba(0,0,0,0.28)",
                  border: "1px solid #27272a",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: "#38bdf8" }}>
                  2. Local AI &amp; Whisper
                </div>
                <div style={{ fontSize: 11, color: "#a1a1aa", marginTop: 4 }}>
                  Auto-detects your RAM &amp; switches local models safely without OOM crashes.
                </div>
              </div>
              <div
                style={{
                  padding: 10,
                  borderRadius: 10,
                  background: "rgba(0,0,0,0.28)",
                  border: "1px solid #27272a",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: "#a78bfa" }}>
                  3. Stealth &amp; HDMI
                </div>
                <div style={{ fontSize: 11, color: "#a1a1aa", marginTop: 4 }}>
                  Hidden from Zoom/Meet/AirPlay &amp; Mission Control. Use{" "}
                  <code>{settings.shortcuts.toggleHud}</code> to hide on raw HDMI mirroring.
                </div>
              </div>
            </div>
            <p style={{ margin: "0 0 12px", fontSize: 12, color: "#a1a1aa", lineHeight: 1.5 }}>
              3rdeye is MIT open-source and local-first. Screen captures and audio stay on your machine unless you enable a cloud provider or start a Friend Mode stream.
            </p>
            {hw && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12, fontSize: 12 }}>
                <span style={{ color: hw.screenAccess === "granted" ? "#34d399" : "#fbbf24" }}>
                  Screen: {hw.screenAccess}
                </span>
                <span style={{ color: hw.micAccess === "granted" ? "#34d399" : "#fbbf24" }}>
                  Mic: {hw.micAccess}
                </span>
                <span style={{ color: hw.accessibilityTrusted ? "#34d399" : "#fbbf24" }}>
                  Shortcuts: {hw.accessibilityTrusted ? "granted" : "needs permission"}
                </span>
              </div>
            )}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                style={secondaryBtnStyle}
                onClick={() =>
                  void window.thirdEye?.requestAllPermissions().then(() =>
                    window.thirdEye?.inspectHardware().then(setHw)
                  )
                }
              >
                Grant All Permissions
              </button>
              <button
                style={primaryBtnStyle}
                onClick={() =>
                  void onSave({
                    ...settings,
                    acceptedTerms: true,
                    onboardingComplete: true,
                  })
                }
              >
                Accept Terms &amp; Launch 3rdeye
              </button>
            </div>
          </section>
        )}

        {/* Hardware & Ollama */}
        <section style={cardStyle}>
          <div style={cardHeaderStyle}>
            <Cpu size={17} color="#38bdf8" />
            <span>Hardware &amp; Local AI (Ollama)</span>
          </div>
          {hw ? (
            <div style={{ marginTop: 10, fontSize: 13, color: "#d4d4d8", display: "grid", gap: 8 }}>
              <div>
                <strong>Detected:</strong> {hw.spec.cpuModel} • {hw.spec.totalRamGb} GB RAM •{" "}
                {hw.spec.platform} ({hw.spec.arch})
              </div>
              <div>
                <strong>Recommended Tier ({hw.recommendation.tier}):</strong>{" "}
                <code>{hw.recommendation.textModel}</code> +{" "}
                <code>{hw.recommendation.visionModel}</code> (Whisper{" "}
                <code>{hw.recommendation.whisperModel}</code>)
              </div>
              <div style={{ color: "#a1a1aa", fontSize: 12 }}>{hw.recommendation.reason}</div>
              <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 4, flexWrap: "wrap" }}>
                {hw.ollamaInstalled ? (
                  <>
                    <span style={{ color: "#34d399", display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle2 size={15} />{" "}
                      {hw.ollamaRunning ? "Ollama is running" : "Ollama is installed"}
                      {hw.modelPulled
                        ? ` • Ready (${hw.installedModels.slice(0, 2).join(", ")})`
                        : ""}
                    </span>
                    {!hw.modelPulled && (
                      <button
                        style={primaryBtnStyle}
                        onClick={() => {
                          setInstallMsg(`Pulling ${hw.recommendation.textModel}...`);
                          void window.thirdEye
                            ?.pullOllamaModel(hw.recommendation.textModel)
                            .then((r) => {
                              if (r.ok) {
                                setInstallMsg(`Pulled ${hw.recommendation.textModel} successfully!`);
                                void window.thirdEye?.inspectHardware().then(setHw);
                              } else {
                                setInstallMsg(r.error ?? "Run manually:");
                                if (r.manualCommand) setManualCmds([r.manualCommand]);
                              }
                            });
                        }}
                      >
                        Pull {hw.recommendation.textModel}
                      </button>
                    )}
                  </>
                ) : (
                  <button style={primaryBtnStyle} onClick={() => void handleInstallOllama()}>
                    Install Ollama Automatically
                  </button>
                )}
                <button
                  style={secondaryBtnStyle}
                  onClick={() => void window.thirdEye?.inspectHardware().then(setHw)}
                >
                  Re-check
                </button>
                {hw.whisperReady ? (
                  <span style={{ color: "#34d399", display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                    <CheckCircle2 size={14} /> Whisper:{" "}
                    <code>{hw.activeWhisperModel ?? "ready"}</code>
                  </span>
                ) : (
                  <button
                    style={secondaryBtnStyle}
                    onClick={() => {
                      setInstallMsg("Installing Local Whisper (whisper-cpp + ggml-tiny.en)...");
                      setManualCmds([]);
                      void window.thirdEye?.installWhisper().then((r) => {
                        if (r.ok) {
                          setInstallMsg("Local Whisper installed and ready!");
                          void window.thirdEye?.inspectHardware().then(setHw);
                        } else {
                          setInstallMsg(r.error ?? "Run manually:");
                          if (r.manualCommands) setManualCmds(r.manualCommands);
                        }
                      });
                    }}
                  >
                    Install Local Whisper (75MB)
                  </button>
                )}
                <button
                  style={primaryBtnStyle}
                  disabled={verifying}
                  onClick={() => {
                    setVerifying(true);
                    void window.thirdEye
                      ?.verifyAll()
                      .then((res) => setVerifyResults(res))
                      .finally(() => setVerifying(false));
                  }}
                >
                  {verifying ? "Testing..." : "Verify Everything (Screen, Ollama, Voice)"}
                </button>
                <button
                  style={secondaryBtnStyle}
                  onClick={() =>
                    void window.thirdEye?.getDebugLog().then((res) => setDebugLog(res))
                  }
                >
                  View Live Debug Log
                </button>
              </div>
              {debugLog && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 11, color: "#a1a1aa", marginBottom: 4 }}>
                    Log file: <code>{debugLog.path}</code>
                  </div>
                  <pre style={{ ...preStyle, maxHeight: 180, overflowY: "auto" }}>
                    {debugLog.content}
                  </pre>
                </div>
              )}
              {verifyResults.length > 0 && (
                <div
                  style={{
                    marginTop: 8,
                    padding: 10,
                    borderRadius: 8,
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid #27272a",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    fontSize: 12,
                  }}
                >
                  {verifyResults.map((r) => (
                    <div key={r.name} style={{ color: r.ok ? "#34d399" : "#f87171" }}>
                      <strong>{r.ok ? "✓" : "✗"} {r.name}:</strong>{" "}
                      <span style={{ color: "#e4e4e7" }}>{r.detail}</span>
                    </div>
                  ))}
                </div>
              )}
              {installMsg && <div style={{ fontSize: 12, color: "#fbbf24" }}>{installMsg}</div>}
              {manualCmds.length > 0 && (
                <pre style={preStyle}>{manualCmds.join("\n")}</pre>
              )}

              {/* PC-Spec Model Library (Ollama + Hugging Face) */}
              <div
                style={{
                  marginTop: 10,
                  padding: 12,
                  borderRadius: 10,
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid #27272a",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: "#e4e4e7" }}>
                  Models Matched to Your PC ({hw.spec.totalRamGb} GB RAM) — Ollama &amp; Hugging Face
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  {(hw.catalog ?? []).map((item) => {
                    const isInstalled = hw.installedModels.some(
                      (m) => m === item.id || m.startsWith(`${item.id}:`)
                    );
                    const isActive = settings.model === item.id;
                    const isPulling = pullingModel === item.id;
                    return (
                      <div
                        key={item.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          padding: "8px 10px",
                          borderRadius: 8,
                          background: isActive ? "rgba(56,189,248,0.1)" : "rgba(0,0,0,0.25)",
                          border: isActive ? "1px solid rgba(56,189,248,0.45)" : "1px solid #27272a",
                        }}
                      >
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <strong style={{ fontSize: 12, color: "#f4f4f5" }}>{item.label}</strong>
                            <span
                              style={{
                                fontSize: 10,
                                padding: "1px 6px",
                                borderRadius: 999,
                                background: item.source === "huggingface" ? "rgba(250,204,21,0.15)" : "rgba(56,189,248,0.15)",
                                color: item.source === "huggingface" ? "#facc15" : "#38bdf8",
                              }}
                            >
                              {item.source === "huggingface" ? "Hugging Face" : "Ollama"}
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                padding: "1px 6px",
                                borderRadius: 999,
                                background: item.fitsPc ? "rgba(52,211,153,0.15)" : "rgba(248,113,113,0.15)",
                                color: item.fitsPc ? "#34d399" : "#f87171",
                              }}
                            >
                              {item.fitsPc ? `Fits ${hw.spec.totalRamGb}GB` : `Needs ${item.minRamGb}GB+`}
                            </span>
                            <span style={{ fontSize: 11, color: "#a1a1aa" }}>{item.sizeLabel}</span>
                          </div>
                          <div style={{ fontSize: 11, color: "#a1a1aa" }}>
                            {item.note} ({item.capabilities.join(" • ")})
                          </div>
                        </div>
                        <button
                          style={isActive ? secondaryBtnStyle : primaryBtnStyle}
                          disabled={Boolean(pullingModel) || isActive}
                          onClick={() => {
                            if (isInstalled) {
                              void onSave({ ...settings, model: item.id });
                              setInstallMsg(`Active model switched to ${item.id}`);
                              return;
                            }
                            setPullingModel(item.id);
                            setInstallMsg(`Pulling ${item.label} (${item.sizeLabel})...`);
                            setManualCmds([]);
                            void window.thirdEye
                              ?.pullOllamaModel(item.id)
                              .then((r) => {
                                if (r.ok) {
                                  const nextModel = r.normalizedModel ?? item.id;
                                  void onSave({ ...settings, model: nextModel });
                                  setInstallMsg(`Ready! Switched active model to ${nextModel}`);
                                  void window.thirdEye?.inspectHardware().then(setHw);
                                } else {
                                  setInstallMsg(r.error ?? "Run manually:");
                                  if (r.manualCommand) setManualCmds([r.manualCommand]);
                                }
                              })
                              .finally(() => setPullingModel(null));
                          }}
                        >
                          {isActive
                            ? "Active"
                            : isPulling
                              ? "Pulling..."
                              : isInstalled
                                ? "Use Model"
                                : "Pull & Use"}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Custom Ollama or Hugging Face Model Pull */}
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
                  <input
                    type="text"
                    placeholder="Any Ollama tag (e.g. llama3.2:3b) or Hugging Face URL / hf.co/owner/repo:Q4_K_M"
                    value={customModelInput}
                    onChange={(e) => setCustomModelInput(e.target.value)}
                    style={{ ...inputStyle, flex: 1 }}
                  />
                  <button
                    style={primaryBtnStyle}
                    disabled={!customModelInput.trim() || Boolean(pullingModel)}
                    onClick={() => {
                      const target = customModelInput.trim();
                      setPullingModel(target);
                      setInstallMsg(`Pulling custom model ${target}...`);
                      setManualCmds([]);
                      void window.thirdEye
                        ?.pullOllamaModel(target)
                        .then((r) => {
                          if (r.ok) {
                            const nextModel = r.normalizedModel ?? target;
                            void onSave({ ...settings, model: nextModel });
                            setCustomModelInput("");
                            setInstallMsg(`Ready! Active model set to ${nextModel}`);
                            void window.thirdEye?.inspectHardware().then(setHw);
                          } else {
                            setInstallMsg(r.error ?? "Run manually:");
                            if (r.manualCommand) setManualCmds([r.manualCommand]);
                          }
                        })
                        .finally(() => setPullingModel(null));
                    }}
                  >
                    {pullingModel === customModelInput.trim() && customModelInput.trim()
                      ? "Pulling..."
                      : "Pull & Use"}
                  </button>
                </div>

                {/* Whisper Voice Models (Upgrade / Remove Old Versions) */}
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 10,
                    borderTop: "1px solid #27272a",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#e4e4e7" }}>
                    Local Whisper Voice Models (Install / Upgrade / Remove Old)
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {[
                      { file: "ggml-tiny.bin", label: "Tiny Multi-lang (75 MB)" },
                      { file: "ggml-tiny.en.bin", label: "Tiny English (75 MB)" },
                      { file: "ggml-base.bin", label: "Base Multi-lang (148 MB)" },
                      { file: "ggml-small.bin", label: "Small High-Acc (488 MB)" },
                    ].map((wm) => {
                      const installed = (hw.whisperModels ?? []).includes(wm.file);
                      const isActive = hw.activeWhisperModel === wm.file;
                      return (
                        <div
                          key={wm.file}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "5px 9px",
                            borderRadius: 8,
                            fontSize: 11,
                            background: isActive ? "rgba(16,185,129,0.12)" : "rgba(0,0,0,0.25)",
                            border: isActive ? "1px solid rgba(16,185,129,0.4)" : "1px solid #27272a",
                          }}
                        >
                          <span style={{ color: installed ? "#e4e4e7" : "#a1a1aa" }}>
                            {wm.label} {isActive ? "• Active" : ""}
                          </span>
                          {installed ? (
                            <button
                              style={{
                                background: "rgba(248,113,113,0.16)",
                                color: "#fca5a5",
                                border: "1px solid rgba(248,113,113,0.3)",
                                borderRadius: 6,
                                padding: "2px 6px",
                                fontSize: 10,
                                cursor: "pointer",
                              }}
                              onClick={() => {
                                setInstallMsg(`Removing ${wm.file}...`);
                                void window.thirdEye
                                  ?.removeWhisperModel(wm.file)
                                  .then((r) => {
                                    if (r.ok) {
                                      setInstallMsg(`Removed ${wm.file} cleanly.`);
                                      void window.thirdEye?.inspectHardware().then(setHw);
                                    } else {
                                      setInstallMsg(r.error ?? "Failed to remove");
                                    }
                                  });
                              }}
                            >
                              Remove
                            </button>
                          ) : (
                            <button
                              style={{
                                background: "rgba(56,189,248,0.16)",
                                color: "#7dd3fc",
                                border: "1px solid rgba(56,189,248,0.35)",
                                borderRadius: 6,
                                padding: "2px 6px",
                                fontSize: 10,
                                cursor: "pointer",
                              }}
                              onClick={() => {
                                setInstallMsg(`Downloading ${wm.label}...`);
                                setManualCmds([]);
                                void window.thirdEye
                                  ?.installWhisper(wm.file)
                                  .then((r) => {
                                    if (r.ok) {
                                      setInstallMsg(`Installed ${wm.file} and ready!`);
                                      void window.thirdEye?.inspectHardware().then(setHw);
                                    } else {
                                      setInstallMsg(r.error ?? "Run manually:");
                                      if (r.manualCommands) setManualCmds(r.manualCommands);
                                    }
                                  });
                              }}
                            >
                              Install
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "#a1a1aa", marginTop: 8 }}>Scanning specs...</div>
          )}
        </section>

        {/* AI Provider & Mode */}
        <section style={cardStyle}>
          <div style={cardHeaderStyle}>
            <Sparkles size={17} color="#a78bfa" />
            <span>AI Provider &amp; Live Mode</span>
          </div>
          <div style={{ fontSize: 12, color: "#a1a1aa", marginTop: 6 }}>
            Only <strong>active &amp; available</strong> models/providers on your PC are shown below so you never waste time switching to unconfigured models. Press <code>{settings.shortcuts.cycleProvider}</code> anytime to cycle.
          </div>

          {hw && (hw.availableTargets ?? []).length > 0 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {hw.availableTargets.map((target) => {
                const isSelected =
                  settings.provider === target.provider &&
                  (target.provider === "auto" || settings.model === target.model);
                return (
                  <button
                    key={`${target.provider}:${target.model}`}
                    onClick={() =>
                      void onSave({
                        ...settings,
                        provider: target.provider,
                        model: target.model,
                      })
                    }
                    style={{
                      padding: "6px 10px",
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 500,
                      cursor: "pointer",
                      border: isSelected
                        ? "1px solid #38bdf8"
                        : "1px solid #27272a",
                      background: isSelected
                        ? "rgba(56,189,248,0.18)"
                        : "rgba(255,255,255,0.04)",
                      color: isSelected ? "#e0f2fe" : "#d4d4d8",
                    }}
                  >
                    {target.label}{" "}
                    <span style={{ fontSize: 10, opacity: 0.7 }}>({target.badge})</span>
                  </button>
                );
              })}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }}>
            <label style={labelStyle}>
              Active Provider
              <select
                value={settings.provider}
                onChange={(e) =>
                  void onSave({ ...settings, provider: e.target.value as ProviderId })
                }
                style={inputStyle}
              >
                {Array.from(
                  new Set([
                    settings.provider,
                    ...(hw?.availableTargets ?? []).map((t) => t.provider),
                  ])
                ).map((p) => (
                  <option key={p} value={p}>
                    {p === "auto"
                      ? "Auto Mode (Cloud First → Local Fallback)"
                      : p === "gemini"
                        ? "Google Gemini (Only)"
                        : p === "claude"
                          ? "Anthropic Claude (Only)"
                          : p === "openai"
                            ? "OpenAI (Only)"
                            : p === "gemini-cli"
                              ? "Gemini CLI (Only)"
                              : p === "claude-cli"
                                ? "Claude Code CLI (Only)"
                                : p === "codex-cli"
                                  ? "Codex CLI (Only)"
                                  : "Local Ollama / Hugging Face (Only)"}
                  </option>
                ))}
              </select>
            </label>
            <label style={labelStyle}>
              Active Model
              <select
                value={settings.model}
                onChange={(e) => void onSave({ ...settings, model: e.target.value })}
                style={inputStyle}
              >
                {Array.from(
                  new Set([
                    settings.model,
                    ...(hw?.availableTargets ?? [])
                      .filter((t) => t.provider !== "auto")
                      .map((t) => t.model),
                  ])
                )
                  .filter(Boolean)
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {hw && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10, fontSize: 11 }}>
              <span style={{ color: hw.ollamaInstalled ? "#34d399" : "#71717a" }}>
                Ollama: {hw.ollamaInstalled ? "detected" : "not found"}
              </span>
              <span style={{ color: hw.availableClis.claude ? "#34d399" : "#71717a" }}>
                Claude CLI: {hw.availableClis.claude ? "detected" : "not found"}
              </span>
              <span style={{ color: hw.availableClis.codex ? "#34d399" : "#71717a" }}>
                Codex CLI: {hw.availableClis.codex ? "detected" : "not found"}
              </span>
              <span style={{ color: hw.availableClis.gemini ? "#34d399" : "#71717a" }}>
                Gemini CLI: {hw.availableClis.gemini ? "detected" : "not found"}
              </span>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 12 }}>
            <label style={labelStyle}>
              Primary Ollama Endpoint
              <input
                type="text"
                placeholder="http://127.0.0.1:11434"
                value={settings.ollamaBaseUrl ?? "http://127.0.0.1:11434"}
                onChange={(e) =>
                  void onSave({ ...settings, ollamaBaseUrl: e.target.value })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              Backup Ollama Endpoint (Optional)
              <input
                type="text"
                placeholder="http://192.168.x.x:11434 or https://...ngrok.app"
                value={settings.ollamaBackupUrl ?? ""}
                onChange={(e) =>
                  void onSave({ ...settings, ollamaBackupUrl: e.target.value })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              Voice Whisper Language
              <select
                value={settings.whisperLanguage ?? "en"}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    whisperLanguage: e.target.value as "en" | "auto",
                  })
                }
                style={inputStyle}
              >
                <option value="en">English Only (Accurate, No Foreign Hallucinations)</option>
                <option value="auto">Auto-Detect (Multi-Language)</option>
              </select>
            </label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 12 }}>
            <label style={labelStyle}>
              Gemini API Key (Primary)
              <input
                type="password"
                placeholder="AIza..."
                value={settings.apiKeys.gemini ?? ""}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    apiKeys: { ...settings.apiKeys, gemini: e.target.value },
                  })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              Gemini API Key (Backup)
              <input
                type="password"
                placeholder="AIza... (optional backup)"
                value={settings.apiKeys.geminiBackup ?? ""}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    apiKeys: { ...settings.apiKeys, geminiBackup: e.target.value },
                  })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              Claude API Key (Primary)
              <input
                type="password"
                placeholder="sk-ant-..."
                value={settings.apiKeys.claude ?? ""}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    apiKeys: { ...settings.apiKeys, claude: e.target.value },
                  })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              Claude API Key (Backup)
              <input
                type="password"
                placeholder="sk-ant-... (optional backup)"
                value={settings.apiKeys.claudeBackup ?? ""}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    apiKeys: { ...settings.apiKeys, claudeBackup: e.target.value },
                  })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              OpenAI API Key (Primary)
              <input
                type="password"
                placeholder="sk-..."
                value={settings.apiKeys.openai ?? ""}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    apiKeys: { ...settings.apiKeys, openai: e.target.value },
                  })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              OpenAI API Key (Backup)
              <input
                type="password"
                placeholder="sk-... (optional backup)"
                value={settings.apiKeys.openaiBackup ?? ""}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    apiKeys: { ...settings.apiKeys, openaiBackup: e.target.value },
                  })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              Tavily Search API Key (Anti-Hallucination)
              <input
                type="password"
                placeholder="tvly-... (optional, fast web search)"
                value={settings.apiKeys.tavily ?? ""}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    apiKeys: { ...settings.apiKeys, tavily: e.target.value },
                  })
                }
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              Firecrawl API Key (Deep Web Docs)
              <input
                type="password"
                placeholder="fc-... (optional, docs & web search)"
                value={settings.apiKeys.firecrawl ?? ""}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    apiKeys: { ...settings.apiKeys, firecrawl: e.target.value },
                  })
                }
                style={inputStyle}
              />
            </label>
          </div>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 10,
              fontSize: 12,
              color: "#d4d4d8",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={settings.autoSolveEnabled ?? false}
              onChange={(e) =>
                void onSave({ ...settings, autoSolveEnabled: e.target.checked })
              }
            />
            <span>
              Auto-Send AI Responses in Background (leave unchecked for <strong>Token-Saver Mode</strong>: buffers transcript &amp; screen locally and solves only when you press <code>{settings.shortcuts.captureAndSolve}</code>)
            </span>
          </label>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 10,
              fontSize: 12,
              color: "#d4d4d8",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={settings.webSearchEnabled ?? true}
              onChange={(e) =>
                void onSave({ ...settings, webSearchEnabled: e.target.checked })
              }
            />
            <span>
              Enable Web Search Grounding (Tavily → Firecrawl → zero-key DuckDuckGo fallback to prevent hallucinations)
            </span>
          </label>
          <div style={{ marginTop: 10 }}>
            <button
              style={{
                background: "transparent",
                border: "none",
                color: "#a1a1aa",
                fontSize: 11,
                cursor: "pointer",
                padding: 0,
                textDecoration: "underline",
              }}
              onClick={() => setShowThirdBackupKeys((v) => !v)}
            >
              {showThirdBackupKeys
                ? "Hide 3rd Backup API Keys"
                : "Show 3rd Backup API Keys (Hidden Reserve)"}
            </button>
            {showThirdBackupKeys && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 10 }}>
                <label style={labelStyle}>
                  Gemini Key (3rd Backup)
                  <input
                    type="password"
                    placeholder="AIza... (3rd reserve)"
                    value={settings.apiKeys.geminiBackup2 ?? ""}
                    onChange={(e) =>
                      void onSave({
                        ...settings,
                        apiKeys: { ...settings.apiKeys, geminiBackup2: e.target.value },
                      })
                    }
                    style={inputStyle}
                  />
                </label>
                <label style={labelStyle}>
                  Claude Key (3rd Backup)
                  <input
                    type="password"
                    placeholder="sk-ant-... (3rd reserve)"
                    value={settings.apiKeys.claudeBackup2 ?? ""}
                    onChange={(e) =>
                      void onSave({
                        ...settings,
                        apiKeys: { ...settings.apiKeys, claudeBackup2: e.target.value },
                      })
                    }
                    style={inputStyle}
                  />
                </label>
                <label style={labelStyle}>
                  OpenAI Key (3rd Backup)
                  <input
                    type="password"
                    placeholder="sk-... (3rd reserve)"
                    value={settings.apiKeys.openaiBackup2 ?? ""}
                    onChange={(e) =>
                      void onSave({
                        ...settings,
                        apiKeys: { ...settings.apiKeys, openaiBackup2: e.target.value },
                      })
                    }
                    style={inputStyle}
                  />
                </label>
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
            <button
              style={primaryBtnStyle}
              onClick={() => void window.thirdEye?.askAudio()}
            >
              Process Audio Prompt (⌘⌥A / Ctrl+Alt+A)
            </button>
            <button
              style={secondaryBtnStyle}
              onClick={() => void window.thirdEye?.solveNow()}
            >
              Capture Screen &amp; Solve (⌘⌥↵)
            </button>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, fontSize: 13, color: "#d4d4d8" }}>
            <input
              type="checkbox"
              checked={settings.liveModeEnabled}
              onChange={(e) =>
                void onSave({ ...settings, liveModeEnabled: e.target.checked })
              }
            />
            Enable Local Live Mode (auto screen-diff + voice transcript context)
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 13, color: "#fbbf24" }}>
            <input
              type="checkbox"
              checked={settings.frozen}
              onChange={(e) =>
                void onSave({ ...settings, frozen: e.target.checked })
              }
            />
            Freeze Background Capture (pauses screen-diff &amp; mic to save battery/API; Cmd/Ctrl+Alt+F)
          </label>
          <label style={{ ...labelStyle, marginTop: 12 }}>
            HUD Transparency ({Math.round(settings.hudOpacity * 100)}% opacity)
            <input
              type="range"
              min={0.1}
              max={0.9}
              step={0.05}
              value={settings.hudOpacity}
              onChange={(e) =>
                void onSave({ ...settings, hudOpacity: Number(e.target.value) })
              }
            />
          </label>
          <div
            style={{
              marginTop: 10,
              padding: "8px 10px",
              borderRadius: 8,
              background: "#09090b",
              border: "1px solid #27272a",
              fontSize: 12,
              color: "#34d399",
            }}
          >
            {lastKeyPressed}
          </div>
        </section>

        {/* Friend Mode Sharing */}
        <section style={cardStyle}>
          <div style={cardHeaderStyle}>
            <Users size={17} color="#38bdf8" />
            <span>Friend Mode &amp; Duo Sharing</span>
          </div>
          {hw && hw.screenAccess !== "granted" && (
            <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, background: "rgba(251,191,36,0.12)", color: "#fbbf24", fontSize: 12 }}>
              Screen Recording permission is <strong>{hw.screenAccess}</strong>. Enable <strong>3rdeye</strong> in System Settings → Privacy &amp; Security → Screen Recording so your friend can see your screen.
            </div>
          )}
          <div style={{ marginTop: 10, display: "grid", gap: 10, fontSize: 13 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 12, color: "#a1a1aa" }}>
              <span>Public Tunnel Provider</span>
              <select
                value={settings.tunnelProvider}
                onChange={async (e) => {
                  const nextProvider = e.target.value as AppSettings["tunnelProvider"];
                  await onSave({
                    ...settings,
                    tunnelProvider: nextProvider,
                  });
                  if (friendState.active) {
                    await window.thirdEye?.stopFriendShare();
                    const nextState = await window.thirdEye?.startFriendShare(nextProvider);
                    if (nextState) setFriendState(nextState);
                  }
                }}
                style={{
                  padding: "7px 10px",
                  borderRadius: 8,
                  background: "#18181b",
                  color: "#fafafa",
                  border: "1px solid #27272a",
                  fontSize: 12,
                }}
              >
                <option value="localhost.run">localhost.run (*.lhr.life — Free, No Install)</option>
                <option value="cloudflared">Cloudflare Quick Tunnel (trycloudflare.com + auto-fallback)</option>
                <option value="ngrok">ngrok (Requires ngrok CLI)</option>
                <option value="lan-only">Local Host / Same Wi-Fi Only (LAN URL)</option>
              </select>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#d4d4d8" }}>
              <input
                type="checkbox"
                checked={settings.includeAudioInFriendShare}
                onChange={(e) =>
                  void onSave({
                    ...settings,
                    includeAudioInFriendShare: e.target.checked,
                  })
                }
              />
              Allow friend to optionally listen to host voice audio
            </label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {!friendState.active ? (
                <button
                  style={primaryBtnStyle}
                  onClick={() =>
                    void window.thirdEye
                      ?.startFriendShare(settings.tunnelProvider)
                      .then(setFriendState)
                  }
                >
                  Start Friend Share ({settings.tunnelProvider === "lan-only" ? "Local LAN" : `LAN + ${settings.tunnelProvider}`})
                </button>
              ) : (
                <button
                  style={secondaryBtnStyle}
                  onClick={() =>
                    void window.thirdEye?.stopFriendShare().then(setFriendState)
                  }
                >
                  Stop Sharing
                </button>
              )}
            </div>
            {friendState.lanUrl && (
              <div style={{ fontSize: 12, color: "#d4d4d8", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong>Same Wi-Fi (LAN):</strong> <code>{friendState.lanUrl}</code>
                <button
                  style={secondaryBtnStyle}
                  onClick={() => void navigator.clipboard.writeText(friendState.lanUrl!)}
                >
                  Copy
                </button>
              </div>
            )}
            {friendState.publicUrl ? (
              <div style={{ fontSize: 12, color: "#34d399", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong>Free Public URL:</strong>{" "}
                <code>{friendState.publicUrl}</code>
                <button
                  style={secondaryBtnStyle}
                  onClick={() => void navigator.clipboard.writeText(friendState.publicUrl!)}
                >
                  Copy
                </button>
              </div>
            ) : (
              friendState.active && !friendState.error && (
                <div style={{ fontSize: 12, color: "#a1a1aa" }}>
                  {settings.tunnelProvider === "lan-only"
                    ? "Local Host / Same Wi-Fi mode active (public tunnel disabled)."
                    : `Generating free public URL via ${settings.tunnelProvider}...`}
                </div>
              )
            )}
            {friendState.error && (
              <div style={{ fontSize: 12, color: "#fbbf24" }}>{friendState.error}</div>
            )}
          </div>
        </section>

        {/* Automatic Updates */}
        <section style={cardStyle}>
          <div style={cardHeaderStyle}>
            <Download size={17} color="#10b981" />
            <span>Automatic Updates</span>
          </div>
          <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div style={{ fontSize: 13, color: "#d4d4d8" }}>
              <div>Current version: <strong>v{updateState.currentVersion}</strong></div>
              <div style={{ fontSize: 12, color: "#a1a1aa", marginTop: 2 }}>
                Status: {updateState.status}
                {updateState.availableVersion ? ` (v${updateState.availableVersion})` : ""}
                {typeof updateState.progressPercent === "number" ? ` — ${updateState.progressPercent}%` : ""}
                {updateState.error ? ` — ${updateState.error}` : ""}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                style={secondaryBtnStyle}
                onClick={() => void window.thirdEye?.checkForUpdates()}
              >
                <RefreshCw size={13} style={{ marginRight: 6 }} />
                Check for Updates
              </button>
              {updateState.status === "available" && (
                <button
                  style={primaryBtnStyle}
                  onClick={() => void window.thirdEye?.downloadUpdate()}
                >
                  Download Update
                </button>
              )}
              {updateState.status === "downloaded" && (
                <button
                  style={primaryBtnStyle}
                  onClick={() => void window.thirdEye?.installUpdate()}
                >
                  Restart &amp; Install
                </button>
              )}
            </div>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, fontSize: 13, color: "#d4d4d8" }}>
            <input
              type="checkbox"
              checked={settings.autoUpdate}
              onChange={(e) => void onSave({ ...settings, autoUpdate: e.target.checked })}
            />
            Automatically download updates in the background
          </label>
        </section>
        {/* Zero-Trace Clean Uninstall */}
        <section style={cardStyle}>
          <div style={cardHeaderStyle}>
            <Shield size={17} color="#f87171" />
            <span>Zero-Trace Clean Uninstall</span>
          </div>
          <p style={{ margin: "8px 0 10px", fontSize: 12, color: "#a1a1aa", lineHeight: 1.5 }}>
            Remove 3rdeye, all settings, caches, and downloaded local models in one command without leaving any trace:
          </p>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <code style={{ ...preStyle, flex: 1, margin: 0 }}>
              {hw?.spec.platform === "win32"
                ? "irm https://raw.githubusercontent.com/yakkshit/3rdEYE/main/scripts/uninstall.ps1 | iex"
                : "curl -fsSL https://raw.githubusercontent.com/yakkshit/3rdEYE/main/scripts/uninstall.sh | bash"}
            </code>
            <button
              style={secondaryBtnStyle}
              onClick={() =>
                void navigator.clipboard.writeText(
                  hw?.spec.platform === "win32"
                    ? "irm https://raw.githubusercontent.com/yakkshit/3rdEYE/main/scripts/uninstall.ps1 | iex"
                    : "curl -fsSL https://raw.githubusercontent.com/yakkshit/3rdEYE/main/scripts/uninstall.sh | bash"
                )
              }
            >
              Copy
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: "#111114",
  border: "1px solid #27272a",
  borderRadius: 12,
  padding: 18,
};

const cardHeaderStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  fontWeight: 600,
  fontSize: 15,
};

const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  fontSize: 12,
  color: "#a1a1aa",
};

const inputStyle: React.CSSProperties = {
  background: "#18181b",
  border: "1px solid #27272a",
  borderRadius: 8,
  padding: "8px 10px",
  color: "#f4f4f5",
  fontSize: 13,
};

const primaryBtnStyle: React.CSSProperties = {
  background: "#10b981",
  color: "#09090b",
  border: "none",
  borderRadius: 8,
  padding: "8px 14px",
  fontWeight: 600,
  fontSize: 13,
  cursor: "pointer",
};

const secondaryBtnStyle: React.CSSProperties = {
  background: "#18181b",
  color: "#f4f4f5",
  border: "1px solid #27272a",
  borderRadius: 8,
  padding: "8px 12px",
  fontSize: 13,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
};

const preStyle: React.CSSProperties = {
  background: "#09090b",
  border: "1px solid #27272a",
  borderRadius: 8,
  padding: 10,
  fontSize: 12,
  overflowX: "auto",
};
