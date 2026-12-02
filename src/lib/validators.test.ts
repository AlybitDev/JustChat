import { describe, expect, it } from "vitest";

import {
  chatSchema,
  createCourseSchema,
  createFolderSchema,
  createModelSchema,
  createProviderSchema,
  hasModelContextRoom,
  studyModeSchema,
  updateConversationSchema,
  updateCourseSchema,
  updateFolderSchema,
  updateModelSchema,
  updateProviderSchema,
} from "./validators";

describe("create schemas apply defaults", () => {
  it("fills provider defaults", () => {
    const parsed = createProviderSchema.parse({
      name: "OpenAI",
      type: "openai",
    });
    expect(parsed).toEqual({
      name: "OpenAI",
      type: "openai",
      baseUrl: "",
      apiKey: "",
      enabled: true,
    });
  });

  it("fills model defaults", () => {
    const parsed = createModelSchema.parse({
      providerId: "00000000-0000-4000-8000-000000000000",
      providerModelId: "model-id",
      displayName: "Model",
      contextWindow: 32000,
      maxOutputTokens: 2048,
    });
    expect(parsed.supportsVision).toBe(false);
    expect(parsed.supportsDeepThinking).toBe(false);
    expect(parsed.isDefault).toBe(false);
    expect(parsed.enabled).toBe(true);
    expect(parsed.fastThinkingEffort).toBe("low");
    expect(parsed.deepThinkingEffort).toBe("high");
  });
});

describe("model context validation", () => {
  it("requires room for input, output, and the system reserve", () => {
    expect(hasModelContextRoom(32000, 8192)).toBe(true);
    expect(hasModelContextRoom(2048, 2048)).toBe(false);
    expect(hasModelContextRoom(8192, 8192)).toBe(false);
    expect(hasModelContextRoom(9472, 8192)).toBe(true);
  });
});

describe("course schemas", () => {
  it("trims the name and defaults the description", () => {
    const parsed = createCourseSchema.parse({ name: "  Linear algebra  " });
    expect(parsed).toEqual({ name: "Linear algebra", description: "" });
  });

  it("accepts a nullable folder id", () => {
    expect(createCourseSchema.parse({ name: "Maths", folderId: null }).folderId).toBeNull();
    expect(
      createCourseSchema.parse({
        name: "Maths",
        folderId: "00000000-0000-4000-8000-000000000000",
      }).folderId,
    ).toBe("00000000-0000-4000-8000-000000000000");
  });

  it("rejects an empty course name", () => {
    expect(createCourseSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("rejects NUL characters in course text", () => {
    expect(createCourseSchema.safeParse({ name: "Algebra\u0000II" }).success).toBe(false);
    expect(
      createCourseSchema.safeParse({ name: "Algebra", description: "Notes\u0000here" }).success,
    ).toBe(false);
  });

  it("does not inject defaults into an update", () => {
    const parsed = updateCourseSchema.parse({ description: "Eigenvalues" });
    expect(parsed).toEqual({ description: "Eigenvalues" });
    expect(parsed).not.toHaveProperty("name");
  });
});

describe("folder schemas", () => {
  it("requires a scope and trims the name", () => {
    expect(createFolderSchema.parse({ name: "  Mathematics  ", scope: "course" })).toEqual({
      name: "Mathematics",
      scope: "course",
    });
    expect(createFolderSchema.safeParse({ name: "Mathematics" }).success).toBe(false);
    expect(createFolderSchema.safeParse({ name: "Mathematics", scope: "mixed" }).success).toBe(
      false,
    );
  });

  it("rejects empty or NUL names", () => {
    expect(createFolderSchema.safeParse({ name: "   ", scope: "chat" }).success).toBe(false);
    expect(createFolderSchema.safeParse({ name: "Ma\u0000ths", scope: "course" }).success).toBe(
      false,
    );
  });

  it("requires at least one field on update", () => {
    expect(updateFolderSchema.safeParse({}).success).toBe(false);
    expect(updateFolderSchema.parse({ name: "History" })).toEqual({ name: "History" });
  });
});

describe("conversation update schema", () => {
  it("accepts a title, a folder, or both", () => {
    expect(updateConversationSchema.parse({ title: "Renamed" })).toEqual({
      title: "Renamed",
    });
    expect(updateConversationSchema.parse({ folderId: null })).toEqual({ folderId: null });
    expect(
      updateConversationSchema.parse({
        title: "Renamed",
        folderId: "00000000-0000-4000-8000-000000000000",
      }),
    ).toEqual({
      title: "Renamed",
      folderId: "00000000-0000-4000-8000-000000000000",
    });
  });

  it("rejects an empty update", () => {
    expect(updateConversationSchema.safeParse({}).success).toBe(false);
  });
});

describe("chat schema", () => {
  it("leaves course and mode validation to the new-chat path", () => {
    const parsed = chatSchema.parse({ content: "Explain eigenvectors" });
    expect(parsed.mode).toBeUndefined();
    expect(parsed.courseId).toBeUndefined();

    const malformedFollowUp = chatSchema.parse({ mode: "lecture", courseId: "not-a-uuid" });
    expect(malformedFollowUp.mode).toBe("lecture");
  });

  it("validates study modes separately", () => {
    for (const mode of ["tutor", "explain", "quiz", "summarize"] as const) {
      expect(studyModeSchema.parse(mode)).toBe(mode);
    }
    expect(studyModeSchema.safeParse("lecture").success).toBe(false);
  });
});

describe("update schemas do not inject defaults", () => {
  it("only returns the provided provider fields", () => {
    const parsed = updateProviderSchema.parse({ name: "Renamed" });
    expect(parsed).toEqual({ name: "Renamed" });
    expect(parsed).not.toHaveProperty("enabled");
    expect(parsed).not.toHaveProperty("baseUrl");
  });

  it("only returns the provided model fields", () => {
    const parsed = updateModelSchema.parse({ supportsDeepThinking: true });
    expect(parsed).toEqual({ supportsDeepThinking: true });
    expect(parsed).not.toHaveProperty("isDefault");
    expect(parsed).not.toHaveProperty("supportsVision");
    expect(parsed).not.toHaveProperty("enabled");
  });
});
