import { NextResponse } from "next/server";
import { apiError, requireSession } from "@/lib/server/http";
import { canManage, canUseCcr, getCcrProfile } from "@/lib/server/authorization";
import { describeDatabaseError } from "@/lib/overdueApi";
import { prisma } from "@/lib/prisma";

function timed(response: NextResponse, startedAt: number, phases: Record<string, number>) {
  const total = Math.round(performance.now() - startedAt);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set(
    "Server-Timing",
    [...Object.entries(phases).map(([name, duration]) => `${name};dur=${Math.round(duration)}`), `total;dur=${total}`].join(", ")
  );
  return response;
}

export async function GET() {
  const startedAt = performance.now();
  const authStarted = performance.now();
  const session = await requireSession();
  if (session.error) return timed(session.error, startedAt, { auth: performance.now() - authStarted });

  try {
    const profile = await getCcrProfile(null, session.user!.id, { includeOrgDetails: false });
    const authDuration = performance.now() - authStarted;
    if (!canUseCcr(profile)) return timed(apiError("CCR access is required.", 403, "FORBIDDEN"), startedAt, { auth: authDuration });

    const databaseStarted = performance.now();
    const rows = await prisma.b2Register.findMany({
      where: {
        resolvedRole: { in: ["STAFF", "MANAGEMENT", "MANAGER"] },
        isActive: true,
        registrationStatus: { in: ["APPROVED", "PROVISIONED"] },
      },
      select: { employeeId: true, fullName: true },
      orderBy: { fullName: "asc" },
    });
    const databaseDuration = performance.now() - databaseStarted;

    const data = rows.map((r) => ({
      employee_id: r.employeeId,
      full_name: r.fullName,
    }));

    return timed(NextResponse.json({ data, canAssign: canManage(profile) }), startedAt, {
      auth: authDuration,
      db: databaseDuration,
      mapping: 0,
    });
  } catch (error) {
    console.error("Failed to read active overdue staff", describeDatabaseError(error));
    return timed(apiError("Unable to read staff list.", 500, "STAFF_READ_FAILED"), startedAt, { auth: performance.now() - authStarted });
  }
}
