import { type MessageCitation, type MessageCitationStatus } from "@/lib/study/citation-contract";

export const CITATION_HREF_PREFIX = "#material-citation-";

type InlineState = { ticks: number };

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

/** Map the visible chip text back to the verification stored on the message. */
export function citationStatusByDisplay(
  citations: MessageCitation[],
): ReadonlyMap<string, MessageCitationStatus> {
  return new Map(
    citations.map((citation) => [formatCitationDisplay(citation.label), citation.status]),
  );
}

/**
 * A chip is only valid when the message has matching citation metadata. A model
 * can write `#material-citation-verified` itself, so the link target alone is
 * never proof.
 */
export function resolveCitationChipStatus(
  href: string | undefined,
  displayLabel: string,
  statusByDisplay: ReadonlyMap<string, MessageCitationStatus>,
): MessageCitationStatus | null {
  if (!href?.startsWith(CITATION_HREF_PREFIX)) return null;
  return statusByDisplay.get(displayLabel) ?? null;
}

/**
 * Remove blockquote and list markers so fence and indented-code detection also
 * works inside Markdown containers.
 */
function stripContainerPrefix(line: string): string {
  let result = line;

  for (let depth = 0; depth < 8; depth += 1) {
    const before = result;
    result = result.replace(/^\s{0,3}>[ \t]?/, "");
    result = result.replace(/^\s{0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/, "");
    if (result === before) break;
  }

  return result;
}

function isIndentedCode(stripped: string): boolean {
  return stripped.startsWith("\t") || /^ {4,}/.test(stripped);
}

function fenceMarker(stripped: string): { char: string; length: number } | null {
  const match = stripped.trim().match(/^(`{3,}|~{3,})(.*)$/);
  if (!match?.[1]) return null;

  // A backtick fence's info string cannot contain a backtick.
  if (match[1].charAt(0) === "`" && (match[2] ?? "").includes("`")) return null;

  return { char: match[1].charAt(0), length: match[1].length };
}

function countBackticks(line: string, index: number): number {
  let length = 0;
  while (line[index + length] === "`") length += 1;
  return length;
}

function linkInline(
  line: string,
  pattern: RegExp,
  statusByLabel: ReadonlyMap<string, MessageCitationStatus>,
  state: InlineState,
): string {
  let output = "";
  let index = 0;

  while (index < line.length) {
    if (state.ticks > 0) {
      if (line[index] === "`") {
        const length = countBackticks(line, index);
        output += line.slice(index, index + length);
        if (length === state.ticks) state.ticks = 0;
        index += length;
      } else {
        output += line[index];
        index += 1;
      }
      continue;
    }

    if (line[index] === "`") {
      const length = countBackticks(line, index);
      output += line.slice(index, index + length);
      state.ticks = length;
      index += length;
      continue;
    }

    if (line[index] !== "[") {
      const nextTick = line.indexOf("`", index);
      const nextBracket = line.indexOf("[", index);
      const next = Math.min(
        nextTick === -1 ? line.length : nextTick,
        nextBracket === -1 ? line.length : nextBracket,
      );
      output += line.slice(index, next);
      index = next;
      continue;
    }

    pattern.lastIndex = index;
    const match = pattern.exec(line);
    if (match) {
      const status = statusByLabel.get(match[0]);
      const trailing = line[index + match[0].length];
      if (status && trailing !== "(") {
        output += `[${formatCitationDisplay(match[0])}](${CITATION_HREF_PREFIX}${status})`;
      } else {
        output += match[0];
      }
      index += match[0].length;
      continue;
    }

    output += line[index];
    index += 1;
  }

  return output;
}

/**
 * Replace known material citations in model Markdown with links carrying a
 * fixed verification status. Only labels stored on the message are touched, so
 * ordinary bracketed text is left alone. Fenced, indented, and inline code are
 * skipped, including code inside blockquotes and list items.
 */
export function linkMaterialCitations(markdown: string, citations: MessageCitation[]): string {
  if (!markdown || citations.length === 0) return markdown;

  const statusByLabel = new Map<string, MessageCitationStatus>();
  for (const citation of citations) {
    statusByLabel.set(citation.label, citation.status);
  }
  if (statusByLabel.size === 0) return markdown;

  // Longest labels first so page 10 wins over page 1 at the same position.
  const labels = [...statusByLabel.keys()].sort((left, right) => right.length - left.length);
  const pattern = new RegExp(labels.map(escapeRegExp).join("|"), "y");

  const lines = markdown.split("\n");
  const output: string[] = [];
  const inline: InlineState = { ticks: 0 };
  let fence: { char: string; length: number } | null = null;

  for (const line of lines) {
    const stripped = stripContainerPrefix(line);
    const trimmed = stripped.trim();

    if (fence) {
      const close = trimmed.match(/^(`{3,}|~{3,})\s*$/);
      if (close?.[1] && close[1].charAt(0) === fence.char && close[1].length >= fence.length) {
        fence = null;
        inline.ticks = 0;
      }
      output.push(line);
      continue;
    }

    if (isIndentedCode(stripped)) {
      output.push(line);
      continue;
    }

    const marker = fenceMarker(stripped);
    if (marker) {
      fence = marker;
      inline.ticks = 0;
      output.push(line);
      continue;
    }

    if (trimmed === "") {
      inline.ticks = 0;
      output.push(line);
      continue;
    }

    output.push(linkInline(line, pattern, statusByLabel, inline));
  }

  return output.join("\n");
}
