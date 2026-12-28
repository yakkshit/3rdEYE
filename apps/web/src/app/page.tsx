import Link from "next/link";
import {
  BRAND,
  HUD_SHORTCUT_LEGEND,
} from "@3rdeye/shared";
import {
  Cpu,
  Download,
  Eye,
  Github,
  Keyboard,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <div className="relative overflow-x-hidden">
      {/* Subtle radial glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.14),transparent_65%)]"
      />

      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-900/80 bg-zinc-950/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900">
              <Eye className="h-4 w-4 text-emerald-400" />
            </span>
            <span>{BRAND.name}</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-zinc-400 md:flex">
            <a href="#modes" className="hover:text-zinc-100 transition-colors">
              Modes
            </a>
            <a href="#shortcuts" className="hover:text-zinc-100 transition-colors">
              Shortcuts
            </a>
            <Link href="/docs" className="hover:text-zinc-100 transition-colors">
              Docs
            </Link>
            <a
              href={BRAND.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-zinc-100 transition-colors"
            >
              <Github className="h-4 w-4" />
              GitHub
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <a href={BRAND.releasesUrl} target="_blank" rel="noreferrer">
              <Button size="sm">
                <Download className="h-3.5 w-3.5" />
                Download
              </Button>
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-16 sm:px-6 sm:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <Badge className="mb-6">
            <ShieldCheck className="h-3.5 w-3.5" />
            MIT Open Source • macOS &amp; Windows
          </Badge>

          <h1 className="text-balance text-4xl font-bold tracking-tight text-zinc-50 sm:text-6xl">
            Your second pair of eyes,{" "}
            <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-sky-300 bg-clip-text text-transparent">
              invisible to screen shares.
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-relaxed text-zinc-400 sm:text-lg">
            3rdeye renders a transparent, click-through HUD using OS capture protection.
            Run local Ollama + Whisper like a free offline Gemini Live, or bring a friend
            into Duo Mode over local Wi-Fi or a private tunnel.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <a href={BRAND.releasesUrl} target="_blank" rel="noreferrer">
              <Button size="lg">
                <Download className="h-4 w-4" />
                Download .pkg / .dmg (macOS)
              </Button>
            </a>
            <a href={BRAND.releasesUrl} target="_blank" rel="noreferrer">
              <Button size="lg" variant="outline">
                <Download className="h-4 w-4" />
                Download .exe (Windows)
              </Button>
            </a>
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            Includes native macOS .pkg &amp; Windows .exe wizards, auto-updates, and zero-trace uninstall.
          </p>
          <p className="mt-2 text-xs text-emerald-400/90">
            Built on{" "}
            <span className="font-semibold text-emerald-300">TypeHuman (.th)</span>{" "}
            orchestration &amp; Rust-ready local inference (mistral.rs / Ollama).
          </p>
        </div>

        {/* Live Duo HUD Mockup */}
        <section className="mt-16 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3 shadow-2xl sm:p-6">
          <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            {/* Underlying shared desktop */}
            <div className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>What the call sees (Your real screen)</span>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-emerald-400">
                  HUD Excluded via OS Capture Protection
                </span>
              </div>
              <pre className="my-6 overflow-x-auto font-mono text-xs leading-6 text-zinc-300 sm:text-sm">
{`function twoSum(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need)!, i];
    seen.set(nums[i], i);
  }
  return [];
}`}
              </pre>
              <div className="text-xs text-zinc-500">
                Mouse clicks pass straight through the HUD to your editor.
              </div>
            </div>

            {/* Right-side Duo HUD */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-emerald-500/30 bg-zinc-950/90 backdrop-blur">
              <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2.5 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-zinc-100">
                  <Eye className="h-3.5 w-3.5 text-emerald-400" />
                  3rdeye • Duo Mode
                </span>
                <span className="text-emerald-400">Live Context</span>
              </div>

              <div className="border-b border-zinc-800 p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-sky-400">
                  <Users className="h-3.5 w-3.5" />
                  Friend&apos;s View Area
                </div>
                <div className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-400">
                  Connected via LAN / cloudflared. Your friend sees your screen cleanly and
                  can push notes or their view here.
                </div>
              </div>

              <div className="flex-1 p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Responses (Auto Mode)
                </div>
                <p className="text-xs leading-relaxed text-zinc-300">
                  Use a hash map for <span className="font-mono text-zinc-100">O(n)</span>{" "}
                  time and <span className="font-mono text-zinc-100">O(n)</span> space.
                  Watch out for duplicate indices—check before inserting into the map.
                </p>
              </div>

              <div className="border-t border-zinc-800 bg-zinc-900/80 px-3 py-2 text-[10px] text-zinc-400">
                ⌃⌥↑↓ Scroll • ⌃⌥⇧Arrows Move • ⌘⌥H Hide • ⌃⌥M Mode
              </div>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section id="modes" className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            icon={<Radio className="h-5 w-5 text-emerald-400" />}
            title="Interview Mode (Local Live)"
            description="Smart screen-diff watcher + local Whisper VAD builds rolling context automatically, surfacing answers without burning CPU."
          />
          <FeatureCard
            icon={<Users className="h-5 w-5 text-sky-400" />}
            title="Friend & Duo Mode"
            description="Share your screen over local Wi-Fi or a quick cloudflared tunnel with optional audio, and view your friend + AI in a split HUD."
          />
          <FeatureCard
            icon={<Cpu className="h-5 w-5 text-violet-400" />}
            title="Auto Mode & Ollama Setup"
            description="Scans your RAM/GPU during onboarding to install the right Ollama models, or routes across Gemini, Claude, and Codex with fallback."
          />
        </section>

        {/* Conflict-Free Shortcuts */}
        <section id="shortcuts" className="mt-20 rounded-2xl border border-zinc-800 bg-zinc-900/30 p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-5 w-5 text-emerald-400" />
            <h2 className="text-xl font-semibold">Keyboard-Only, Conflict-Free Controls</h2>
          </div>
          <p className="mt-2 text-sm text-zinc-400">
            Designed around <code className="text-zinc-200">Ctrl + Option</code> (Mac) and{" "}
            <code className="text-zinc-200">Ctrl + Alt</code> (Windows) so Chrome navigation and
            text-editor word jumps never clash.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {HUD_SHORTCUT_LEGEND.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm"
              >
                <span className="text-zinc-300">{item.label}</span>
                <span className="font-mono text-xs text-emerald-300">
                  {item.displayMac} / {item.displayWin}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-6 transition-colors hover:border-zinc-700">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-zinc-100">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">{description}</p>
    </div>
  );
}
