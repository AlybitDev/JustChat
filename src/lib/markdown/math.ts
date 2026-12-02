/**
 * remark-math only treats `$$...$$` as display math when the delimiters are on
 * their own lines. Models often return a display equation on one line, so
 * normalize those blocks before parsing. Fenced and indented code are left
 * untouched.
 */
export function normalizeDisplayMath(markdown: string): string {
  const lines = markdown.split("\n");
  const output: string[] = [];
  let fence: { char: string; length: number } | null = null;

  for (const line of lines) {
    const trimmed = line.trim();

    if (fence) {
      const close = trimmed.match(/^(`{3,}|~{3,})\s*$/);
      if (close?.[1] && close[1].charAt(0) === fence.char && close[1].length >= fence.length) {
        fence = null;
      }
      output.push(line);
      continue;
    }

    const open = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (open?.[1] && !(open[1].charAt(0) === "`" && (open[2] ?? "").includes("`"))) {
      fence = { char: open[1].charAt(0), length: open[1].length };
      output.push(line);
      continue;
    }

    const indent = line.match(/^[ \t]*/)?.[0] ?? "";
    if (indent.startsWith("\t") || indent.length >= 4) {
      output.push(line);
      continue;
    }

    const delimiters = trimmed.match(/\$\$/g)?.length ?? 0;
    const match = trimmed.match(/^\$\$(.+?)\$\$$/);
    if (delimiters === 2 && match?.[1]?.trim()) {
      output.push(`${indent}$$`, `${indent}${match[1].trim()}`, `${indent}$$`);
      continue;
    }

    output.push(line);
  }

  return output.join("\n");
}
