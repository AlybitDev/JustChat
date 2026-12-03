import { z } from "zod";

export const MESSAGE_CITATION_STATUSES = ["verified", "unverified"] as const;
export type MessageCitationStatus = (typeof MESSAGE_CITATION_STATUSES)[number];

export const MAX_CITATION_LABEL_CHARS = 300;
export const MAX_CITATIONS_PER_MESSAGE = 64;
export const MAX_CITATION_PAGE_NUMBER = 100_000;

const noNulCharacter = (value: string) => !value.includes("\u0000");

export const messageCitationSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1)
      .max(MAX_CITATION_LABEL_CHARS)
      .refine(noNulCharacter, "Citation label contains an invalid character"),
    filename: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .refine(noNulCharacter, "Citation filename contains an invalid character"),
    pageNumber: z.number().int().min(1).max(MAX_CITATION_PAGE_NUMBER),
    materialId: z.string().uuid().nullable(),
    status: z.enum(MESSAGE_CITATION_STATUSES),
    /** True when two materials normalize to the same label in this conversation. */
    ambiguous: z.boolean().optional(),
  })
  .superRefine((citation, context) => {
    if (citation.status === "verified" && !citation.materialId) {
      context.addIssue({
        code: "custom",
        message: "A verified citation needs a material",
        path: ["materialId"],
      });
    }
  });

export const messageCitationsSchema = z.array(messageCitationSchema).max(MAX_CITATIONS_PER_MESSAGE);

export type MessageCitation = z.infer<typeof messageCitationSchema>;
