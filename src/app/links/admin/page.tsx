import AdminGallery from "./AdminGallery";

export const metadata = { title: "Admin — Links" };

export default function AdminPage() {
  // The public Firebase config is read here, on the server, and handed to the
  // client component. Nothing depends on NEXT_PUBLIC_* being inlined.
  const config = {
    apiKey: process.env.FIREBASE_API_KEY,
    authDomain: process.env.FIREBASE_AUTH_DOMAIN,
    projectId: process.env.FIREBASE_PROJECT_ID,
  };

  return (
    <main className="shell">
      <AdminGallery config={config} mock={process.env.MOCK_ADMIN === "1"} />
    </main>
  );
}