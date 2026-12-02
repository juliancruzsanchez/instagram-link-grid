/** Firebase Storage REST access. */

/** Uploads bytes to the bucket (server-side write, bypassing storage rules). */
export async function uploadImage(
  bucket: string,
  path: string,
  bytes: ArrayBuffer | Uint8Array,
  contentType: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const url =
    "https://firebasestorage.googleapis.com/v0/b/" +
    bucket +
    "/o?name=" +
    encodeURIComponent(path) +
    "&uploadType=media";

  const response = await fetchImpl(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": contentType,
    },
    body: bytes as BodyInit,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error("Storage upload failed: " + response.status + " " + text.slice(0, 300));
  }
}

/** Public read URL for an object (the bucket rules allow public reads). */
export function publicImageUrl(bucket: string, path: string): string {
  return (
    "https://firebasestorage.googleapis.com/v0/b/" +
    bucket +
    "/o/" +
    encodeURIComponent(path) +
    "?alt=media"
  );
}