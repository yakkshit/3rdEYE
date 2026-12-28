import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-100"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to 3rdeye
      </Link>
      <h1 className="mt-6 text-3xl font-bold tracking-tight">Documentation</h1>
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-300">
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
          <h2 className="text-base font-semibold text-zinc-100">How Capture Protection Works</h2>
          <p className="mt-2 text-zinc-400">
            3rdeye applies OS-level window capture exclusion (<code>NSWindow.sharingType = .none</code> on macOS and <code>WDA_EXCLUDEFROMCAPTURE</code> on Windows). Screen-sharing apps that respect OS capture flags will not render the HUD.
          </p>
        </section>
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
          <h2 className="text-base font-semibold text-zinc-100">Automatic Updates</h2>
          <p className="mt-2 text-zinc-400">
            Every release published to GitHub Releases includes updater metadata so you can check, download, and restart to install updates directly inside Settings.
          </p>
        </section>
      </div>
    </div>
  );
}
