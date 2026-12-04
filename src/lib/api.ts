import { NextResponse } from "next/server";
import { z, ZodError, type ZodType } from "zod";

import { ConfigError } from "@/lib/config/schema";
import { isUndefinedColumn } from "@/lib/db/errors";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const MAX_JSON_BYTES = 1024 * 1024;

async function readJsonText(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BYTES) {
    throw new ApiError(413, "The request body is too large");
  }

  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Request body must be valid JSON");

  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_JSON_BYTES) {
      await reader.cancel();
      throw new ApiError(413, "The request body is too large");
    }
    chunks.push(value);
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function parseJsonBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let payload: unknown;
  try {
    payload = JSON.parse(await readJsonText(request));
  } catch (error) {
    if (error instanceof ApiError) throw error;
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
  if (error instanceof ConfigError) {
    return NextResponse.json(
      { error: "The deployment configuration is invalid. Check the server logs." },
      { status: 500 },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  if (isUndefinedColumn(error)) {
    console.error("[api] database schema is out of date");
    return NextResponse.json(
      {
        error: "The database schema is out of date. Run pnpm db:migrate and restart the app.",
      },
      { status: 503 },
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
