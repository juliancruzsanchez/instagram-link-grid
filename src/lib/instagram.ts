/** Instagram Graph API client: media listing and tile-image resolution. */

export type MediaType =
  | "IMAGE"
  | "VIDEO"
  | "REELS"
  | "CAROUSEL_ALBUM"
  | "STORY";

export interface GraphMedia {
  id: string;
  caption?: string;
  media_type?: MediaType;
  media_url?: string;
  permalink?: string;
  thumbnail_url?: string;
  timestamp?: string;
  children?: { data?: Array<{ media_url?: string; media_type?: MediaType }> };
}

export interface MediaPage {
  data?: GraphMedia[];
  paging?: { cursors?: { after?: string; before?: string }; next?: string };
}

export const MEDIA_FIELDS = [
  "id",
  "caption",
  "media_type",
  "media_url",
  "permalink",
  "thumbnail_url",
  "timestamp",
  "children{media_url,media_type,thumbnail_url}",
].join(",");

function isUsableImage(url: string | undefined | null): url is string {
  if (!url) return false;
  // A video's media_url is the .mp4 file; it is not an image.
  if (/\.mp4(\?|$)/i.test(url)) return false;
  return /^https?:\/\//i.test(url);
}

/**
 * Picks the image used as the tile.
 * Instagram's thumbnail_url is already a square crop, so the grid stays uniform
 * without any server-side resizing.
 */
export function resolveTileImage(media: GraphMedia): string | null {
  const child = media.children?.data?.[0]?.media_url;
  const candidates: Array<string | undefined | null> =
    media.media_type === "IMAGE"
      ? [media.thumbnail_url, media.media_url, child]
      : [media.thumbnail_url, child];

  for (const candidate of candidates) {
    if (isUsableImage(candidate)) return candidate;
  }
  return null;
}

/** Stories expire and are not grid material. */
export function isGridEligible(media: GraphMedia): boolean {
  return media.media_type !== "STORY" && Boolean(media.id);
}

export interface InstagramClientOptions {
  accessToken: string;
  userId: string;
  graphVersion?: string;
  fetchImpl?: typeof fetch;
}

export class InstagramApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "InstagramApiError";
  }
}

/** Lists every media item for the account, following pagination cursors. */
export async function fetchAllMedia(
  options: InstagramClientOptions,
): Promise<GraphMedia[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const version = options.graphVersion ?? "v25.0";
  const items: GraphMedia[] = [];
  let after: string | undefined;

  do {
    const url = new URL("https://graph.facebook.com/" + version + "/" + options.userId + "/media");
    url.searchParams.set("fields", MEDIA_FIELDS);
    url.searchParams.set("limit", "100");
    url.searchParams.set("access_token", options.accessToken);
    if (after) url.searchParams.set("after", after);

    const response = await fetchImpl(url.toString());
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new InstagramApiError(
        "Instagram Graph API responded " + response.status + ": " + body.slice(0, 300),
        response.status,
      );
    }

    const page = (await response.json()) as MediaPage;
    items.push(...(page.data ?? []));
    after = page.paging?.cursors?.after;
  } while (after);

  return items;
}