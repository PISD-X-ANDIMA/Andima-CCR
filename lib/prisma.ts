import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Ensures Neon PgBouncer `-pooler` endpoints use transaction-pooling flags and timeouts
 * to avoid premature `Error { kind: Closed, cause: None }` disconnects in serverless runtimes.
 */
export function normalizeNeonPoolerUrl(rawUrl?: string): string | undefined {
  const trimmed = rawUrl?.trim();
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

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

globalForPrisma.prisma = prisma;

export default prisma;
