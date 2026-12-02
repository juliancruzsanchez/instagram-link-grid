/** The single sync code path, used by both the Cron Trigger and the Sync button. */
import { fetchAllMedia, isGridEligible, resolveTileImage } from "./instagram";
import type { GraphMedia } from "./instagram";
import { listPosts, upsertSyncFields } from "./firebase/firestore";
import { getAccessToken, serviceAccountFromEnv } from "./firebase/token";
import { publicImageUrl, uploadImage } from "./firebase/storage";
import { envValue } from "./env";
import type { Env, EnvInput } from "./env";

export interface SyncResult {
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
}

export interface SyncDependencies {
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

function mediaCaption(media: GraphMedia): string {
  return (media.caption ?? "").trim();
}

function mediaTimestamp(media: GraphMedia): string {
  if (!media.timestamp) return new Date().toISOString();
  const parsed = new Date(media.timestamp);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

export async function runSync(
  env: EnvInput,
  deps: SyncDependencies = {},
): Promise<SyncResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? (() => new Date());

  const accessToken = envValue(env, "INSTAGRAM_ACCESS_TOKEN");
  const userId = envValue(env, "INSTAGRAM_USER_ID");
  const projectId = envValue(env, "FIREBASE_PROJECT_ID");
  const bucket = envValue(env, "FIREBASE_STORAGE_BUCKET");

  if (!accessToken || !userId) {
    throw new Error(
      "Instagram is not configured (INSTAGRAM_ACCESS_TOKEN, INSTAGRAM_USER_ID).",
    );
  }
  if (!projectId || !bucket) {
    throw new Error("Firebase is not configured (FIREBASE_PROJECT_ID, FIREBASE_STORAGE_BUCKET).");
  }

  const serviceToken = await getAccessToken(
    serviceAccountFromEnv(env),
    fetchImpl,
    now().getTime(),
  );

  const media = await fetchAllMedia({
    accessToken,
    userId,
    graphVersion: envValue(env, "GRAPH_API_VERSION") ?? "v25.0",
    fetchImpl,
  });

  const existing = await listPosts(projectId, serviceToken.accessToken, fetchImpl);
  const existingById = new Map(existing.map((post) => [post.igMediaId, post]));

  const result: SyncResult = {
    fetched: media.length,
    created: 0,
    updated: 0,
    skipped: 0,
    errors: [],
  };

  for (const item of media) {
    if (!isGridEligible(item)) {
      result.skipped += 1;
      continue;
    }

    const previous = existingById.get(item.id);
    let imageUrl = previous?.imageUrl ?? "";

    // Only fetch the image the first time we see the post.
    if (!imageUrl) {
      const source = resolveTileImage(item);
      if (!source) {
        result.skipped += 1;
        result.errors.push("No tile image for media " + item.id);
        continue;
      }
      try {
        const imageResponse = await fetchImpl(source);
        if (!imageResponse.ok) throw new Error("HTTP " + imageResponse.status);
        const bytes = await imageResponse.arrayBuffer();
        const path = "posts/" + item.id + ".jpg";
        await uploadImage(
          bucket,
          path,
          bytes,
          "image/jpeg",
          serviceToken.accessToken,
          fetchImpl,
        );
        imageUrl = publicImageUrl(bucket, path);
      } catch (error) {
        // One bad image must not abort the whole sync, and must not clear the post.
        result.skipped += 1;
        result.errors.push(
          "Could not store the image for media " + item.id + ": " + String(error),
        );
        continue;
      }
    }

    try {
      await upsertSyncFields(
        projectId,
        serviceToken.accessToken,
        item.id,
        {
          caption: mediaCaption(item),
          mediaType: item.media_type ?? "IMAGE",
          permalink: item.permalink ?? "",
          imageUrl,
          publishedAt: mediaTimestamp(item),
          syncedAt: now().toISOString(),
        },
        fetchImpl,
      );
      if (previous) result.updated += 1;
      else result.created += 1;
    } catch (error) {
      result.skipped += 1;
      result.errors.push("Could not save media " + item.id + ": " + String(error));
    }
  }

  return result;
}