import { NextResponse } from "next/server";

import { listUsersForAdmin } from "@/lib/admin/queries";
import { handleRouteError } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ users: await listUsersForAdmin() });
  } catch (error) {
    return handleRouteError(error);
  }
}
