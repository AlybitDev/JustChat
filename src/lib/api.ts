import { NextResponse } from "next/server";
import { z, ZodError, type ZodType } from "zod";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function parseJsonBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON");
  }

  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid input");
  }
  return result.data;
}

export function handleRouteError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const message = error instanceof Error ? error.name : "Unknown error";
  console.error("[api]", message || "Unknown error");
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}

export function parseUuidParam(value: string, notFoundMessage = "Not found") {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw new ApiError(404, notFoundMessage);
  return parsed.data;
}

export function requireString(value: string | null | undefined, field: string): string {
  if (!value) throw new ApiError(400, `${field} is required`);
  return value;
}

export function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  );
}
