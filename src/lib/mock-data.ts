/**
 * Fixture posts used when no Firebase project is configured, so the grid and
 * the admin panel can be developed and reviewed locally.
 */
import type { Post } from "./posts";

function gradientSvg(id: string, a: string, b: string): string {
  const svg =
    "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"600\" height=\"600\">" +
    "<defs><linearGradient id=\"g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\">" +
    "<stop offset=\"0%\" stop-color=\"" + a + "\"/><stop offset=\"100%\" stop-color=\"" + b + "\"/>" +
    "</linearGradient></defs><rect width=\"600\" height=\"600\" fill=\"url(#g)\"/>" +
    "<text x=\"300\" y=\"310\" font-family=\"Helvetica,Arial\" font-size=\"42\" fill=\"rgba(255,255,255,.85)\" text-anchor=\"middle\">" +
    id +
    "</text></svg>";
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

export const MOCK_POSTS: Post[] = [
  {
    igMediaId: "mock-1",
    caption: "Sunday service was full today",
    mediaType: "IMAGE",
    permalink: "https://instagram.com/p/mock-1",
    imageUrl: gradientSvg("01", "#f9a8d4", "#818cf8"),
    targetUrl: "https://kind365.app/download",
    visible: true,
    order: 1,
    publishedAt: "2026-11-28T10:00:00.000Z",
    syncedAt: "2026-12-02T06:00:00.000Z",
  },
  {
    igMediaId: "mock-2",
    caption: "New Parents Class starts January 8",
    mediaType: "IMAGE",
    permalink: "https://instagram.com/p/mock-2",
    imageUrl: gradientSvg("02", "#fbbf24", "#f97316"),
    targetUrl: "https://kids-mode.org/parents",
    visible: true,
    order: 2,
    publishedAt: "2026-11-24T10:00:00.000Z",
    syncedAt: "2026-12-02T06:00:00.000Z",
  },
  {
    igMediaId: "mock-3",
    caption: "Shop our winter collection",
    mediaType: "CAROUSEL_ALBUM",
    permalink: "https://instagram.com/p/mock-3",
    imageUrl: gradientSvg("03", "#34d399", "#0ea5e9"),
    targetUrl: "",
    visible: true,
    order: 3,
    publishedAt: "2026-11-20T10:00:00.000Z",
    syncedAt: "2026-12-02T06:00:00.000Z",
  },
  {
    igMediaId: "mock-4",
    caption: "Kids Mode is now free",
    mediaType: "IMAGE",
    permalink: "https://instagram.com/p/mock-4",
    imageUrl: gradientSvg("04", "#a78bfa", "#ec4899"),
    targetUrl: "https://kind365.app/kids-mode",
    visible: true,
    order: 4,
    publishedAt: "2026-11-18T10:00:00.000Z",
    syncedAt: "2026-12-02T06:00:00.000Z",
  },
  {
    igMediaId: "mock-5",
    caption: "Subscribe for weekly notes",
    mediaType: "VIDEO",
    permalink: "https://instagram.com/p/mock-5",
    imageUrl: gradientSvg("05", "#22d3ee", "#4f46e5"),
    targetUrl: "https://newsletter.io/kind365",
    visible: true,
    order: 5,
    publishedAt: "2026-11-12T10:00:00.000Z",
    syncedAt: "2026-12-02T06:00:00.000Z",
  },
  {
    igMediaId: "mock-6",
    caption: "Volunteer this weekend",
    mediaType: "IMAGE",
    permalink: "https://instagram.com/p/mock-6",
    imageUrl: gradientSvg("06", "#94a3b8", "#64748b"),
    targetUrl: "https://kind365.app/volunteer",
    visible: false,
    order: 6,
    publishedAt: "2026-11-10T10:00:00.000Z",
    syncedAt: "2026-12-02T06:00:00.000Z",
  },
];