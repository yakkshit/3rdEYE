export default async function FriendRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 p-6 text-zinc-100">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3">
          <div>
            <h1 className="text-sm font-semibold">3rdeye Friend Mode Room</h1>
            <p className="text-xs text-zinc-400">Session ID: {id}</p>
          </div>
          <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
            Waiting for WebRTC stream...
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 text-sm text-zinc-500">
            Host screen stream will appear here
          </div>
          <div className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/30 p-4">
            <div className="text-xs font-medium text-zinc-300">
              Send hints or share your screen back to Duo HUD
            </div>
            <p className="mt-4 text-xs text-zinc-500">
              Audio listening is optional and controlled by the host.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
