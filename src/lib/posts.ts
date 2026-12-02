/** The shape of a post document in Firestore. */

export interface Post {
  igMediaId: string;
  caption: string;
  mediaType: string;
  permalink: string;
  imageUrl: string;
  /** Owner-owned: the destination link. Never overwritten by a sync. */
  targetUrl: string;
  /** Owner-owned: whether the post appears on the public grid. */
  visible: boolean;
  /** Owner-owned: manual ordering on the public grid. */
  order: number;
  publishedAt: string | null;
  syncedAt: string | null;
}

/** Fields the Instagram sync is allowed to write. Everything else is owner-owned. */
export const SYNC_WRITABLE_FIELDS = [
  "caption",
  "mediaType",
  "permalink",
  "imageUrl",
  "publishedAt",
  "syncedAt",
] as const;

/** Fields the owner can change from the admin panel. */
export const OWNER_WRITABLE_FIELDS = ["targetUrl", "visible", "order"] as const;

export interface OwnerFields {
  targetUrl?: string;
  visible?: boolean;
  order?: number;
}

/** A post is shown publicly only when it is visible and has a destination. */
export function isPubliclyVisible(post: Post): boolean {
  return post.visible && Boolean(post.targetUrl && post.targetUrl.trim());
}