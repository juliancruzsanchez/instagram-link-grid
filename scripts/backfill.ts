/**
 * Imports the existing Instagram posts into Firebase.
 *
 * The first run downloads one image per post, which is too much for a single
 * Worker request, so the initial import runs here instead. It uses the same
 * sync code path as the Worker.
 *
 * Usage: npm run backfill
 */
import { runSync } from "../src/lib/sync";

const required = [
  "INSTAGRAM_ACCESS_TOKEN",
  "INSTAGRAM_USER_ID",
  "FIREBASE_PROJECT_ID",
  "FIREBASE_CLIENT_EMAIL",
  "FIREBASE_PRIVATE_KEY",
  "FIREBASE_STORAGE_BUCKET",
];

const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error("Missing environment variables: " + missing.join(", "));
  process.exit(1);
}

const result = await runSync(process.env);
console.log("Backfill complete:", JSON.stringify(result, null, 2));