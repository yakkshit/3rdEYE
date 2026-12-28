import React from "react";

/**
 * Lightweight, zero-dependency Markdown renderer for the transparent HUD.
 * Renders fenced code blocks, headings, bullet lists, inline code, and bold text.
 */
export function MarkdownView({ content }: { content: string }) {
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, lineHeight: 1.55 }}>
      {blocks.map((block, idx) => {
        if (block.startsWith("```") && block.endsWith("```")) {
          const lines = block.slice(3, -3).split("\n");
          const lang = lines[0]?.trim() ?? "";
          const code = (lang && !lang.includes(" ") ? lines.slice(1) : lines).join("\n").trim();
          return (
            <div
              key={idx}
              style={{
                borderRadius: 8,
                background: "rgba(0, 0, 0, 0.55)",
                border: "1px solid rgba(255, 255, 255, 0.14)",
                overflow: "hidden",
              }}
            >
              {lang && (
                <div
                  style={{
                    padding: "3px 10px",
                    fontSize: 10,
                    color: "#34d399",
                    borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  {lang}
                </div>
              )}
              <pre
                style={{
                  margin: 0,
                  padding: "8px 10px",
                  overflowX: "auto",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  fontSize: 12,
                  color: "#f4f4f5",
                }}
              >
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        const lines = block.split("\n");
        return (
          <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {lines.map((line, lineIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;

              if (trimmed.startsWith("### ")) {
                return (
                  <h4 key={lineIdx} style={{ margin: "4px 0 0", fontSize: 13, fontWeight: 700, color: "#34d399" }}>
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
                const text = trimmed.replace(/^#+\s*/, "");
                return (
                  <h3 key={lineIdx} style={{ margin: "6px 0 2px", fontSize: 14, fontWeight: 700, color: "#f4f4f5" }}>
                    {renderInline(text)}
                  </h3>
                );
              }
              if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
                return (
                  <div key={lineIdx} style={{ display: "flex", gap: 6, paddingLeft: 4 }}>
                    <span style={{ color: "#34d399" }}>•</span>
                    <span>{renderInline(trimmed.slice(2))}</span>
                  </div>
                );
              }
              return <p key={lineIdx} style={{ margin: 0 }}>{renderInline(trimmed)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          style={{
            background: "rgba(255, 255, 255, 0.14)",
            padding: "1px 5px",
            borderRadius: 4,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 12,
            color: "#6ee7b7",
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} style={{ color: "#ffffff", fontWeight: 600 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}
