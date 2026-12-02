export function isForeignKeyViolation(error: unknown, constraint?: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  if (!("code" in error) || error.code !== "23503") return false;
  if (!constraint) return true;
  return "constraint_name" in error && error.constraint_name === constraint;
}
