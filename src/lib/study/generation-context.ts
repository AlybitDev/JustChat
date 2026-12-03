export type GenerationPage = {
  pageNumber: number;
  content: string;
};

export type SelectedGenerationPage = {
  pageNumber: number;
  content: string;
  truncated: boolean;
};

const PAGE_SEPARATOR_CHARS = 2;

/**
 * Fill the generation prompt with pages in order until the character budget is
 * spent. A page that does not fit is truncated; later pages are omitted. The
 * caller reports the omission so the model can say the material was partial.
 *
 * `pageOverheadChars` must cover the untrusted-material wrapper and citation
 * that the prompt builder adds around every page. Line breaks and indentation
 * are preserved so code samples keep their structure.
 */
export function selectMaterialPagesForGeneration(
  pages: GenerationPage[],
  maxChars: number,
  pageOverheadChars = 0,
): { pages: SelectedGenerationPage[]; truncated: boolean } {
  const budget = Math.max(0, maxChars);
  const overhead = Math.max(0, pageOverheadChars);
  const selected: SelectedGenerationPage[] = [];
  let used = 0;
  let truncated = false;

  for (let index = 0; index < pages.length; index += 1) {
    if (used >= budget) {
      truncated = true;
      break;
    }

    const page = pages[index]!;
    const content = page.content.replace(/\r\n?/g, "\n").trim();
    if (!content) continue;

    const allowed = Math.max(0, budget - used - overhead - PAGE_SEPARATOR_CHARS);
    if (allowed === 0) {
      truncated = true;
      break;
    }

    if (content.length <= allowed) {
      selected.push({ pageNumber: page.pageNumber, content, truncated: false });
      used += content.length + overhead + PAGE_SEPARATOR_CHARS;
      continue;
    }

    selected.push({
      pageNumber: page.pageNumber,
      content: content.slice(0, allowed).trimEnd(),
      truncated: true,
    });
    truncated = true;
    break;
  }

  return { pages: selected, truncated };
}
