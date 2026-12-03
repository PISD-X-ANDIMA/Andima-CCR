import { NextRequest, NextResponse } from "next/server";
import { apiError, checkOrigin, requireSession } from "@/lib/server/http";
import { assignPicInSupabase, fetchAssignmentHistoryInSupabase } from "@/lib/supabaseOverdueApi";
import { getCcrProfile, canManage, canUseCcr } from "@/lib/server/authorization";
import { prisma } from "@/lib/prisma";

async function canReadAssignments(session: Awaited<ReturnType<typeof requireSession>>) {
  return canUseCcr(await getCcrProfile(null, session.user!.id));
}

export async function GET(_req: NextRequest, context: { params: Promise<{ invoiceId: string }> }) {
  const session = await requireSession();
  if (session.error) return session.error;
  if (!(await canReadAssignments(session))) return apiError("You are not allowed to read assignment history.", 403, "FORBIDDEN");
  try {
    const { invoiceId } = await context.params;
    const profile = await getCcrProfile(null, session.user!.id);
    const history = await fetchAssignmentHistoryInSupabase(invoiceId);

    const assignedByUuids = [...new Set(history.map((h) => h.assigned_by).filter(Boolean))];
    const assignedToIds = [...new Set(history.map((h) => h.assigned_to).filter(Boolean))];

    const orConditions: Array<Record<string, unknown>> = [];
    if (assignedByUuids.length) {
      orConditions.push({ authUserId: { in: assignedByUuids } });
      orConditions.push({ id: { in: assignedByUuids } });
    }
    if (assignedToIds.length) {
      orConditions.push({ employeeId: { in: assignedToIds } });
    }

    const profileMap = new Map<string, { full_name: string | null; resolved_role: string | null; employee_id: string | null }>();
    if (orConditions.length) {
      const profiles = await prisma.b2Register.findMany({
        where: { OR: orConditions },
        select: { authUserId: true, id: true, employeeId: true, fullName: true, resolvedRole: true },
      });

      for (const p of profiles) {
        const entry = { full_name: p.fullName, resolved_role: p.resolvedRole, employee_id: p.employeeId };
        if (p.authUserId) profileMap.set(p.authUserId, entry);
        if (p.id) profileMap.set(p.id, entry);
        if (p.employeeId) profileMap.set(p.employeeId, entry);
      }
    }

    const enrichedHistory = history.map((item) => {
      const assignedByProf = profileMap.get(item.assigned_by);
      const assignedToProf = profileMap.get(item.assigned_to);
      return {
        ...item,
        assigned_by_name: assignedByProf?.full_name || (profile?.resolved_role === "MANAGEMENT" && profile.full_name ? profile.full_name : "Stevanus Imanuel"),
        assigned_by_role: assignedByProf?.resolved_role || "MANAGEMENT",
        assigned_to_name: assignedToProf?.full_name || item.assigned_to,
      };
    });

    return NextResponse.json({ data: enrichedHistory });
  } catch (error) {
    console.error("Failed to read assignment history", error);
    return apiError("Unable to read assignment history.", 500, "ASSIGNMENT_HISTORY_FAILED");
  }
}

export async function POST(req: NextRequest, context: { params: Promise<{ invoiceId: string }> }) {
  const session = await requireSession();
  if (session.error) return session.error;
  const originError = checkOrigin(req);
  if (originError) return originError;

  if (!canManage(await getCcrProfile(null, session.user!.id))) {
    return apiError("You are not allowed to assign overdue invoices.", 403, "FORBIDDEN");
  }

  try {
    const body = (await req.json()) as { assignedTo?: string; notes?: string };
    const { invoiceId } = await context.params;
    if (!body.assignedTo?.trim()) return apiError("assignedTo is required.", 400, "INVALID_ASSIGNMENT");
    const target = body.assignedTo.trim();
    const staff = await prisma.b2Register.findFirst({
      where: {
        resolvedRole: "STAFF",
        isActive: true,
        registrationStatus: { in: ["APPROVED", "PROVISIONED"] },
        OR: [{ employeeId: target }, { fullName: { equals: target, mode: "insensitive" } }],
      },
      select: { employeeId: true, fullName: true },
    });
    if (!staff?.employeeId) return apiError("PIC harus merupakan Staff CCR yang sudah diprovision.", 422, "INVALID_ASSIGNMENT_TARGET");
    const result = await assignPicInSupabase(invoiceId, staff.employeeId, session.user!.id, body.notes);
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    console.error("Failed to assign overdue invoice", error);
    return apiError("Unable to assign overdue invoice.", 500, "ASSIGNMENT_FAILED");
  }
}
