/**
 * Creates the single admin account in Firebase Auth.
 * Usage: npm run seed:admin -- owner@example.com "a strong password"
 */
const [, , email, password] = process.argv;

if (!email || !password) {
  console.error("Usage: npm run seed:admin -- <email> <password>");
  process.exit(1);
}

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
if (!apiKey) {
  console.error("NEXT_PUBLIC_FIREBASE_API_KEY is not set.");
  process.exit(1);
}

const response = await fetch(
  "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + apiKey,
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  },
);

const payload = await response.json();

if (!response.ok) {
  console.error("Could not create the admin account:", JSON.stringify(payload));
  process.exit(1);
}

console.log("Admin account created:", payload.email, "(uid " + payload.localId + ")");
console.log("Set ADMIN_EMAIL=" + payload.email + " in the Worker secrets.");