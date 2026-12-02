import { describe, expect, it } from "vitest";
import { fetchAllMedia, isGridEligible, resolveTileImage } from "./instagram";

describe("resolveTileImage", () => {
  it("prefers the square thumbnail for an image post", () => {
    expect(
      resolveTileImage({
        id: "1",
        media_type: "IMAGE",
        thumbnail_url: "https://cdn/thumb.jpg",
        media_url: "https://cdn/full.jpg",
      }),
    ).toBe("https://cdn/thumb.jpg");
  });

  it("falls back to the full image when there is no thumbnail", () => {
    expect(
      resolveTileImage({ id: "1", media_type: "IMAGE", media_url: "https://cdn/full.jpg" }),
    ).toBe("https://cdn/full.jpg");
  });

  it("never uses a video file as the tile image", () => {
    expect(
      resolveTileImage({ id: "1", media_type: "VIDEO", media_url: "https://cdn/clip.mp4" }),
    ).toBeNull();
  });

  it("uses the thumbnail for a reel", () => {
    expect(
      resolveTileImage({
        id: "1",
        media_type: "REELS",
        thumbnail_url: "https://cdn/reel.jpg",
        media_url: "https://cdn/reel.mp4",
      }),
    ).toBe("https://cdn/reel.jpg");
  });

  it("uses the first slide of a carousel when there is no thumbnail", () => {
    expect(
      resolveTileImage({
        id: "1",
        media_type: "CAROUSEL_ALBUM",
        children: { data: [{ media_url: "https://cdn/slide1.jpg" }] },
      }),
    ).toBe("https://cdn/slide1.jpg");
  });

  it("returns null when no image is available", () => {
    expect(resolveTileImage({ id: "1", media_type: "VIDEO" })).toBeNull();
  });
});

describe("isGridEligible", () => {
  it("excludes stories", () => {
    expect(isGridEligible({ id: "1", media_type: "STORY" })).toBe(false);
  });

  it("includes images", () => {
    expect(isGridEligible({ id: "1", media_type: "IMAGE" })).toBe(true);
  });
});

describe("fetchAllMedia", () => {
  it("follows the pagination cursor", async () => {
    const calls: string[] = [];
    const fakeFetch = (async (input: string) => {
      calls.push(input);
      const body = calls.length === 1
        ? {
            data: [{ id: "1", media_type: "IMAGE" }],
            paging: { cursors: { after: "CURSOR" } },
          }
        : { data: [{ id: "2", media_type: "IMAGE" }] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const media = await fetchAllMedia({
      accessToken: "token",
      userId: "42",
      fetchImpl: fakeFetch,
    });

    expect(media.map((item) => item.id)).toEqual(["1", "2"]);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain("after=CURSOR");
  });

  it("throws with the status when the API fails", async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ error: { message: "bad token" } }), { status: 401 })) as unknown as typeof fetch;

    await expect(
      fetchAllMedia({ accessToken: "token", userId: "42", fetchImpl: fakeFetch }),
    ).rejects.toThrow(/401/);
  });
});