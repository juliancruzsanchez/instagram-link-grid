import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { listPosts } from "@/lib/firebase/firestore";
import { getAccessToken, serviceAccountFromEnv } from "@/lib/firebase/token";
import { envValue } from "@/lib/env";

export async function GET(request: Request) {
  const env = process.env;
  try {
    await requireAdmin(
      request.headers.get("authorization"),
      envValue(env, "FIREBASE_PROJECT_ID"),
      envValue(env, "ADMIN_EMAIL"),
    );

    const projectId = envValue(env, "FIREBASE_PROJECT_ID");
    if (!projectId) {
      const { MOCK_POSTS } = await import("@/lib/mock-data");
      return NextResponse.json({ posts: MOCK_POSTS, fixture: true });
    }

    const token = await getAccessToken(serviceAccountFromEnv(env));
    const posts = await listPosts(projectId, token.accessToken);
    return NextResponse.json({ posts, fixture: false });
  } catch (error) {
    const status =
      error instanceof Error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    const message = error instanceof Error ? error.message : "Request failed";
    return NextResponse.json({ error: message }, { status });
  }
}