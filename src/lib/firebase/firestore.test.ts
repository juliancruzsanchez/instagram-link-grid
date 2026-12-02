import { describe, expect, it } from "vitest";
import { upsertSyncFields, updateOwnerFields } from "./firestore";

interface Captured {
  url: string;
  body: string;
}

function captureFetch(captured: Captured[]) {
  return (async (input: string, init?: RequestInit) => {
    captured.push({ url: String(input), body: String(init?.body ?? "") });
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
}

describe("upsertSyncFields", () => {
  it("writes only the sync-owned fields", async () => {
    const captured: Captured[] = [];
    await upsertSyncFields(
      "demo-project",
      "token",
      "media-1",
      {
        caption: "Hello",
        mediaType: "IMAGE",
        permalink: "https://instagram.com/p/media-1",
        imageUrl: "https://cdn/image.jpg",
        publishedAt: "2026-12-01T00:00:00.000Z",
        syncedAt: "2026-12-02T00:00:00.000Z",
      },
      captureFetch(captured),
    );

    expect(captured).toHaveLength(1);
    const request = captured[0];

    const mask = decodeURIComponent(request.url.split("updateMask.fieldPaths=")[1]);
    expect(mask.split(",").sort()).toEqual([
      "caption",
      "imageUrl",
      "mediaType",
      "permalink",
      "publishedAt",
      "syncedAt",
    ]);

    // The owner-owned fields must not appear in the write at all.
    expect(request.body).not.toContain("targetUrl");
    expect(request.body).not.toContain("visible");
    expect(request.body).not.toContain("order");
  });

  it("uses PATCH so a missing document is created", async () => {
    const captured: Captured[] = [];
    const fakeFetch = (async (input: string, init?: RequestInit) => {
      captured.push({ url: String(input), body: String(init?.body ?? "") });
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;

    let method = "";
    const spy = (async (input: string, init?: RequestInit) => {
      method = String(init?.method ?? "GET");
      return fakeFetch(input, init);
    }) as unknown as typeof fetch;

    await upsertSyncFields("demo-project", "token", "media-1", { caption: "Hi" }, spy);
    expect(method).toBe("PATCH");
  });
});

describe("updateOwnerFields", () => {
  it("writes only the owner-owned fields", async () => {
    const captured: Captured[] = [];
    await updateOwnerFields(
      "demo-project",
      "token",
      "media-1",
      { targetUrl: "https://kind365.app", visible: false, order: 3 },
      captureFetch(captured),
    );

    const request = captured[0];
    const mask = decodeURIComponent(request.url.split("updateMask.fieldPaths=")[1]);
    expect(mask.split(",").sort()).toEqual(["order", "targetUrl", "visible"]);
    expect(request.body).not.toContain("caption");
    expect(request.body).not.toContain("imageUrl");
  });

  it("does nothing when no owner field is supplied", async () => {
    const captured: Captured[] = [];
    await updateOwnerFields("demo-project", "token", "media-1", {}, captureFetch(captured));
    expect(captured).toHaveLength(0);
  });
});