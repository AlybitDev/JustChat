import { tool, type ToolSet } from "ai";

import {
  dimensionCheckInputSchema,
  MAX_PHYSICS_RESULTS_PER_MESSAGE,
  vectorInputSchema,
  vectorMathInputSchema,
  type DimensionCheckResult,
  type PhysicsResult,
  type VectorResult,
} from "@/lib/subjects/physics/contract";
import {
  checkDimension,
  computeVectorOperation,
  describeVector,
  PhysicsError,
} from "@/lib/subjects/physics/physics";
import type { SubjectToolPack } from "@/lib/subjects/types";

const VECTOR_INPUT_RULES = [
  "Use plain ASCII expressions, not LaTeX, and never invent a computed vector.",
  'For kind "magnitude_angle", give magnitude and angleDegrees (measured from the positive first axis toward the second) and dimension 2 or 3.',
  'For kind "components", give one component per dimension.',
].join(" ");

const DESCRIBE_VECTOR_DESCRIPTION = [
  "Resolve a 2D or 3D vector into stored rectangular components, magnitude, and angle.",
  "Use this when you need the components or magnitude of a vector given as a magnitude and angle, or the magnitude and angle of given components.",
  VECTOR_INPUT_RULES,
  `Call at most ${MAX_PHYSICS_RESULTS_PER_MESSAGE} physics tools per answer in total.`,
].join(" ");

const VECTOR_MATH_DESCRIPTION = [
  "Add, subtract, scale, dot, or cross two vectors and store the computed result.",
  "Use this instead of doing vector arithmetic yourself. Both vectors must have the same dimension, and the cross product needs 3D vectors.",
  VECTOR_INPUT_RULES,
  "A stored dot result is a scalar; a stored cross result is a 3D vector.",
  `Call at most ${MAX_PHYSICS_RESULTS_PER_MESSAGE} physics tools per answer in total.`,
].join(" ");

const DIMENSION_CHECK_DESCRIPTION = [
  'Check whether two expressions are numerically equal at substituted values, for example left "m*g" and right "F" with {"m": 2, "g": 9.81, "F": 19.62}.',
  "Use it to check a substituted physics relation or proposed numeric result.",
  "Pass both sides as plain ASCII expressions, not LaTeX.",
  "A passing check covers only the substituted values. It does not prove a symbolic identity, dimensional consistency for every value, or that a derivation is valid.",
  "Never call a relation verified unless check_dimension returns verified true.",
  `Call at most ${MAX_PHYSICS_RESULTS_PER_MESSAGE} physics tools per answer in total.`,
].join(" ");

export type PhysicsPackOptions = {
  onVectorCreated?: (result: VectorResult) => void;
  onCheckCreated?: (result: DimensionCheckResult) => void;
};

/**
 * The physics pack: vector resolution, vector arithmetic, and numeric
 * dimension checks. Every value comes from the app's own deterministic
 * helpers; the model supplies only the inputs.
 */
export function createPhysicsPack(
  options: PhysicsPackOptions = {},
  isAvailable = true,
): SubjectToolPack {
  let attempted = 0;

  function createResult<T extends PhysicsResult>(factory: () => T, onCreated: (result: T) => void) {
    if (attempted >= MAX_PHYSICS_RESULTS_PER_MESSAGE) {
      return {
        error: `At most ${MAX_PHYSICS_RESULTS_PER_MESSAGE} physics results can be produced in one answer.`,
      };
    }

    attempted += 1;

    try {
      const result = factory();
      onCreated(result);
      return { result };
    } catch (error) {
      if (error instanceof PhysicsError) return { error: error.message };

      console.error(
        "[physics] failed to compute a result",
        error instanceof Error ? error.name : "unknown error",
      );
      return { error: "The physics calculation failed. Check the input and try again." };
    }
  }

  const tools: ToolSet = {
    describe_vector: tool({
      description: DESCRIBE_VECTOR_DESCRIPTION,
      inputSchema: vectorInputSchema,
      execute: async (input) =>
        createResult(
          () => describeVector(input),
          (result) => options.onVectorCreated?.(result),
        ),
    }),
    vector_math: tool({
      description: VECTOR_MATH_DESCRIPTION,
      inputSchema: vectorMathInputSchema,
      execute: async (input) =>
        createResult(
          () => computeVectorOperation(input),
          (result) => options.onVectorCreated?.(result),
        ),
    }),
    check_dimension: tool({
      description: DIMENSION_CHECK_DESCRIPTION,
      inputSchema: dimensionCheckInputSchema,
      execute: async (input) =>
        createResult(
          () => checkDimension(input),
          (result) => options.onCheckCreated?.(result),
        ),
    }),
  };

  return {
    id: "physics",
    isAvailable,
    tools,
    prompt: PHYSICS_PACK_PROMPT,
    maxSteps: 4,
  };
}

export const PHYSICS_PACK_PROMPT = [
  "When a physics question needs a vector or a numeric relation checked, use the physics tools instead of computing it yourself.",
  "describe_vector resolves a vector into components, magnitude, and angle. vector_math adds, subtracts, scales, dots, or crosses vectors.",
  "check_dimension verifies that two expressions are numerically equal at the values you substitute.",
  "A passing check covers only those substituted values. It does not prove a symbolic identity, a derivation, or dimensional consistency for every value, so never describe one as verified beyond that.",
  "Use plain ASCII, not LaTeX, in tool arguments, and never invent a vector or a checked value.",
].join(" ");
