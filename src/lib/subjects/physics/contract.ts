/**
 * Shared physics contract: limits, Zod input schemas, and stored result
 * schemas. This module contains no evaluation logic so client-side response
 * validation stays small.
 */

import { z } from "zod";

import { MAX_CHECK_VARIABLES, normalizeCheckVariableName } from "@/lib/math/check-variables";
import { MAX_UNIT_EXPRESSION_LENGTH } from "@/lib/math/dimension";

export const PHYSICS_RESULT_VERSION = 1;
export const MAX_PHYSICS_RESULTS_PER_MESSAGE = 4;
export const MAX_VECTOR_COMPONENTS = 6;
export const MAX_VECTOR_DIMENSION = 6;
export const MAX_VECTOR_MAGNITUDE = 1e12;
export const MAX_PHYSICS_EXPRESSION_LENGTH = 400;

export const PHYSICS_VECTOR_KINDS = ["magnitude_angle", "components"] as const;

export const vectorInputSchema = z
  .object({
    /** 2D or 3D. Higher dimensions make no sense for angles. */
    dimension: z.union([z.literal(2), z.literal(3)]),
    kind: z.enum(PHYSICS_VECTOR_KINDS),
    /**
     * `magnitude_angle`: magnitude and one angle per plane, in degrees.
     * `components`: one finite component per dimension.
     */
    magnitude: z.number().finite().min(0).max(MAX_VECTOR_MAGNITUDE).optional(),
    angleDegrees: z.number().finite().min(-360).max(360).optional(),
    components: z
      .array(z.number().finite().min(-MAX_VECTOR_MAGNITUDE).max(MAX_VECTOR_MAGNITUDE))
      .min(1)
      .max(MAX_VECTOR_COMPONENTS)
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.kind === "magnitude_angle") {
      if (value.magnitude === undefined) {
        context.addIssue({
          code: "custom",
          path: ["magnitude"],
          message: "Give the magnitude",
        });
      }
      if (value.angleDegrees === undefined) {
        context.addIssue({
          code: "custom",
          path: ["angleDegrees"],
          message: "Give the angle in degrees",
        });
      }
      if (value.components !== undefined) {
        context.addIssue({
          code: "custom",
          path: ["components"],
          message: "Magnitude-angle input does not take components",
        });
      }
      return;
    }

    if (!value.components || value.components.length !== value.dimension) {
      context.addIssue({
        code: "custom",
        path: ["components"],
        message: `Give exactly ${value.dimension} components`,
      });
    }
  });

export type PhysicsVectorInput = z.infer<typeof vectorInputSchema>;

export const vectorOperationSchema = z.enum(["add", "subtract", "scale", "dot", "cross"]);
export type VectorOperation = z.infer<typeof vectorOperationSchema>;

export const vectorMathInputSchema = z
  .object({
    operation: vectorOperationSchema,
    /** `a` is always required. `b` is required for add, subtract, dot, and cross. */
    a: vectorInputSchema,
    b: vectorInputSchema.optional(),
    /** Only for `scale`, and required there. */
    scalar: z.number().finite().min(-MAX_VECTOR_MAGNITUDE).max(MAX_VECTOR_MAGNITUDE).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.operation === "scale") {
      if (value.scalar === undefined) {
        context.addIssue({ code: "custom", path: ["scalar"], message: "Give a scalar" });
      }
      if (value.b !== undefined) {
        context.addIssue({
          code: "custom",
          path: ["b"],
          message: "Scaling takes one vector",
        });
      }
      return;
    }

    if (!value.b) {
      context.addIssue({
        code: "custom",
        path: ["b"],
        message: `${value.operation} needs a second vector`,
      });
    }
  });

export type VectorMathInput = z.infer<typeof vectorMathInputSchema>;

export const dimensionCheckInputSchema = z
  .object({
    /** Expressions in the variables declared in `variables`, for example "m*g". */
    left: z.string().trim().min(1).max(MAX_PHYSICS_EXPRESSION_LENGTH),
    right: z.string().trim().min(1).max(MAX_PHYSICS_EXPRESSION_LENGTH),
    /** Substituted finite values, for example { "m": 2, "g": 9.81 }. */
    variables: z
      .record(
        // Do not trim the key: two keys that differ only by spaces would then
        // collapse into one record entry and silently drop a supplied value.
        z
          .string()
          .min(1)
          .max(32)
          .refine((name) => !/[^A-Za-z0-9_]/.test(name), {
            message: "Use letters, numbers, and underscores for variable names",
          }),
        z.number().finite(),
      )
      .refine((record) => Object.keys(record).length <= MAX_CHECK_VARIABLES, {
        message: `At most ${MAX_CHECK_VARIABLES} variables are supported`,
      })
      .optional()
      .default({}),
    /**
     * Unit per variable, for example { "m": "kg", "g": "m/s^2" }. Supplying a
     * unit for every variable turns the numeric check into a dimensional
     * analysis as well; supplying none keeps it numeric-only.
     */
    units: z
      .record(
        z
          .string()
          .min(1)
          .max(32)
          .refine((name) => !/[^A-Za-z0-9_]/.test(name), {
            message: "Use letters, numbers, and underscores for variable names",
          }),
        z.string().trim().min(1).max(MAX_UNIT_EXPRESSION_LENGTH),
      )
      .refine((record) => Object.keys(record).length <= MAX_CHECK_VARIABLES, {
        message: `At most ${MAX_CHECK_VARIABLES} units are supported`,
      })
      .optional()
      .default({}),
  })
  .strict()
  .superRefine((value, context) => {
    // Normalize both sides with the one variable-name rule, so `X` and `x` are
    // the same variable here exactly as they are during evaluation. The record
    // key schema checks characters only, so reserved names are rejected here
    // rather than left to fail later in the evaluator.
    const normalize = (names: string[], path: "variables" | "units") => {
      const normalized = new Set<string>();
      const rejected = new Set<string>();

      for (const name of names) {
        try {
          normalized.add(normalizeCheckVariableName(name));
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "This variable name cannot be used";
          context.addIssue({ code: "custom", path: [path, name], message });
          rejected.add(name);
        }
      }

      return { normalized, rejected };
    };

    const variables = normalize(Object.keys(value.variables), "variables");
    const units = normalize(Object.keys(value.units), "units");

    // A normalization failure already explains what is wrong with that key, so
    // skip the coverage checks that would otherwise report it as "extra".
    if (variables.rejected.size > 0 || units.rejected.size > 0) return;

    // No units means a numeric-only check. Only require a unit for every
    // variable once the caller has opted into dimensional analysis.
    if (Object.keys(value.units).length === 0) return;

    const missing = [...variables.normalized].filter((name) => !units.normalized.has(name));
    const extra = [...units.normalized].filter((name) => !variables.normalized.has(name));

    if (missing.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["units"],
        message: `Supply a unit for every variable; missing ${missing.join(", ")}`,
      });
    }
    if (extra.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["units"],
        message: `These units name no substituted variable: ${extra.join(", ")}`,
      });
    }
    if (units.normalized.size !== Object.keys(value.units).length) {
      context.addIssue({
        code: "custom",
        path: ["units"],
        message: "Two unit keys resolve to the same variable name",
      });
    }
  });

export type DimensionCheckInput = z.infer<typeof dimensionCheckInputSchema>;

/**
 * Dimensional analysis of the two sides. `consistent` is true only when the
 * app derived matching base dimensions from the supplied units; `left` and
 * `right` are the reduced dimensions, and `null` means no units were supplied.
 */
export const dimensionAnalysisSchema = z
  .object({
    left: z.string().min(1).max(120),
    right: z.string().min(1).max(120),
    consistent: z.boolean(),
    /** Units the app actually resolved, keyed by normalized variable name. */
    units: z.record(z.string().max(32), z.string().min(1).max(MAX_UNIT_EXPRESSION_LENGTH)),
  })
  .strict();

export type DimensionAnalysis = z.infer<typeof dimensionAnalysisSchema>;

/**
 * A checked dimension result. `verified` is true only when the app proved the
 * numeric equality at the substituted values; the symbolic dimension is
 * reported separately and never guessed.
 */
export const dimensionCheckResultSchema = z
  .object({
    kind: z.literal("dimension_check"),
    version: z.literal(PHYSICS_RESULT_VERSION),
    left: z.string().min(1).max(MAX_PHYSICS_EXPRESSION_LENGTH),
    right: z.string().min(1).max(MAX_PHYSICS_EXPRESSION_LENGTH),
    leftValue: z.number().finite(),
    rightValue: z.number().finite(),
    relativeDifference: z.number().finite().min(0),
    variables: z.record(z.string().max(32), z.number().finite()),
    verified: z.boolean(),
    /** Present only when the caller supplied a unit for every variable. */
    dimensionAnalysis: dimensionAnalysisSchema.nullable().default(null),
  })
  .strict();

export const vectorResultSchema = z
  .object({
    kind: z.literal("vector"),
    version: z.literal(PHYSICS_RESULT_VERSION),
    operation: z.union([vectorOperationSchema, z.literal("magnitude_angle")]),
    dimension: z.union([z.literal(2), z.literal(3)]),
    components: z.array(z.number().finite()).length(2).or(z.array(z.number().finite()).length(3)),
    magnitude: z.number().finite().min(0),
    /** Angle from the positive first axis toward the second, in degrees. */
    angleDegrees: z.number().finite().min(-360).max(360),
    /** Only for `dot`. */
    dot: z.number().finite().optional(),
    /** Only for `cross`, in 3D. */
    cross: z.array(z.number().finite()).length(3).optional(),
    componentsA: z.array(z.number().finite()).optional(),
    componentsB: z.array(z.number().finite()).optional(),
    scalar: z.number().finite().optional(),
  })
  .strict();

export type VectorResult = z.infer<typeof vectorResultSchema>;

export const physicsResultSchema = z.discriminatedUnion("kind", [
  vectorResultSchema,
  dimensionCheckResultSchema,
]);

export const messageSubjectResultsSchema = z
  .array(physicsResultSchema)
  .max(MAX_PHYSICS_RESULTS_PER_MESSAGE);

export type DimensionCheckResult = z.infer<typeof dimensionCheckResultSchema>;
export type PhysicsResult = z.infer<typeof physicsResultSchema>;
