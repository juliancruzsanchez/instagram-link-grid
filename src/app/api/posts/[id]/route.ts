import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { updateOwnerFields } from "@/lib/firebase/firestore";
import { getAccessToken, serviceAccountFromEnv } from "@/lib/firebase/token";
import { envValue } from "@/lib/env";
import { validateTargetUrl } from "@/lib/urls";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const env = process.env;
  try {
    await requireAdmin(
      request.headers.get("authorization"),
      envValue(env, "FIREBASE_PROJECT_ID"),
      envValue(env, "ADMIN_EMAIL"),
    );

    const { id } = await context.params;
    const body = (await request.json()) as {
      targetUrl?: string;
      visible?: boolean;
      order?: number;
    };

    const fields: { targetUrl?: string; visible?: boolean; order?: number } = {};
    if (body.targetUrl !== undefined) {
      const validation = validateTargetUrl(body.targetUrl);
      if (!validation.ok) {
        return NextResponse.json({ error: validation.reason }, { status: 400 });
      }
      fields.targetUrl = validation.url;
    }
    if (body.visible !== undefined) fields.visible = Boolean(body.visible);
    if (body.order !== undefined) fields.order = Number(body.order) || 0;

    const projectId = envValue(env, "FIREBASE_PROJECT_ID");
    if (projectId) {
      const token = await getAccessToken(serviceAccountFromEnv(env));
      await updateOwnerFields(projectId, token.accessToken, id, fields);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const status =
      error instanceof Error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    const message = error instanceof Error ? error.message : "Request failed";
    return NextResponse.json({ error: message }, { status });
  }
}