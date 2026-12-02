/** Reads posts for the public grid and the admin panel. */
import { listPosts } from "./firebase/firestore";
import { getAccessToken, serviceAccountFromEnv } from "./firebase/token";
import { envValue } from "./env";
import type { Env, EnvInput } from "./env";
import { isPubliclyVisible } from "./posts";
import type { Post } from "./posts";
import { MOCK_POSTS } from "./mock-data";

/**
 * Sorts for the public grid: owner-set order first (ascending), then the rest
 * newest first. Posts the owner never ordered keep their newest-first place.
 */
export function sortPosts(posts: Post[]): Post[] {
  return [...posts].sort((a, b) => {
    const aOrdered = a.order > 0;
    const bOrdered = b.order > 0;
    if (aOrdered && bOrdered) return a.order - b.order;
    if (aOrdered) return -1;
    if (bOrdered) return 1;
    const aTime = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const bTime = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return bTime - aTime;
  });
}

function firebaseConfigured(env: EnvInput): boolean {
  return Boolean(envValue(env, "FIREBASE_PROJECT_ID"));
}

/** All posts, from Firestore when configured and from fixtures otherwise. */
export async function getAllPosts(env: EnvInput = {}): Promise<Post[]> {
  if (!firebaseConfigured(env)) return MOCK_POSTS;

  const projectId = envValue(env, "FIREBASE_PROJECT_ID")!;
  const token = await getAccessToken(serviceAccountFromEnv(env));
  const posts = await listPosts(projectId, token.accessToken);
  return sortPosts(posts);
}

/** Only the posts a visitor may see: visible and with a destination set. */
export async function getPublicPosts(env: EnvInput = {}): Promise<Post[]> {
  const posts = await getAllPosts(env);
  return posts.filter(isPubliclyVisible);
}