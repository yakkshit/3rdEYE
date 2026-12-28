import { describe, expect, it } from "bun:test";
import { FriendShareServer } from "./friendServer";

describe("FriendShareServer", () => {
  it("serves tokenized viewer, relays notes and friend frames, and stops cleanly", async () => {
    const notes: string[] = [];
    const frames: string[] = [];
    const server = new FriendShareServer(
      async () => Buffer.from("jpeg-bytes").toString("base64"),
      (m) => notes.push(m.note),
      (img) => frames.push(img),
      () => {}
    );

    const state = await server.start("lan-only");
    expect(state.active).toBe(true);
    expect(state.lanUrl).toContain("token=");

    const htmlRes = await fetch(state.lanUrl!);
    expect(htmlRes.status).toBe(200);
    expect(await htmlRes.text()).toContain("Share My Screen to Duo HUD");

    const baseUrl = state.lanUrl!.split("/?")[0]!;
    const token = state.token!;

    const noteRes = await fetch(`${baseUrl}/note?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: "Use a Set for O(n)" }),
    });
    expect(noteRes.status).toBe(200);
    expect(notes).toEqual(["Use a Set for O(n)"]);

    const frameRes = await fetch(`${baseUrl}/friend-frame?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: "ZmFrZS1qcGVn", clientId: "tab-1" }),
    });
    expect(frameRes.status).toBe(200);
    expect(frames).toEqual(["ZmFrZS1qcGVn"]);

    // Second tab trying to share simultaneously is rejected (409) so only 1 screen is shown
    const conflictShare = await fetch(`${baseUrl}/friend-frame?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: "b3RoZXI=", clientId: "tab-2" }),
    });
    expect(conflictShare.status).toBe(409);
    expect(frames).toEqual(["ZmFrZS1qcGVn"]);

    // Releasing tab-1 allows tab-2 to take over cleanly
    await fetch(`${baseUrl}/release-share?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: "tab-1" }),
    });
    const takeoverShare = await fetch(`${baseUrl}/friend-frame?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: "b3RoZXI=", clientId: "tab-2" }),
    });
    expect(takeoverShare.status).toBe(200);

    // Claiming viewer on tab-2 supersedes tab-1 frame polling
    await fetch(`${baseUrl}/claim-viewer?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: "tab-2" }),
    });
    const staleViewer = await fetch(`${baseUrl}/frame.jpg?token=${token}&clientId=tab-1`);
    expect(staleViewer.status).toBe(409);
    const activeViewer = await fetch(`${baseUrl}/frame.jpg?token=${token}&clientId=tab-2`);
    expect(activeViewer.status).toBe(200);

    const unauth = await fetch(`${baseUrl}/frame.jpg?token=wrong`);
    expect(unauth.status).toBe(401);

    const stopped = server.stop(true);
    expect(stopped.active).toBe(false);
  });
});
