import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { runSync } from "@/lib/sync";
import { envValue } from "@/lib/env";

export async function POST(request: Request) {
  const env = process.env;
  try {
    await requireAdmin(
      request.headers.get("authorization"),
      envValue(env, "FIREBASE_PROJECT_ID"),
      envValue(env, "ADMIN_EMAIL"),
    );

    const result = await runSync(env);
    return NextResponse.json(result);
  } catch (error) {
    const status =
      error instanceof Error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    const message = error instanceof Error ? error.message : "Sync failed";
    return NextResponse.json({ error: message }, { status });
  }
}