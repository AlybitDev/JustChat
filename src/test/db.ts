import { fileURLToPath } from "node:url";

import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import { closeDb, getDb } from "@/lib/db";
import { cards, cardReviews, courses, studySets, users } from "@/lib/db/schema";
import type { CardRating, StudySetKind } from "@/types/study";

/**
 * Database integration tests only run against an explicitly named test
 * database. Unit tests never need PostgreSQL, so this variable stays unset for
 * `pnpm test`; `pnpm test:integration` skips the suite when it is missing.
 */
export const TEST_DATABASE_ENV = "JUSTCHAT_TEST_DATABASE_URL";

const TEST_EMAIL_PREFIX = "justchat-integration-";
const MIGRATIONS_FOLDER = fileURLToPath(new URL("../../drizzle", import.meta.url));

/**
 * The database postgres.js will actually open, not only the URL path. A query
 * parameter such as `?database=justchat` overrides the path, so checking the
 * pathname alone would let the suite migrate the wrong database.
 *
 * postgres.js also falls back to `PGDATABASE`; the caller must clear it so this
 * value is the effective one.
 */
function effectiveDatabaseName(parsed: URL): string {
  const override = parsed.searchParams.get("database") ?? parsed.searchParams.get("db");
  const fromPath = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  return (override ?? fromPath).trim();
}

/**
 * Read and validate the test database URL. Requiring "test" in the effective
 * database name is a deliberate guard: a mistyped variable or a query override
 * must not point the suite at a developer or production database.
 */
export function getTestDatabaseUrl(): string | null {
  const raw = process.env[TEST_DATABASE_ENV]?.trim();
  if (!raw) return null;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${TEST_DATABASE_ENV} is not a valid PostgreSQL URL.`);
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(`${TEST_DATABASE_ENV} must use the postgres or postgresql protocol.`);
  }
  if (process.env.PGDATABASE) {
    throw new Error(
      `Unset PGDATABASE before running integration tests; it can override the database in ${TEST_DATABASE_ENV}.`,
    );
  }

  const databaseName = effectiveDatabaseName(parsed);
  if (!databaseName) {
    throw new Error(`${TEST_DATABASE_ENV} must name a database.`);
  }
  if (!/test/i.test(databaseName)) {
    throw new Error(
      `${TEST_DATABASE_ENV} points at database "${databaseName}", which does not look like a test database. ` +
        'Use a dedicated database whose name contains "test".',
    );
  }

  return raw;
}

/**
 * Last-resort check after connecting. The URL guard covers the common cases;
 * this catches a server-side default or another override before any fixture or
 * migration runs.
 */
async function assertConnectedDatabase(client: postgres.Sql): Promise<void> {
  const [row] = await client<[{ name: string }]>`select current_database() as name`;
  if (!row || !/test/i.test(row.name)) {
    throw new Error(
      `Refusing to run integration tests against database "${row?.name ?? "unknown"}"; the name must contain "test".`,
    );
  }
}

/**
 * Point the app's database module at the test database, then apply the
 * committed migrations. Migrations take an advisory lock so parallel test
 * files cannot race each other while creating the schema.
 */
export async function prepareTestDatabase(url: string): Promise<void> {
  process.env.DATABASE_URL = url;

  const client = postgres(url, { max: 1 });
  try {
    await assertConnectedDatabase(client);
    await client.unsafe("select pg_advisory_lock(hashtext('justchat-integration-migrations'))");
    await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
  } finally {
    await client.unsafe("select pg_advisory_unlock(hashtext('justchat-integration-migrations'))");
    await client.end();
  }
}

export type TestUser = { id: string; email: string };

export async function createTestUser(label: string): Promise<TestUser> {
  const db = getDb();
  const [user] = await db
    .insert(users)
    .values({
      name: `Integration ${label}`,
      email: `${TEST_EMAIL_PREFIX}${label}-${crypto.randomUUID()}@example.com`,
      // These tests never authenticate, so a real Argon2 hash is unnecessary.
      passwordHash: "integration-test-not-a-password-hash",
    })
    .returning({ id: users.id, email: users.email });
  if (!user) throw new Error("Could not create a test user");
  return user;
}

export async function createTestCourse(userId: string, name: string): Promise<string> {
  const db = getDb();
  const [course] = await db
    .insert(courses)
    .values({ userId, name, description: "Integration test course" })
    .returning({ id: courses.id });
  if (!course) throw new Error("Could not create a test course");
  return course.id;
}

export async function createTestStudySet(input: {
  userId: string;
  courseId: string;
  title?: string;
  kind?: StudySetKind;
  materialFilename?: string;
}): Promise<{ id: string; title: string }> {
  const db = getDb();
  const title = input.title ?? "Integration set";
  const [set] = await db
    .insert(studySets)
    .values({
      userId: input.userId,
      courseId: input.courseId,
      kind: input.kind ?? "flashcard",
      scope: "material",
      title,
      materialFilename: input.materialFilename ?? "integration-notes.pdf",
      cardCount: 0,
    })
    .returning({ id: studySets.id, title: studySets.title });
  if (!set) throw new Error("Could not create a test study set");
  return set;
}

export async function createTestCards(input: {
  studySetId: string;
  count: number;
  frontPrefix?: string;
  startPosition?: number;
}): Promise<Array<{ id: string; position: number; front: string }>> {
  const db = getDb();
  const startPosition = input.startPosition ?? 0;
  const frontPrefix = input.frontPrefix ?? "Card";

  const rows = await db
    .insert(cards)
    .values(
      Array.from({ length: input.count }, (_, index) => ({
        studySetId: input.studySetId,
        position: startPosition + index,
        front: `${frontPrefix} ${startPosition + index + 1}`,
        back: `Answer ${startPosition + index + 1}`,
      })),
    )
    .returning({ id: cards.id, position: cards.position, front: cards.front });
  if (rows.length !== input.count) throw new Error("Could not create every test card");
  return rows;
}

export async function createTestReview(input: {
  cardId: string;
  userId: string;
  reviewedAt: Date;
  dueAt: Date;
  rating?: CardRating;
  intervalDays?: number;
  ease?: number;
}): Promise<void> {
  const db = getDb();
  await db.insert(cardReviews).values({
    cardId: input.cardId,
    userId: input.userId,
    rating: input.rating ?? "good",
    reviewedAt: input.reviewedAt,
    dueAt: input.dueAt,
    intervalDays: input.intervalDays ?? 1,
    ease: input.ease ?? 2.5,
  });
}

/** Delete test users; courses, sets, cards, and reviews cascade from them. */
export async function deleteTestUsers(userIds: readonly string[]): Promise<void> {
  if (userIds.length === 0) return;
  const db = getDb();
  await db.delete(users).where(inArray(users.id, [...userIds]));
}

/** Close the app's cached pool so Vitest can exit cleanly. */
export async function closeTestDatabase(): Promise<void> {
  await closeDb();
}
