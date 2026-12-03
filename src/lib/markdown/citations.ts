import { type MessageCitation, type MessageCitationStatus } from "@/lib/study/citation-contract";

export const CITATION_HREF_PREFIX = "#material-citation-";

type InlineState = { ticks: number };
type ScanState = { budget: number; exhausted: boolean };

const MIN_LOOKAHEAD_BUDGET = 4_096;
const LOOKAHEAD_BUDGET_FACTOR = 4;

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

const MARKDOWN_ESCAPABLE = /[\\`*_[\]<>~|!&${}]/g;

/**
 * Escape the link label so Markdown punctuation in a model-authored citation
 * renders literally and the chip text still matches the metadata lookup key.
 */
function escapeMarkdownLinkText(value: string): string {
  return value.replace(MARKDOWN_ESCAPABLE, "\\$&");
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

function stripBlockquotePrefix(line: string): string {
  let result = line;

  for (let depth = 0; depth < 8; depth += 1) {
    const next = result.replace(/^\s{0,3}>[ \t]?/, "");
    if (next === result) break;
    result = next;
  }

  return result;
}

/**
 * Remove blockquote and list markers so fence and indented-code detection also
 * works inside Markdown containers.
 */
function stripContainerPrefix(line: string): string {
  let result = line;

  for (let depth = 0; depth < 8; depth += 1) {
    const before = result;
    result = stripBlockquotePrefix(result);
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

function consumeScanBudget(scan: ScanState, chars: number): boolean {
  scan.budget -= chars;
  if (scan.budget < 0) {
    scan.exhausted = true;
    return false;
  }
  return true;
}

/**
 * CommonMark treats an unmatched backtick run as literal text. Look ahead for a
 * run of the same length before a blank line, fence, or indented code block so
 * a stray backtick does not suppress citations for the rest of the answer.
 * Charge only the characters actually examined; short code spans on a long line
 * must not exhaust the shared budget.
 */
function hasClosingBacktickRun(
  lines: string[],
  startLine: number,
  startColumn: number,
  ticks: number,
  scan: ScanState,
): boolean {
  for (let lineIndex = startLine; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex]!;

    if (lineIndex > startLine) {
      const stripped = stripContainerPrefix(line);
      if (!consumeScanBudget(scan, line.length)) return false;

      // An indented line can be a paragraph continuation, so it does not end a
      // code span; only a blank line or a fence does.
      if (stripped.trim() === "" || fenceMarker(stripped)) {
        return false;
      }
    }

    let index = lineIndex === startLine ? startColumn + ticks : 0;
    while (index < line.length) {
      if (line[index] !== "`") {
        const next = line.indexOf("`", index);
        const end = next === -1 ? line.length : next;
        if (!consumeScanBudget(scan, end - index)) return false;
        index = end;
        continue;
      }

      const length = countBackticks(line, index);
      if (!consumeScanBudget(scan, length)) return false;
      if (length === ticks) return true;
      index += length;
    }

    if (lineIndex + 1 < lines.length && !consumeScanBudget(scan, 1)) return false;
  }

  return false;
}

function linkInline(
  line: string,
  labels: readonly string[],
  statusByLabel: ReadonlyMap<string, MessageCitationStatus>,
  state: InlineState,
  canOpenCodeSpan: (ticks: number, column: number) => boolean,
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
      if (canOpenCodeSpan(length, index)) {
        state.ticks = length;
      }
      index += length;
      continue;
    }

    if (line[index] !== "[") {
      output += line[index];
      index += 1;
      continue;
    }

    let match: string | null = null;
    for (const label of labels) {
      if (line.startsWith(label, index)) {
        match = label;
        break;
      }
    }

    if (match) {
      const status = statusByLabel.get(match);
      const trailing = line[index + match.length];
      if (status && trailing !== "(") {
        output += `[${escapeMarkdownLinkText(formatCitationDisplay(match))}](${CITATION_HREF_PREFIX}${status})`;
      } else {
        output += match;
      }
      index += match.length;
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

  const lines = markdown.split("\n");
  const output: string[] = [];
  const inline: InlineState = { ticks: 0 };
  const scan: ScanState = {
    budget: Math.max(MIN_LOOKAHEAD_BUDGET, markdown.length * LOOKAHEAD_BUDGET_FACTOR),
    exhausted: false,
  };
  let fence: { char: string; length: number; quoted: boolean } | null = null;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex]!;
    const stripped = stripContainerPrefix(line);
    const trimmed = stripped.trim();

    if (fence) {
      // Only remove blockquote markers for a fence opened inside a blockquote:
      // a literal `> ~~~` line must not close a top-level fence. List markers
      // are never stripped from fenced content. A tab or four leading spaces
      // makes the line indented code, not a closing fence.
      const candidate = fence.quoted ? stripBlockquotePrefix(line) : line;
      const leading = candidate.match(/^[ \t]*/)?.[0] ?? "";
      const canClose = !leading.includes("\t") && leading.length < 4;
      const close = canClose ? candidate.trimStart().match(/^(`{3,}|~{3,})\s*$/) : null;
      if (close?.[1] && close[1].charAt(0) === fence.char && close[1].length >= fence.length) {
        fence = null;
        inline.ticks = 0;
      }
      output.push(line);
      continue;
    }

    if (inline.ticks === 0 && isIndentedCode(stripped)) {
      output.push(line);
      continue;
    }

    const marker = fenceMarker(stripped);
    if (marker) {
      fence = { ...marker, quoted: stripBlockquotePrefix(line) !== line };
      inline.ticks = 0;
      output.push(line);
      continue;
    }

    if (trimmed === "") {
      inline.ticks = 0;
      output.push(line);
      continue;
    }

    output.push(
      linkInline(line, labels, statusByLabel, inline, (ticks, column) =>
        hasClosingBacktickRun(lines, lineIndex, column, ticks, scan),
      ),
    );

    // Lookahead has a linear budget. If pathological backticks exhaust it,
    // render the untouched text instead of risking a partial rewrite.
    if (scan.exhausted) return markdown;
  }

  return output.join("\n");
}
