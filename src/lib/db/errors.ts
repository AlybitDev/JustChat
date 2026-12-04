/**
 * Find a PostgreSQL error by SQLSTATE code, following Drizzle's `cause`
 * chain. Drizzle wraps driver failures, so the original code is usually not on
 * the top-level error.
 */
function findPostgresErrorAtDepth(
  error: unknown,
  code: string,
  depth: number,
): Record<string, unknown> | null {
  if (depth > 4 || typeof error !== "object" || error === null) return null;

  const candidate = error as Record<string, unknown>;
  if (candidate.code === code) return candidate;

  if ("cause" in candidate) {
    return findPostgresErrorAtDepth(candidate.cause, code, depth + 1);
  }

  return null;
}

export function isForeignKeyViolation(error: unknown, constraint?: string): boolean {
  const match = findPostgresErrorAtDepth(error, "23503", 0);
  if (!match) return false;
  if (!constraint) return true;
  return match.constraint_name === constraint;
}

/**
 * PostgreSQL rejects a query that references a column missing from the
 * database with 42703 (`undefined_column`). This usually means the deployment
 * has not applied the latest Drizzle migrations.
 */
export function isUndefinedColumn(error: unknown): boolean {
  return findPostgresErrorAtDepth(error, "42703", 0) !== null;
}
