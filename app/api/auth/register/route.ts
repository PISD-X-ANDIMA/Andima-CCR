import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, checkOrigin } from "@/lib/server/http";
import {
  provisionRegistration,
  RegistrationConflictError,
  resolvePositionCcrRole,
  validateRegistration,
} from "@/lib/server/registration";

const CANONICAL_DEPARTMENTS = new Set(["FAT", "COM"]);
const CANONICAL_TITLES = new Set([
  "director of finance, accounting & digital transformation",
  "manager of accounting",
  "accounting associate (billing)",
  "cash manager",
  "cash manager associate",
  "tax manager",
  "tax associate",
  "manager of customer success",
  "sales executive",
  "sales administration associate",
]);

export async function GET() {
  try {
    const [positions, departments] = await Promise.all([
      prisma.d3Position.findMany({
        select: { id: true, code: true, title: true, departmentId: true },
        orderBy: { title: "asc" },
      }),
      prisma.d3Department.findMany({
        select: { id: true, code: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const departmentsById = new Map(departments.map((department) => [department.id, department]));
    const canonicalCandidates = positions
      .filter((position) => {
        const department = position.departmentId ? departmentsById.get(position.departmentId) : null;
        const departmentCode = department?.code?.trim().toUpperCase() ?? "";
        const positionCode = position.code.trim().toUpperCase();
        const normalizedTitle = position.title.trim().replace(/\s+/g, " ").toLowerCase();
        return (
          CANONICAL_DEPARTMENTS.has(departmentCode) &&
          new RegExp(`(^|[-_])${departmentCode}([-_]|$)`).test(positionCode) &&
          CANONICAL_TITLES.has(normalizedTitle)
        );
      })
      .sort((left, right) => left.title.localeCompare(right.title) || left.code.localeCompare(right.code));

    const eligible: Array<{ id: string; code: string; title: string; department_id: string | null }> = [];
    const seenTitles = new Set<string>();
    for (const position of canonicalCandidates) {
      const normalizedTitle = position.title.trim().replace(/\s+/g, " ").toLowerCase();
      if (seenTitles.has(normalizedTitle)) continue;
      const role = await resolvePositionCcrRole(position.id, position.title);
      if (role === "STAFF" || role === "MANAGEMENT") {
        eligible.push({
          id: position.id,
          code: position.code,
          title: position.title,
          department_id: position.departmentId,
        });
        seenTitles.add(normalizedTitle);
      }
    }

    const departmentIds = new Set(eligible.map((position) => position.department_id).filter(Boolean));
    return NextResponse.json(
      {
        data: {
          positions: eligible,
          departments: departments.filter((department) => departmentIds.has(department.id)),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return apiError("Registration references are unavailable.", 503, "REGISTRATION_REFERENCES_UNAVAILABLE");
  }
}

export async function POST(request: NextRequest) {
  const originError = checkOrigin(request);
  if (originError) return originError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid request body.", 400, "INVALID_JSON");
  }

  const data = validateRegistration(body);
  if (!data) {
    return apiError("Registration data is invalid. Check position, department, and required fields.", 400, "INVALID_REGISTRATION");
  }

  try {
    const profile = await provisionRegistration(data);
    return NextResponse.json(
      { data: { ...profile, confirmation_required: false } },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof RegistrationConflictError) {
      return apiError("Registration failed. Email may already be registered.", 409, "REGISTRATION_CONFLICT");
    }
    return apiError("Registration could not be completed.", 500, "PROVISIONING_FAILED");
  }
}
