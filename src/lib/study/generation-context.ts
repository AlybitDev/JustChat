export type GenerationPage = {
  pageNumber: number;
  content: string;
};

export type SelectedGenerationPage = {
  pageNumber: number;
  content: string;
  truncated: boolean;
};

export type CourseGenerationSource = {
  materialId: string;
  filename: string;
  pageNumber: number;
  pageCount: number;
  section: string | null;
  content: string;
};

export type SelectedCourseGenerationSource = CourseGenerationSource & {
  sourceId: string;
  content: string;
  truncated: boolean;
};

const PAGE_SEPARATOR_CHARS = 2;
const SOURCE_SEPARATOR_CHARS = 2;

function normalizeGenerationContent(content: string): string {
  return content.replace(/\r\n?/g, "\n").trim();
}

function truncateGenerationContent(content: string, maxChars: number): string {
  if (content.length <= maxChars) return content;

  let end = maxChars;
  const lastCodeUnit = content.charCodeAt(end - 1);
  if (lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff) end -= 1;

  return content.slice(0, end).trimEnd();
}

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
    const content = normalizeGenerationContent(page.content);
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
      content: truncateGenerationContent(content, allowed),
      truncated: true,
    });
    truncated = true;
    break;
  }

  return { pages: selected, truncated };
}

/** Stable label the model must echo back as `sourceId`. */
export function formatGenerationSourceId(index: number): string {
  return `S${String(index + 1).padStart(4, "0")}`;
}

/**
 * Rows kept by the zero-based stride sampler for one material. The database
 * predicate in `getCourseGenerationSources` uses the same arithmetic; keep
 * them in sync. The result never exceeds `perMaterial`.
 */
export function sampledSourceRowCount(sourceCount: number, perMaterial: number): number {
  if (sourceCount <= 0 || perMaterial <= 0) return 0;
  const stride = Math.max(1, Math.ceil(sourceCount / perMaterial));
  return Math.ceil(sourceCount / stride);
}

/**
 * Spread sources across materials so one large document cannot fill the whole
 * prompt. Material order is the caller's query order, and each round takes one
 * source from every material that still has one.
 */
function interleaveGenerationSources(sources: CourseGenerationSource[]): CourseGenerationSource[] {
  const groups = new Map<string, CourseGenerationSource[]>();
  for (const source of sources) {
    const group = groups.get(source.materialId) ?? [];
    group.push(source);
    groups.set(source.materialId, group);
  }

  const ordered: CourseGenerationSource[] = [];
  const maxGroupSize = Math.max(0, ...Array.from(groups.values(), (group) => group.length));
  for (let round = 0; round < maxGroupSize; round += 1) {
    for (const group of groups.values()) {
      const source = group[round];
      if (source) ordered.push(source);
    }
  }

  return ordered;
}

/**
 * Select course-wide generation sources within one prompt budget. Sources are
 * interleaved by material, and `overheadFor` must cover the untrusted-material
 * wrapper and citation label the prompt builder adds around each source.
 *
 * A source that crosses the budget is truncated; later sources are omitted.
 * `truncated` tells the prompt builder to say the library was only partially
 * included.
 */
export function selectCourseSourcesForGeneration(
  sources: CourseGenerationSource[],
  maxChars: number,
  overheadFor: (source: CourseGenerationSource, sourceId: string) => number,
): { sources: SelectedCourseGenerationSource[]; truncated: boolean } {
  const budget = Math.max(0, maxChars);
  const ordered = interleaveGenerationSources(sources);
  const selected: SelectedCourseGenerationSource[] = [];
  let used = 0;
  let truncated = false;

  for (let index = 0; index < ordered.length; index += 1) {
    if (used >= budget) {
      truncated = true;
      break;
    }

    const source = ordered[index]!;
    const content = normalizeGenerationContent(source.content);
    if (!content) continue;

    const sourceId = formatGenerationSourceId(index);
    const overhead = Math.max(0, overheadFor(source, sourceId));
    const separator = selected.length > 0 ? SOURCE_SEPARATOR_CHARS : 0;
    const allowed = Math.max(0, budget - used - overhead - separator);
    if (allowed === 0) {
      truncated = true;
      break;
    }

    if (content.length <= allowed) {
      selected.push({ ...source, sourceId, content, truncated: false });
      used += content.length + overhead + separator;
      continue;
    }

    const clipped = truncateGenerationContent(content, allowed);
    if (!clipped) {
      truncated = true;
      break;
    }

    selected.push({ ...source, sourceId, content: clipped, truncated: true });
    truncated = true;
    break;
  }

  return { sources: selected, truncated };
}

/**
 * Narrow course-wide generation sources to one material. The caller has
 * already scoped every row to the authenticated user and course, so this is a
 * presentation filter, not an authorization check.
 */
export function filterGenerationSourcesByMaterial(
  sources: CourseGenerationSource[],
  materialId: string | null,
): CourseGenerationSource[] {
  if (!materialId) return sources;
  return sources.filter((source) => source.materialId === materialId);
}
