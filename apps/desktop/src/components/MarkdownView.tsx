import React from "react";

/**
 * Lightweight, zero-dependency Markdown renderer for the transparent HUD.
 * Renders fenced code blocks (including streaming/unclosed blocks), tables,
 * headings (h1-h4), ordered/unordered lists, blockquotes, horizontal rules,
 * inline code, bold, italic, and links.
 */
export function MarkdownView({ content }: { content: string }) {
  const segments = splitCodeBlocks(content);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, lineHeight: 1.55 }}>
      {segments.map((seg, idx) => {
        if (seg.type === "code") {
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
              {seg.lang && (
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
                  {seg.lang}
                </div>
              )}
              <pre
                className="hud-scroll-x"
                style={{
                  margin: 0,
                  padding: "8px 10px",
                  overflowX: "auto",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  fontSize: 12,
                  color: "#f4f4f5",
                }}
              >
                <code>{seg.content}</code>
              </pre>
            </div>
          );
        }

        return <MarkdownTextBlocks key={idx} text={seg.content} />;
      })}
    </div>
  );
}

type Segment =
  | { type: "text"; content: string }
  | { type: "code"; lang: string; content: string };

function splitCodeBlocks(input: string): Segment[] {
  const segments: Segment[] = [];
  const lines = input.split("\n");
  let inCode = false;
  let lang = "";
  let buf: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      if (!inCode) {
        if (buf.length > 0) {
          segments.push({ type: "text", content: buf.join("\n") });
          buf = [];
        }
        inCode = true;
        lang = trimmed.slice(3).trim();
      } else {
        segments.push({ type: "code", lang, content: buf.join("\n") });
        buf = [];
        inCode = false;
        lang = "";
      }
      continue;
    }
    buf.push(line);
  }

  if (buf.length > 0) {
    segments.push(
      inCode
        ? { type: "code", lang, content: buf.join("\n") }
        : { type: "text", content: buf.join("\n") }
    );
  }

  return segments;
}

function isTableSeparator(line: string): boolean {
  const t = line.trim();
  return t.includes("|") && /^\|?[\s:|-]+\|?$/.test(t) && t.includes("-");
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function MarkdownTextBlocks({ text }: { text: string }) {
  const lines = text.split("\n");
  const nodes: React.ReactNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? "";
    const trimmed = raw.trim();
    if (!trimmed) continue;

    // Markdown Table: header line with | followed by separator line |---|
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? "")) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").trim().includes("|")) {
        rows.push(parseTableRow(lines[i] ?? ""));
        i++;
      }
      i--; // step back for outer loop

      nodes.push(
        <div
          key={`tbl-${i}`}
          className="hud-scroll-x"
          style={{
            overflowX: "auto",
            borderRadius: 8,
            border: "1px solid rgba(255, 255, 255, 0.14)",
            background: "rgba(0, 0, 0, 0.4)",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: "rgba(16, 185, 129, 0.14)" }}>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    style={{
                      textAlign: "left",
                      padding: "6px 8px",
                      borderBottom: "1px solid rgba(255, 255, 255, 0.14)",
                      color: "#6ee7b7",
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr
                  key={ri}
                  style={{
                    borderBottom:
                      ri < rows.length - 1 ? "1px solid rgba(255, 255, 255, 0.08)" : undefined,
                  }}
                >
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      style={{
                        padding: "5px 8px",
                        color: "#e4e4e7",
                        verticalAlign: "top",
                      }}
                    >
                      {renderInline(row[ci] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      nodes.push(
        <hr
          key={`hr-${i}`}
          style={{
            border: "none",
            borderTop: "1px solid rgba(255, 255, 255, 0.14)",
            margin: "4px 0",
          }}
        />
      );
      continue;
    }

    if (trimmed.startsWith("#### ")) {
      nodes.push(
        <h5 key={`h4-${i}`} style={{ margin: "4px 0 0", fontSize: 12.5, fontWeight: 700, color: "#6ee7b7" }}>
          {renderInline(trimmed.slice(5))}
        </h5>
      );
      continue;
    }
    if (trimmed.startsWith("### ")) {
      nodes.push(
        <h4 key={`h3-${i}`} style={{ margin: "4px 0 0", fontSize: 13, fontWeight: 700, color: "#34d399" }}>
          {renderInline(trimmed.slice(4))}
        </h4>
      );
      continue;
    }
    if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
      const heading = trimmed.replace(/^#+\s*/, "");
      nodes.push(
        <h3 key={`h-${i}`} style={{ margin: "6px 0 2px", fontSize: 14, fontWeight: 700, color: "#f4f4f5" }}>
          {renderInline(heading)}
        </h3>
      );
      continue;
    }

    if (trimmed.startsWith("> ")) {
      nodes.push(
        <blockquote
          key={`bq-${i}`}
          style={{
            margin: 0,
            padding: "4px 10px",
            borderLeft: "2px solid #34d399",
            background: "rgba(16, 185, 129, 0.08)",
            borderRadius: "0 6px 6px 0",
            color: "#d4d4d8",
          }}
        >
          {renderInline(trimmed.slice(2))}
        </blockquote>
      );
      continue;
    }

    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      nodes.push(
        <div key={`ul-${i}`} style={{ display: "flex", gap: 6, paddingLeft: 4 }}>
          <span style={{ color: "#34d399" }}>•</span>
          <span>{renderInline(trimmed.slice(2))}</span>
        </div>
      );
      continue;
    }

    const olMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (olMatch) {
      nodes.push(
        <div key={`ol-${i}`} style={{ display: "flex", gap: 6, paddingLeft: 4 }}>
          <span style={{ color: "#34d399", fontWeight: 600 }}>{olMatch[1]}.</span>
          <span>{renderInline(olMatch[2] ?? "")}</span>
        </div>
      );
      continue;
    }

    nodes.push(
      <p key={`p-${i}`} style={{ margin: 0 }}>
        {renderInline(trimmed)}
      </p>
    );
  }

  return <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>{nodes}</div>;
}

function formatLatexMath(expr: string): string {
  return expr
    .replace(/\\log/g, "log")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\rightarrow|\\to/g, "→")
    .replace(/\\approx/g, "≈")
    .replace(/\\infty/g, "∞")
    .replace(/\\([a-zA-Z]+)/g, "$1")
    .trim();
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(
    /(`[^`]+`|\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g
  );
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
    if (
      (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) ||
      (part.startsWith("$") && part.endsWith("$") && part.length > 2)
    ) {
      const inner = part.startsWith("$$") ? part.slice(2, -2) : part.slice(1, -1);
      return (
        <code
          key={i}
          style={{
            background: "rgba(16, 185, 129, 0.14)",
            padding: "1px 5px",
            borderRadius: 4,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 12,
            color: "#a7f3d0",
          }}
        >
          {formatLatexMath(inner)}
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
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={i} style={{ color: "#e4e4e7", fontStyle: "italic" }}>
          {part.slice(1, -1)}
        </em>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <span key={i} style={{ color: "#38bdf8", textDecoration: "underline" }}>
          {linkMatch[1]}
        </span>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}
