"use client";

import { Check, Copy } from "lucide-react";
import { isValidElement, useMemo, useState, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { toast } from "sonner";

import { CitationChip } from "@/components/chat/citation-chip";
import { Button } from "@/components/ui/button";
import {
  CITATION_HREF_PREFIX,
  citationStatusByDisplay,
  linkMaterialCitations,
  resolveCitationChipStatus,
} from "@/lib/markdown/citations";
import { normalizeDisplayMath } from "@/lib/markdown/math";
import type { MessageCitation } from "@/lib/study/citation-contract";

function nodeToText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return nodeToText(node.props.children);
  return "";
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const text = nodeToText(children).replace(/\n$/, "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy the code");
    }
  }

  return (
    <div className="group relative my-3">
      <Button
        aria-label="Copy code"
        className="absolute top-2 right-2 size-7 bg-white/10 text-white opacity-100 transition hover:bg-white/20 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
        onClick={copy}
        size="icon"
        type="button"
        variant="ghost"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </Button>
      <pre>{children}</pre>
    </div>
  );
}

const baseComponents: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  img: ({ alt }) => (
    <span className="text-muted-foreground text-xs">[Remote image: {alt || "unnamed"}]</span>
  ),
};

// remark-math marks display math with `math-display` on the generated <code>
// element. The default sanitizer keeps `language-*` classes but drops that
// marker, so rehype-katex would render display equations inline. Preserve only
// the two math markers and keep the rest of the default schema intact.
const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), ["className", "math-inline", "math-display"]],
  },
};

export function Markdown({
  children,
  citations = [],
}: {
  children: string;
  citations?: MessageCitation[];
}) {
  const content = useMemo(
    () => linkMaterialCitations(normalizeDisplayMath(children), citations),
    [children, citations],
  );
  const statusByDisplay = useMemo(() => citationStatusByDisplay(citations), [citations]);
  const components = useMemo<Components>(
    () => ({
      ...baseComponents,
      a: ({ children: linkChildren, href }) => {
        const displayLabel = nodeToText(linkChildren);
        const status = resolveCitationChipStatus(href, displayLabel, statusByDisplay);
        if (status) {
          return <CitationChip verified={status === "verified"}>{linkChildren}</CitationChip>;
        }

        // A model-authored citation fragment is not a source without metadata.
        if (href?.startsWith(CITATION_HREF_PREFIX)) {
          return <span>{linkChildren}</span>;
        }

        return (
          <a href={href} rel="noreferrer" target="_blank">
            {linkChildren}
          </a>
        );
      },
    }),
    [statusByDisplay],
  );

  return (
    <div className="markdown-body">
      <ReactMarkdown
        components={components}
        rehypePlugins={[
          [rehypeSanitize, sanitizeSchema],
          [rehypeKatex, { throwOnError: false, strict: "ignore", trust: false }],
        ]}
        remarkPlugins={[remarkGfm, remarkMath]}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
