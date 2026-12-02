/**
 * Service-account OAuth for the Firebase REST APIs.
 * The Firebase Admin SDK is avoided on purpose: its gRPC transport does not
 * run reliably on Cloudflare Workers, so we mint a JWT and call REST directly.
 */
import { createSign } from "node:crypto";
import type { EnvInput } from "../env";

export interface ServiceAccount {
  clientEmail: string;
  privateKey: string;
  projectId: string;
}

export function base64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const base64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Builds the RS256 assertion the token endpoint expects. */
export function mintAssertion(
  account: ServiceAccount,
  nowSeconds: number,
  lifetimeSeconds = 3600,
): string {
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: account.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/devstorage.full_control https://www.googleapis.com/auth/firestore",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSeconds,
      exp: nowSeconds + lifetimeSeconds,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(header + "." + claim);
  const signature = signer.sign(account.privateKey);
  return header + "." + claim + "." + base64Url(signature);
}

export interface AccessToken {
  accessToken: string;
  expiresAtMs: number;
}

let cached: AccessToken | null = null;

/** Exchanges a freshly minted assertion for a short-lived access token. */
export async function getAccessToken(
  account: ServiceAccount,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<AccessToken> {
  if (cached && cached.expiresAtMs > nowMs + 30_000) return cached;

  const assertion = mintAssertion(account, Math.floor(nowMs / 1000));
  const response = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }).toString(),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error("Could not mint a Firebase access token: " + response.status + " " + body.slice(0, 300));
  }

  const payload = (await response.json()) as { access_token: string; expires_in: number };
  cached = {
    accessToken: payload.access_token,
    expiresAtMs: nowMs + payload.expires_in * 1000,
  };
  return cached;
}

/** Turns a PEM private key (possibly with escaped newlines) into a usable key. */
export function normalizePrivateKey(raw: string): string {
  return raw.replace(/\\n/g, "\n");
}

export function serviceAccountFromEnv(env: EnvInput): ServiceAccount {
  const FIREBASE_CLIENT_EMAIL = env.FIREBASE_CLIENT_EMAIL;
  const FIREBASE_PRIVATE_KEY = env.FIREBASE_PRIVATE_KEY;
  const FIREBASE_PROJECT_ID = env.FIREBASE_PROJECT_ID;
  if (!FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY || !FIREBASE_PROJECT_ID) {
    throw new Error(
      "Firebase service account is not configured (FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, FIREBASE_PROJECT_ID).",
    );
  }
  return {
    clientEmail: FIREBASE_CLIENT_EMAIL,
    privateKey: normalizePrivateKey(FIREBASE_PRIVATE_KEY),
    projectId: FIREBASE_PROJECT_ID,
  };
}