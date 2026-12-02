/** Verifies the owner's Firebase ID token and checks the admin allowlist. */

export interface AdminIdentity {
  uid: string;
  email: string;
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Confirms the ID token belongs to this Firebase project and that its email is
 * the configured admin. A signed-in non-admin gets a 403, not a hidden UI.
 */
export async function requireAdmin(
  authorizationHeader: string | null | undefined,
  projectId: string | undefined,
  adminEmail: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<AdminIdentity> {
  if (!authorizationHeader || !authorizationHeader.toLowerCase().startsWith("bearer ")) {
    throw new AuthError("Sign in to use this page.", 401);
  }
  const idToken = authorizationHeader.slice(7).trim();
  if (!idToken) throw new AuthError("Sign in to use this page.", 401);

  const response = await fetchImpl(
    "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken),
  );
  if (!response.ok) {
    throw new AuthError("Your session has expired. Sign in again.", 401);
  }

  const info = (await response.json()) as {
    aud?: string;
    email?: string;
    sub?: string;
    expires_in?: number;
    error_description?: string;
  };

  if (!info.email) {
    throw new AuthError("This account has no email address.", 403);
  }
  if (projectId && info.aud && info.aud !== projectId) {
    throw new AuthError("This token belongs to a different project.", 403);
  }
  if (adminEmail && info.email.toLowerCase() !== adminEmail.toLowerCase()) {
    throw new AuthError("This account is not an administrator.", 403);
  }

  return { uid: info.sub ?? "", email: info.email };
}