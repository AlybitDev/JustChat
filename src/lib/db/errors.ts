function isForeignKeyViolationAtDepth(
  error: unknown,
  constraint: string | undefined,
  depth: number,
): boolean {
  if (depth > 4 || typeof error !== "object" || error === null) return false;

  if ("code" in error && error.code === "23503") {
    if (!constraint) return true;
    if ("constraint_name" in error && error.constraint_name === constraint) return true;
  }

  // Drizzle wraps driver failures in DrizzleQueryError and keeps the original
  // PostgreSQL error in `cause`.
  if ("cause" in error) {
    return isForeignKeyViolationAtDepth(error.cause, constraint, depth + 1);
  }

  return false;
}

export function isForeignKeyViolation(error: unknown, constraint?: string): boolean {
  return isForeignKeyViolationAtDepth(error, constraint, 0);
}
