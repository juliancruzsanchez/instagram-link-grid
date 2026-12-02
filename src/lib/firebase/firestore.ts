/** Firestore REST access (read + targeted updates). */

import { SYNC_WRITABLE_FIELDS, OWNER_WRITABLE_FIELDS } from "../posts";
import type { Post, OwnerFields } from "../posts";

export const FIRESTORE_COLLECTION = "posts";

function baseUrl(projectId: string): string {
  return (
    "https://firestore.googleapis.com/v1/projects/" +
    projectId +
    "/databases/(default)/documents/" +
    FIRESTORE_COLLECTION
  );
}

function fieldValue(field: unknown): unknown {
  if (!field || typeof field !== "object") return undefined;
  const record = field as Record<string, unknown>;
  if ("stringValue" in record) return record.stringValue;
  if ("booleanValue" in record) return record.booleanValue;
  if ("integerValue" in record) return Number(record.integerValue);
  if ("doubleValue" in record) return Number(record.doubleValue);
  if ("timestampValue" in record) return record.timestampValue;
  if ("nullValue" in record) return null;
  return undefined;
}

function parseDocument(name: string, fields: Record<string, unknown>): Post {
  const id = name.split("/").pop() ?? "";
  const read = (key: string): unknown => fieldValue(fields[key]);
  return {
    igMediaId: id,
    caption: (read("caption") as string) ?? "",
    mediaType: (read("mediaType") as string) ?? "IMAGE",
    permalink: (read("permalink") as string) ?? "",
    imageUrl: (read("imageUrl") as string) ?? "",
    targetUrl: (read("targetUrl") as string) ?? "",
    visible: (read("visible") as boolean) ?? true,
    order: (read("order") as number) ?? 0,
    publishedAt: (read("publishedAt") as string) ?? null,
    syncedAt: (read("syncedAt") as string) ?? null,
  };
}

/** Reads every post in the collection. */
export async function listPosts(
  projectId: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Post[]> {
  const url = baseUrl(projectId) + "?pageSize=500";
  const response = await fetchImpl(url, {
    headers: { Authorization: "Bearer " + accessToken },
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error("Firestore list failed: " + response.status + " " + body.slice(0, 300));
  }
  const payload = (await response.json()) as {
    documents?: Array<{ name: string; fields?: Record<string, unknown> }>;
  };
  return (payload.documents ?? []).map((doc) =>
    parseDocument(doc.name, doc.fields ?? {}),
  );
}

function documentUrl(projectId: string, id: string): string {
  return baseUrl(projectId) + "/" + encodeURIComponent(id);
}

/**
 * Writes only the sync-owned fields.
 * The Firestore update mask is the enforcement: owner-owned fields are not in
 * the mask, so the write physically cannot touch them.
 */
export async function upsertSyncFields(
  projectId: string,
  accessToken: string,
  id: string,
  values: Record<string, string | null>,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const mask = SYNC_WRITABLE_FIELDS.join(",");
  const url =
    documentUrl(projectId, id) + "?updateMask.fieldPaths=" + encodeURIComponent(mask);

  const body: Record<string, unknown> = {};
  for (const field of SYNC_WRITABLE_FIELDS) {
    const value = values[field];
    if (value === undefined || value === null) continue;
    body[field] = field === "publishedAt" || field === "syncedAt"
      ? { timestampValue: value }
      : { stringValue: value };
  }

  const response = await fetchImpl(url, {
    method: "PATCH",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: body }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error("Firestore write failed: " + response.status + " " + text.slice(0, 300));
  }
}

/** Writes only the owner-editable fields. */
export async function updateOwnerFields(
  projectId: string,
  accessToken: string,
  id: string,
  fields: OwnerFields,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const present = OWNER_WRITABLE_FIELDS.filter((field) => fields[field] !== undefined);
  if (present.length === 0) return;

  const url =
    documentUrl(projectId, id) + "?updateMask.fieldPaths=" + encodeURIComponent(present.join(","));

  const body: Record<string, unknown> = {};
  for (const field of present) {
    const value = fields[field];
    if (value === undefined) continue;
    body[field] =
      typeof value === "boolean" ? { booleanValue: value } : { stringValue: String(value) };
  }

  const response = await fetchImpl(url, {
    method: "PATCH",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: body }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error("Firestore write failed: " + response.status + " " + text.slice(0, 300));
  }
}