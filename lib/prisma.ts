import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Values copied from a .env file into a hosting dashboard often keep their quotes.
function stripWrappingQuotes(value: string): string {
  const match = /^(["'])([\s\S]*)\1$/.exec(value);
  return match ? match[2].trim() : value;
}

/**
 * Returns a human-readable problem with DATABASE_URL, or null when it looks usable.
 * The message never contains the value itself, because it holds credentials.
 */
export function getDatabaseUrlProblem(rawUrl?: string): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return "DATABASE_URL is not set.";
  if (!/^postgres(ql)?:\/\//.test(stripWrappingQuotes(trimmed))) {
    return "DATABASE_URL must start with postgresql:// or postgres://. Remove any quotes, psql prefix, or non-Postgres URL from the environment variable.";
  }
  return null;
}

/**
 * Ensures Neon PgBouncer `-pooler` endpoints use transaction-pooling flags and timeouts
 * to avoid premature `Error { kind: Closed, cause: None }` disconnects in serverless runtimes.
 */
export function normalizeNeonPoolerUrl(rawUrl?: string): string | undefined {
  const trimmed = rawUrl?.trim() ? stripWrappingQuotes(rawUrl.trim()) : undefined;
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes("-pooler")) {
      parsed.searchParams.set("pgbouncer", "true");
      if (!parsed.searchParams.has("connect_timeout")) {
        parsed.searchParams.set("connect_timeout", "15");
      }
      if (!parsed.searchParams.has("pool_timeout")) {
        parsed.searchParams.set("pool_timeout", "15");
      }
      parsed.searchParams.delete("channel_binding");
      return parsed.toString();
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

const datasourceUrl = normalizeNeonPoolerUrl(process.env.DATABASE_URL);

const databaseUrlProblem = getDatabaseUrlProblem(process.env.DATABASE_URL);
if (databaseUrlProblem) console.error(`[prisma] ${databaseUrlProblem}`);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

globalForPrisma.prisma = prisma;

export default prisma;
