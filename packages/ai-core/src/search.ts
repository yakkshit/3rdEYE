export interface WebSearchResult {
  provider: "tavily" | "firecrawl" | "duckduckgo";
  summary: string;
}

/**
 * Fast, bounded web search grounding (Tavily -> Firecrawl v2 -> DuckDuckGo zero-key fallback)
 * to prevent hallucinations on recent APIs, benchmarks, system design, or factual questions.
 */
export async function searchWebForContext(
  query: string,
  opts: {
    tavilyKey?: string;
    firecrawlKey?: string;
    timeoutMs?: number;
  } = {}
): Promise<WebSearchResult | null> {
  const cleanQuery = query.replace(/\s+/g, " ").trim().slice(0, 320);
  if (cleanQuery.length < 6) return null;
  const timeoutMs = opts.timeoutMs ?? 2800;

  if (opts.tavilyKey?.trim()) {
    const res = await tryTavily(cleanQuery, opts.tavilyKey.trim(), timeoutMs);
    if (res) return res;
  }

  if (opts.firecrawlKey?.trim()) {
    const res = await tryFirecrawl(cleanQuery, opts.firecrawlKey.trim(), timeoutMs);
    if (res) return res;
  }

  return tryDuckDuckGo(cleanQuery, timeoutMs);
}

async function tryTavily(
  query: string,
  apiKey: string,
  timeoutMs: number
): Promise<WebSearchResult | null> {
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        query,
        search_depth: "basic",
        max_results: 3,
        include_answer: true,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      answer?: string;
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    const lines: string[] = [];
    if (data.answer?.trim()) {
      lines.push(`Answer: ${data.answer.trim().slice(0, 420)}`);
    }
    for (const r of (data.results ?? []).slice(0, 3)) {
      if (r.content?.trim()) {
        lines.push(`- ${r.title ?? "Source"}: ${r.content.trim().slice(0, 180)} (${r.url ?? ""})`);
      }
    }
    const summary = lines.join("\n").slice(0, 950);
    return summary ? { provider: "tavily", summary } : null;
  } catch {
    return null;
  }
}

async function tryFirecrawl(
  query: string,
  apiKey: string,
  timeoutMs: number
): Promise<WebSearchResult | null> {
  try {
    const res = await fetch("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        query,
        limit: 3,
        sources: [{ type: "web" }],
        highlights: true,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      data?: {
        web?: Array<{
          title?: string;
          url?: string;
          description?: string;
          markdown?: string;
        }>;
      };
    };
    const lines: string[] = [];
    for (const r of (data.data?.web ?? []).slice(0, 3)) {
      const snippet = (r.description ?? r.markdown ?? "").trim().slice(0, 220);
      if (snippet) {
        lines.push(`- ${r.title ?? "Source"}: ${snippet} (${r.url ?? ""})`);
      }
    }
    const summary = lines.join("\n").slice(0, 950);
    return summary ? { provider: "firecrawl", summary } : null;
  } catch {
    return null;
  }
}

async function tryDuckDuckGo(
  query: string,
  timeoutMs: number
): Promise<WebSearchResult | null> {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{ Text?: string }>;
    };
    const lines: string[] = [];
    if (data.AbstractText?.trim()) {
      lines.push(`${data.AbstractText.trim().slice(0, 450)} (${data.AbstractURL ?? ""})`);
    }
    for (const t of (data.RelatedTopics ?? []).slice(0, 2)) {
      if (t.Text?.trim()) {
        lines.push(`- ${t.Text.trim().slice(0, 180)}`);
      }
    }
    const summary = lines.join("\n").slice(0, 900);
    return summary ? { provider: "duckduckgo", summary } : null;
  } catch {
    return null;
  }
}
