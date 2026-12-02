/**
 * remark-math only treats `$$...$$` as display math when the delimiters are on
 * their own lines. Models often return a display equation on one line, so
 * normalize those blocks before parsing. Fenced code is left untouched.
 */
export function normalizeDisplayMath(markdown: string): string {
  const lines = markdown.split("\n");
  const output: string[] = [];
  let inFence = false;

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^(```|~~~)/.test(trimmed)) {
      inFence = !inFence;
      output.push(line);
      continue;
    }

    if (!inFence) {
      const match = trimmed.match(/^\$\$(.+?)\$\$$/);
      if (match?.[1]?.trim()) {
        const indent = line.match(/^\s*/)?.[0] ?? "";
        output.push(`${indent}$$`, `${indent}${match[1].trim()}`, `${indent}$$`);
        continue;
      }
    }

    output.push(line);
  }

  return output.join("\n");
}
