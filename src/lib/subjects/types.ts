import type { ToolSet } from "ai";

/**
 * Shared tool-pack contract. The chat route is subject-agnostic: a pack decides
 * which deterministic tools a model may call, contributes its system-prompt
 * section, and stays off unless the deployment enables it and the model
 * supports tool calling.
 *
 * Keep every pack additive. A pack may add tools and prompt text; it must not
 * change another pack's behavior, read private course material, or trust model
 * output as a verified result.
 */
export type SubjectPackId = "math" | "physics";

export type SubjectToolPack = {
  /** Stable ID used in logs, headers, and configuration. */
  id: SubjectPackId;
  /**
   * Whether the pack's prerequisite context is available. This is not the
   * deployment gate; the caller combines it with app settings and model
   * capabilities.
   */
  isAvailable: boolean;
  /** Deterministic tools the model may call. */
  tools: ToolSet;
  /** Prompt rules for exactly the tools above. */
  prompt: string;
  /**
   * Provider steps this pack's tool loop may use. Packs share one ceiling in
   * the chat route; the largest requested ceiling wins so adding a pack cannot
   * silently shorten another pack's loop.
   */
  maxSteps?: number;
};

/**
 * Merge enabled packs into one tool set and prompt section. Later packs win on
 * a tool-name collision, so give every tool a subject-specific name.
 */
export function combineSubjectToolPacks(packs: readonly SubjectToolPack[]): {
  tools: ToolSet;
  prompt: string;
  maxSteps: number | null;
} {
  const enabled = packs.filter((pack) => pack.isAvailable);
  const tools: ToolSet = {};
  for (const pack of enabled) {
    Object.assign(tools, pack.tools);
  }

  const prompt = enabled
    .map((pack) => pack.prompt.trim())
    .filter(Boolean)
    .join(" ");
  const maxSteps = enabled.reduce<number | null>(
    (current, pack) =>
      pack.maxSteps === undefined ? current : Math.max(current ?? 0, pack.maxSteps),
    null,
  );

  return { tools, prompt, maxSteps };
}

/**
 * Assert that no two enabled packs claim the same tool name. A silent
 * `Object.assign` collision would make one pack's tool unreachable, so tests
 * catch it here instead of in a live chat.
 */
export function findToolNameCollisions(packs: readonly SubjectToolPack[]): string[] {
  const seen = new Set<string>();
  const collisions = new Set<string>();
  for (const pack of packs) {
    if (!pack.isAvailable) continue;
    for (const name of Object.keys(pack.tools)) {
      if (seen.has(name)) collisions.add(name);
      seen.add(name);
    }
  }
  return [...collisions].sort();
}
