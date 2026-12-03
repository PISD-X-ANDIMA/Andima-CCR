import { NextResponse } from "next/server";
import { requireSession } from "@/lib/server/http";
import { canManage, getCcrProfile } from "@/lib/server/authorization";
import { deleteStorageFiles, listStorageFiles } from "@/lib/server/neonStorage";
import { prisma } from "@/lib/prisma";

function timed(response: NextResponse, startedAt: number, phases: Record<string, number>) {
  const total = Math.round(performance.now() - startedAt);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set(
    "Server-Timing",
    [...Object.entries(phases).map(([name, value]) => `${name};dur=${Math.round(value)}`), `total;dur=${total}`].join(", ")
  );
  return response;
}

export async function POST() {
  const startedAt = performance.now();
  const authStarted = performance.now();
  const session = await requireSession();
  if (session.error) return timed(session.error, startedAt, { auth: performance.now() - authStarted });
  const profile = await getCcrProfile(null, session.user!.id, { includeOrgDetails: false });
  const authDuration = performance.now() - authStarted;
  if (!canManage(profile)) {
    return timed(
      NextResponse.json({ error: { code: "FORBIDDEN", message: "Management access is required." } }, { status: 403 }),
      startedAt,
      { auth: authDuration }
    );
  }

  try {
    const storageStarted = performance.now();
    const bucket = "c1-document-uploads";
    const files = await listStorageFiles(undefined, bucket);
    if (files.length) {
      await deleteStorageFiles(files, bucket);
    }
    const storageDuration = performance.now() - storageStarted;
    const databaseStarted = performance.now();
    const raw = await prisma.$queryRawUnsafe<Array<{ data: unknown }>>("SELECT public.reset_c1_sales_overview_data() AS data");
    const data = (raw?.[0]?.data as Record<string, unknown>) ?? {};
    return timed(
      NextResponse.json({ data: { ...data, deleted_storage_files: files.length } }),
      startedAt,
      { auth: authDuration, storage: storageDuration, db: performance.now() - databaseStarted }
    );
  } catch {
    return timed(
      NextResponse.json({ error: { code: "RESET_FAILED", message: "C1 Sales Overview data could not be reset." } }, { status: 500 }),
      startedAt,
      { auth: authDuration }
    );
  }
}
