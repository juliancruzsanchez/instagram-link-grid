/** Validation and display helpers for the owner-set destination link. */

export type UrlValidation =
  | { ok: true; url: string }
  | { ok: false; reason: string };

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * Validates a destination URL pasted by the owner.
 * Only http(s) is allowed: a "javascript:" target would execute in the
 * visitor's browser when a tile is clicked.
 */
export function validateTargetUrl(raw: string): UrlValidation {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { ok: false, reason: "Enter a destination URL" };
  if (trimmed.length > 2048) return { ok: false, reason: "URL is too long" };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "That is not a valid URL" };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, reason: "Only http:// and https:// links are allowed" };
  }
  if (!parsed.hostname) {
    return { ok: false, reason: "That is not a valid URL" };
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * The domain shown under a tile on the public grid. The full URL is never
 * displayed publicly, so only the hostname (without a leading "www.") is shown.
 */
export function displayHost(raw: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  try {
    const host = new URL(trimmed).hostname;
    return host.replace(/^www\./i, "");
  } catch {
    return trimmed;
  }
}