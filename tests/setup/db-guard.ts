export function parseDatabaseName(databaseUrl: string | undefined): string | null {
  if (!databaseUrl) return null;
  try {
    const url = new URL(databaseUrl);
    const name = url.pathname.replace(/^\//, "");
    return name.length > 0 ? name : null;
  } catch {
    return null;
  }
}

export function assertTestDatabase(databaseUrl: string | undefined): string {
  const name = parseDatabaseName(databaseUrl);
  if (!name) {
    throw new Error(
      "[tests] DATABASE_URL is missing or invalid. Set it in .env.test (see .env.test).",
    );
  }
  if (!/test/i.test(name)) {
    throw new Error(
      `[tests] Refusing to run against database "${name}": the database name must contain "test". ` +
        `Integration tests TRUNCATE tables, so pointing them at a non-test database would destroy data.`,
    );
  }
  return name;
}
