import type { MessageCitation } from "@/types/chat";

export const CITATION_HREF_PREFIX = "#material-citation-";

const INLINE_CODE_PATTERN = /(`+[^`]*`+)/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Turn a stored label into the short text shown inside a citation chip. */
export function formatCitationDisplay(label: string): string {
  const text = label.replace(/^\[/, "").replace(/\]$/, "");
  const pageIndex = text.lastIndexOf(", p. ");
  if (pageIndex === -1) return text;

  return `${text.slice(0, pageIndex)} · p. ${text.slice(pageIndex + 5)}`;
}

function linkLine(
  line: string,
  pattern: RegExp,
  statusByLabel: ReadonlyMap<string, MessageCitation["status"]>,
): string {
  return line
    .split(INLINE_CODE_PATTERN)
    .map((segment, index) => {
      // Odd segments are inline code spans and must stay literal.
      if (index % 2 === 1) return segment;

      return segment.replace(pattern, (match, offset: number, whole: string) => {
        const status = statusByLabel.get(match);
        if (!status) return match;

        // The model already turned this label into a Markdown link. Leave it
        // alone instead of producing `[...](url)(#citation)`.
        if (whole[offset + match.length] === "(") return match;

        return `[${formatCitationDisplay(match)}](${CITATION_HREF_PREFIX}${status})`;
      });
    })
    .join("");
}

/**
 * Replace known material citations in model Markdown with links carrying a
 * fixed verification status. Only labels stored on the message are touched, so
 * ordinary bracketed text is left alone. Fenced, indented, and inline code are
 * skipped, matching the display-math normalizer's behavior.
 */
export function linkMaterialCitations(markdown: string, citations: MessageCitation[]): string {
  if (!markdown || citations.length === 0) return markdown;

  const statusByLabel = new Map<string, MessageCitation["status"]>();
  for (const citation of citations) {
    statusByLabel.set(citation.label, citation.status);
  }
  if (statusByLabel.size === 0) return markdown;

  // Longest labels first so page 10 wins over page 1 at the same position.
  const labels = [...statusByLabel.keys()].sort((left, right) => right.length - left.length);
  const pattern = new RegExp(labels.map(escapeRegExp).join("|"), "g");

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

    output.push(linkLine(line, pattern, statusByLabel));
  }

  return output.join("\n");
}
