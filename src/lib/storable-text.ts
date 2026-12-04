/**
 * PostgreSQL JSONB cannot store U+0000, and lone UTF-16 surrogates do not
 * round-trip through a UTF-8 text column. Use this guard for user- or
 * model-supplied text that is persisted rather than compiled.
 */
export function hasStorableUnicode(value: string): boolean {
  if (value.includes("\u0000")) return false;

  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false;
    }
  }

  return true;
}
