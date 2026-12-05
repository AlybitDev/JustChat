import { describe, expect, it } from "vitest";

import {
  chatSchema,
  conversationTitleSchema,
  createCourseSchema,
  createFolderSchema,
  createQuizAttemptSchema,
  createStudyPlanItemSchema,
  createStudySetSchema,
  hasModelContextRoom,
  messageCitationSchema,
  messageCitationsSchema,
  registerSchema,
  studyModeSchema,
  generateStudyPlanSchema,
  studyPlanSettingsSchema,
  updateConversationSchema,
  updateCourseSchema,
  updateFolderSchema,
  updateStudyPlanItemSchema,
} from "./validators";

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

  it("rejects lone UTF-16 surrogates in course text", () => {
    expect(createCourseSchema.safeParse({ name: "Algebra\uD800II" }).success).toBe(false);
    expect(
      createCourseSchema.safeParse({ name: "Algebra", description: "Notes\uDC00here" }).success,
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

  it("rejects empty, NUL, or lone-surrogate names", () => {
    expect(createFolderSchema.safeParse({ name: "   ", scope: "chat" }).success).toBe(false);
    expect(createFolderSchema.safeParse({ name: "Ma\u0000ths", scope: "course" }).success).toBe(
      false,
    );
    expect(createFolderSchema.safeParse({ name: "Ma\uD800ths", scope: "course" }).success).toBe(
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

  it("rejects unstorable title text", () => {
    expect(conversationTitleSchema.safeParse({ title: "Bad\u0000title" }).success).toBe(false);
    expect(conversationTitleSchema.safeParse({ title: "Bad\uD800title" }).success).toBe(false);
    expect(updateConversationSchema.safeParse({ title: "Bad\u0000title" }).success).toBe(false);
    expect(updateConversationSchema.safeParse({ title: "Bad\uDC00title" }).success).toBe(false);
  });

  it("accepts ordinary Unicode titles", () => {
    expect(conversationTitleSchema.parse({ title: "  Grüße 数学 😀  " })).toEqual({
      title: "Grüße 数学 😀",
    });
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

  it("rejects unstorable message text", () => {
    expect(chatSchema.safeParse({ content: "hello\u0000world" }).success).toBe(false);
    expect(chatSchema.safeParse({ content: "hello\uD800world" }).success).toBe(false);
    expect(chatSchema.safeParse({ content: "hello\uDC00world" }).success).toBe(false);
  });

  it("accepts ordinary Unicode message text", () => {
    expect(chatSchema.parse({ content: "Grüße 数学 😀" }).content).toBe("Grüße 数学 😀");
  });
});

describe("registration schema", () => {
  const base = {
    email: "invitee@example.com",
    password: "long-enough-password",
    inviteToken: "invite-token-value-long-enough",
  };

  it("trims and accepts an ordinary Unicode name", () => {
    expect(registerSchema.parse({ ...base, name: "  Ada Lovelace  " }).name).toBe("Ada Lovelace");
    expect(registerSchema.parse({ ...base, name: "Grüße 数学 😀" }).name).toBe("Grüße 数学 😀");
  });

  it("rejects unstorable names", () => {
    expect(registerSchema.safeParse({ ...base, name: "Bad\u0000Name" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, name: "Bad\uD800Name" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, name: "Bad\uDC00Name" }).success).toBe(false);
  });
});

describe("study generation schemas", () => {
  const materialId = "00000000-0000-4000-8000-000000000001";

  it("defaults to flashcards and accepts a quiz", () => {
    expect(createStudySetSchema.parse({ materialId }).kind).toBe("flashcard");
    expect(createStudySetSchema.parse({ materialId, kind: "quiz" }).kind).toBe("quiz");
    expect(createStudySetSchema.safeParse({ materialId, kind: "deck" }).success).toBe(false);
  });

  it("requires a material for material scope but not for course scope", () => {
    expect(createStudySetSchema.parse({ materialId }).scope).toBe("material");
    expect(createStudySetSchema.safeParse({}).success).toBe(false);
    expect(createStudySetSchema.safeParse({ scope: "course" }).success).toBe(true);
    expect(createStudySetSchema.parse({ scope: "course", materialId }).materialId).toBe(materialId);
    expect(createStudySetSchema.safeParse({ scope: "library" }).success).toBe(false);
  });

  it("caps a quiz choice index at the supported maximum", () => {
    const attemptId = "00000000-0000-4000-8000-000000000003";
    const questionId = "00000000-0000-4000-8000-000000000002";

    expect(
      createQuizAttemptSchema.safeParse({
        attemptId,
        answers: [{ questionId, selectedIndex: 5 }],
      }).success,
    ).toBe(true);
    expect(
      createQuizAttemptSchema.safeParse({
        attemptId,
        answers: [{ questionId, selectedIndex: 6 }],
      }).success,
    ).toBe(false);
    expect(
      createQuizAttemptSchema.safeParse({
        answers: [{ questionId, selectedIndex: 0 }],
      }).success,
    ).toBe(false);

    const parsed = createQuizAttemptSchema.parse({
      attemptId: "00000000-0000-4000-8000-00000000000A",
      answers: [{ questionId: "00000000-0000-4000-8000-00000000000B", selectedIndex: 0 }],
    });
    expect(parsed.attemptId).toBe("00000000-0000-4000-8000-00000000000a");
    expect(parsed.answers[0]?.questionId).toBe("00000000-0000-4000-8000-00000000000b");
  });
});

describe("message citation schema", () => {
  const citation = {
    label: "[notes.pdf, p. 3]",
    filename: "notes.pdf",
    pageNumber: 3,
    materialId: "00000000-0000-4000-8000-000000000001",
    status: "verified",
  } as const;

  it("accepts a verified citation", () => {
    expect(messageCitationSchema.safeParse(citation).success).toBe(true);
    expect(messageCitationsSchema.safeParse([citation]).success).toBe(true);
  });

  it("requires a material for a verified citation", () => {
    expect(
      messageCitationSchema.safeParse({
        ...citation,
        materialId: null,
      }).success,
    ).toBe(false);
  });

  it("allows an unverified citation without a material", () => {
    expect(
      messageCitationSchema.safeParse({
        ...citation,
        materialId: null,
        status: "unverified",
      }).success,
    ).toBe(true);
  });

  it("rejects NUL characters and out-of-range pages", () => {
    expect(
      messageCitationSchema.safeParse({
        ...citation,
        filename: "notes\u0000.pdf",
      }).success,
    ).toBe(false);
    expect(
      messageCitationSchema.safeParse({
        ...citation,
        pageNumber: 0,
      }).success,
    ).toBe(false);
  });
});
describe("study plan schemas", () => {
  it("accepts a real exam date", () => {
    expect(studyPlanSettingsSchema.parse({ examDate: " 2026-12-20 " })).toEqual({
      examDate: "2026-12-20",
    });
    expect(studyPlanSettingsSchema.safeParse({ examDate: "2026-02-31" }).success).toBe(false);
  });

  it("requires a described item with a title and date", () => {
    const parsed = createStudyPlanItemSchema.parse({
      title: "  Read chapter 5  ",
      date: "2026-12-06",
      chapter: "  Integration  ",
    });
    expect(parsed).toEqual({
      title: "Read chapter 5",
      description: "",
      chapter: "Integration",
      date: "2026-12-06",
    });
    expect(createStudyPlanItemSchema.safeParse({ title: "   ", date: "2026-12-06" }).success).toBe(
      false,
    );
  });

  it("requires a material for a page range", () => {
    expect(
      createStudyPlanItemSchema.safeParse({
        title: "Read",
        date: "2026-12-06",
        pageStart: 1,
        pageEnd: 4,
      }).success,
    ).toBe(false);
    expect(
      createStudyPlanItemSchema.safeParse({
        title: "Read",
        date: "2026-12-06",
        materialId: "00000000-0000-4000-8000-000000000001",
        pageStart: 1,
        pageEnd: 4,
      }).success,
    ).toBe(true);
  });

  it("treats empty page inputs as an absent page range", () => {
    const parsed = createStudyPlanItemSchema.parse({
      title: "Read",
      date: "2026-12-06",
      materialId: "00000000-0000-4000-8000-000000000001",
      pageStart: null,
      pageEnd: null,
    });
    expect(parsed.pageStart).toBeUndefined();
    expect(parsed.pageEnd).toBeUndefined();
  });

  it("turns a lone last page into a single-page range", () => {
    const parsed = createStudyPlanItemSchema.parse({
      title: "Read",
      date: "2026-12-06",
      materialId: "00000000-0000-4000-8000-000000000001",
      pageEnd: 8,
    });
    expect(parsed.pageStart).toBe(8);
    expect(parsed.pageEnd).toBe(8);
  });

  it("rejects a reversed page range", () => {
    expect(
      createStudyPlanItemSchema.safeParse({
        title: "Read",
        date: "2026-12-06",
        materialId: "00000000-0000-4000-8000-000000000001",
        pageStart: 8,
        pageEnd: 2,
      }).success,
    ).toBe(false);
  });

  it("allows completion-only updates but rejects an empty update", () => {
    expect(updateStudyPlanItemSchema.safeParse({ completed: false }).success).toBe(true);
    expect(updateStudyPlanItemSchema.safeParse({}).success).toBe(false);
    expect(updateStudyPlanItemSchema.safeParse({ chapter: null }).success).toBe(true);
  });

  it("defaults AI instructions and accepts an optional material", () => {
    expect(generateStudyPlanSchema.parse({})).toEqual({ instructions: "" });
    expect(generateStudyPlanSchema.safeParse({ instructions: "x".repeat(501) }).success).toBe(
      false,
    );
  });
});
