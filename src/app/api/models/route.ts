import { NextResponse } from "next/server";

import { listAvailableModels } from "@/lib/ai/models";
import { handleRouteError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireUser();
    const data = await listAvailableModels(user);
    return NextResponse.json(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
