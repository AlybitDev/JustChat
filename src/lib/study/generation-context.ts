export type GenerationPage = {
  pageNumber: number;
  content: string;
};

export type SelectedGenerationPage = {
  pageNumber: number;
  content: string;
  truncated: boolean;
};

/**
 * Fill the generation prompt with pages in order until the character budget is
 * spent. A page that does not fit is truncated; later pages are omitted. The
 * caller reports the omission so the model can say the material was partial.
 */
export function selectMaterialPagesForGeneration(
  pages: GenerationPage[],
  maxChars: number,
): { pages: SelectedGenerationPage[]; truncated: boolean } {
  const budget = Math.max(0, maxChars);
  const selected: SelectedGenerationPage[] = [];
  let used = 0;
  let truncated = false;

  for (let index = 0; index < pages.length; index += 1) {
    if (used >= budget) {
      truncated = true;
      break;
    }

    const page = pages[index]!;
    const content = page.content.replace(/\s+/g, " ").trim();
    if (!content) continue;

    // Reserve one character for the newline between pages.
    const allowed = Math.max(0, budget - used - 1);
    if (allowed === 0) {
      truncated = true;
      break;
    }

    if (content.length <= allowed) {
      selected.push({ pageNumber: page.pageNumber, content, truncated: false });
      used += content.length + 1;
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
