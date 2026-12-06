import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { getTestDatabaseUrl, TEST_DATABASE_ENV } from "@/test/db";

/**
 * Unit tests for the integration-suite safety guard. They never connect to a
 * database; a URL is accepted or rejected before any client is created.
 */
describe("getTestDatabaseUrl", () => {
  let original: string | undefined;
  let originalPgDatabase: string | undefined;

  beforeEach(() => {
    original = process.env[TEST_DATABASE_ENV];
    originalPgDatabase = process.env.PGDATABASE;
    delete process.env.PGDATABASE;
    delete process.env[TEST_DATABASE_ENV];
  });

  afterEach(() => {
    if (original === undefined) delete process.env[TEST_DATABASE_ENV];
    else process.env[TEST_DATABASE_ENV] = original;
    if (originalPgDatabase === undefined) delete process.env.PGDATABASE;
    else process.env.PGDATABASE = originalPgDatabase;
  });

  it("returns null when the variable is unset or blank", () => {
    expect(getTestDatabaseUrl()).toBeNull();
    process.env[TEST_DATABASE_ENV] = "   ";
    expect(getTestDatabaseUrl()).toBeNull();
  });

  it("accepts a dedicated database whose name contains test", () => {
    const url = "postgresql://justchat:secret@localhost:5432/justchat_integration_test";
    process.env[TEST_DATABASE_ENV] = url;
    expect(getTestDatabaseUrl()).toBe(url);
  });

  it("rejects a URL that is not PostgreSQL", () => {
    process.env[TEST_DATABASE_ENV] = "mysql://localhost/justchat_test";
    expect(() => getTestDatabaseUrl()).toThrow(/postgres or postgresql protocol/);
  });

  it("rejects a database whose name does not contain test", () => {
    process.env[TEST_DATABASE_ENV] = "postgresql://justchat:secret@localhost:5432/justchat";
    expect(() => getTestDatabaseUrl()).toThrow(/does not look like a test database/);
  });

  it("rejects a query override that hides a non-test database behind a test path", () => {
    // postgres.js lets `?database=` win over the path, so checking only the
    // pathname would migrate `justchat` while this test looked safe.
    process.env[TEST_DATABASE_ENV] =
      "postgresql://justchat:secret@localhost:5432/justchat_integration_test?database=justchat";
    expect(() => getTestDatabaseUrl()).toThrow(/points at database "justchat"/);
  });

  it("accepts a matching query override", () => {
    const url =
      "postgresql://justchat:secret@localhost:5432/justchat?database=justchat_integration_test";
    process.env[TEST_DATABASE_ENV] = url;
    expect(getTestDatabaseUrl()).toBe(url);
  });

  it("refuses to run while PGDATABASE could override the URL", () => {
    process.env[TEST_DATABASE_ENV] =
      "postgresql://justchat:secret@localhost:5432/justchat_integration_test";
    process.env.PGDATABASE = "justchat";
    expect(() => getTestDatabaseUrl()).toThrow(/Unset PGDATABASE/);
  });

  it("rejects a URL with no database name", () => {
    process.env[TEST_DATABASE_ENV] = "postgresql://justchat:secret@localhost:5432/";
    expect(() => getTestDatabaseUrl()).toThrow(/must name a database/);
  });
});
