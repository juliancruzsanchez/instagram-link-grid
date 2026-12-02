/** Runtime configuration, resolved from Worker bindings and environment variables. */

export type Env = {
  INSTAGRAM_ACCESS_TOKEN?: string;
  INSTAGRAM_USER_ID?: string;
  GRAPH_API_VERSION?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  FIREBASE_STORAGE_BUCKET?: string;
  NEXT_PUBLIC_FIREBASE_API_KEY?: string;
  NEXT_PUBLIC_FIREBASE_PROJECT_ID?: string;
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?: string;
  ADMIN_EMAIL?: string;
};

/** Any bag of string values: a Worker env, process.env, or a plain object. */
export type EnvInput = Record<string, string | undefined>;

/** Reads an env value from a plain object, tolerating both Worker envs and process.env. */
export function envValue(env: EnvInput | undefined, key: string): string | undefined {
  const fromProcess =
    typeof process !== "undefined" && process.env
      ? (process.env[key] as string | undefined)
      : undefined;
  return env?.[key] ?? fromProcess;
}