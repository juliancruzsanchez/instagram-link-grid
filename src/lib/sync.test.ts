import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { runSync } from "./sync";

const ENV = {
  INSTAGRAM_ACCESS_TOKEN: "ig-token",
  INSTAGRAM_USER_ID: "42",
  GRAPH_API_VERSION: "v25.0",
  FIREBASE_PROJECT_ID: "demo-project",
  FIREBASE_CLIENT_EMAIL: "svc@demo.iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({
    type: "pkcs8",
    format: "pem",
  }) as string,
  FIREBASE_STORAGE_BUCKET: "demo.appspot.com",
};

function makeFakeFetch(state: {
  mediaPages: number;
  imageRequests: number;
  patches: Array<{ url: string; body: string }>;
  documents: Array<Record<string, unknown>>;
}) {
  return (async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = String(init?.method ?? "GET");

    if (url.includes("oauth2.googleapis.com/token")) {
      return new Response(
        JSON.stringify({ access_token: "service-token", expires_in: 3600 }),
        { status: 200 },
      );
    }

    if (url.includes("graph.facebook.com")) {
      if (state.mediaPages > 0) {
        state.mediaPages -= 1;
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "media-1",
                media_type: "IMAGE",
                caption: "Hello world",
                permalink: "https://instagram.com/p/media-1",
                thumbnail_url: "https://cdn/thumb.jpg",
                timestamp: "2026-11-20T10:00:00+0000",
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    }

    if (url.includes("firestore.googleapis.com") && method === "GET") {
      return new Response(
        JSON.stringify({ documents: state.documents.map((fields) => ({ name: "posts/media-1", fields })) }),
        { status: 200 },
      );
    }

    if (url.includes("firestore.googleapis.com") && method === "PATCH") {
      state.patches.push({ url, body: String(init?.body ?? "") });
      const parsed = JSON.parse(String(init?.body)) as { fields?: Record<string, unknown> };
      state.documents = [{ ...(state.documents[0] ?? {}), ...(parsed.fields ?? {}) }];
      return new Response("{}", { status: 200 });
    }

    if (url.includes("firebasestorage.googleapis.com")) {
      return new Response("{}", { status: 200 });
    }

    if (url.includes("cdn/thumb.jpg")) {
      state.imageRequests += 1;
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }

    return new Response("{}", { status: 500 });
  }) as unknown as typeof fetch;
}

describe("runSync", () => {
  it("stores the image and writes only the sync-owned fields", async () => {
    const state = { mediaPages: 1, imageRequests: 0, patches: [] as Array<{ url: string; body: string }>, documents: [] as Array<Record<string, unknown>> };
    const fakeFetch = makeFakeFetch(state);

    const result = await runSync(ENV, { fetchImpl: fakeFetch, now: () => new Date("2026-12-02T06:00:00Z") });

    expect(result.fetched).toBe(1);
    expect(result.created).toBe(1);
    expect(result.errors).toEqual([]);
    expect(state.imageRequests).toBe(1);

    expect(state.patches).toHaveLength(1);
    const mask = decodeURIComponent(state.patches[0].url.split("updateMask.fieldPaths=")[1]);
    expect(mask).not.toContain("targetUrl");
    expect(mask).not.toContain("visible");
    expect(mask).not.toContain("order");
    expect(state.patches[0].body).not.toContain("targetUrl");
  });

  it("keeps the owner fields and does not re-download a known image", async () => {
    const state = {
      mediaPages: 1,
      imageRequests: 0,
      patches: [] as Array<{ url: string; body: string }>,
      documents: [
        {
          imageUrl: { stringValue: "https://cdn/existing.jpg" },
          targetUrl: { stringValue: "https://kind365.app" },
          visible: { booleanValue: true },
        },
      ],
    };
    const fakeFetch = makeFakeFetch(state);

    const result = await runSync(ENV, { fetchImpl: fakeFetch, now: () => new Date("2026-12-02T06:00:00Z") });

    expect(result.updated).toBe(1);
    expect(result.created).toBe(0);
    // The image already exists, so it is not fetched again.
    expect(state.imageRequests).toBe(0);

    // The owner-owned values must survive the sync untouched.
    expect(state.documents[0].targetUrl).toEqual({ stringValue: "https://kind365.app" });
    expect(state.documents[0].visible).toEqual({ booleanValue: true });
  });

  it("skips a post whose image cannot be downloaded without failing the sync", async () => {
    const state = { mediaPages: 1, imageRequests: 0, patches: [] as Array<{ url: string; body: string }>, documents: [] as Array<Record<string, unknown>> };
    const fakeFetch = (async (input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "t", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes("graph.facebook.com")) {
        return new Response(
          JSON.stringify({
            data: [
              { id: "media-1", media_type: "IMAGE", thumbnail_url: "https://cdn/thumb.jpg" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("firestore.googleapis.com")) {
        if (String(init?.method) === "GET") {
          return new Response(JSON.stringify({ documents: [] }), { status: 200 });
        }
        return new Response("{}", { status: 200 });
      }
      if (url.includes("cdn/thumb.jpg")) {
        return new Response("nope", { status: 500 });
      }
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;

    const result = await runSync(ENV, { fetchImpl: fakeFetch, now: () => new Date("2026-12-02T06:00:00Z") });

    expect(result.skipped).toBe(1);
    expect(result.created).toBe(0);
    expect(result.errors[0]).toMatch(/image/i);
  });
});