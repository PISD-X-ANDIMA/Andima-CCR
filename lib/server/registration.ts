import "server-only";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/server/auth";

export type Registration = {
  full_name: string;
  email: string;
  password: string;
  phone: string;
  employment_status: string;
  position_id: string;
  department_id: string;
};

const legacyDepartmentByPosition: Record<string, string> = {
  "40a8e1f1-0713-4e5d-a7af-061b6e5f495c": "d38c1ed7-abd4-4a57-ab9d-0ba1d396fbfc",
  "96c66ea1-44b6-474f-9410-ad992dd14b93": "72cd470d-216c-48b6-abd9-0cd05a4d8974",
  "265c9357-105c-437c-a244-6897122f17c1": "8113ab6f-d5cc-4c94-bbf6-e08047931fab",
  "10da1bac-a6a8-472e-a171-e4984ab768d9": "1653db5f-2b64-418f-b28b-68cb7b9dae8e",
  "58706b7f-950b-4e71-b066-792fbd91424d": "97ac5d35-5da2-4f5d-9d36-78500f403cc7",
};

const MANAGEMENT_TITLES = new Set([
  "director of finance, accounting & digital transformation",
  "manager of accounting",
  "cash manager",
  "tax manager",
  "manager of customer success",
]);

export function resolveCcrRoleFromTitle(title: string | null | undefined): "STAFF" | "MANAGEMENT" {
  const normalized = (title ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return MANAGEMENT_TITLES.has(normalized) ? "MANAGEMENT" : "STAFF";
}

export async function resolvePositionCcrRole(positionId: string, fallbackTitle?: string | null): Promise<"STAFF" | "MANAGEMENT" | null> {
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ role: string | null }>>(
      "SELECT public.ccr_role_for_position($1::uuid) AS role",
      positionId
    );
    const role = rows?.[0]?.role?.toUpperCase();
    if (role === "MANAGEMENT" || role === "MANAGER") return "MANAGEMENT";
    if (role === "STAFF") return "STAFF";
  } catch {
    // Fallback to title-based role resolution if SQL routine is absent
  }
  return fallbackTitle ? resolveCcrRoleFromTitle(fallbackTitle) : null;
}

export function validateRegistration(body: unknown): Registration | null {
  if (!body || typeof body !== "object") return null;
  const values = body as Record<string, unknown>;
  const keys = ["full_name", "email", "password", "phone", "employment_status", "position_id", "department_id"];
  if (keys.some((key) => typeof values[key] !== "string")) return null;
  const data = Object.fromEntries(
    keys.map((key) => [key, key === "password" ? values[key] : (values[key] as string).trim()])
  ) as Registration;
  data.email = data.email.toLowerCase();
  data.employment_status = data.employment_status.toUpperCase();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (
    !/^[a-zA-Z\s]{1,255}$/.test(data.full_name) ||
    !/^[^\s@]+@andima\.co\.id$/.test(data.email) ||
    data.email.length > 255 ||
    !/^\d{1,12}$/.test(data.phone) ||
    data.password.length < 10 ||
    data.password.length > 128 ||
    !/[a-zA-Z]/.test(data.password) ||
    !/\d/.test(data.password) ||
    !/[^a-zA-Z0-9]/.test(data.password) ||
    !["PROBATION", "PERMANENT"].includes(data.employment_status) ||
    !uuid.test(data.position_id) ||
    !uuid.test(data.department_id)
  ) {
    return null;
  }
  if (legacyDepartmentByPosition[data.position_id] && legacyDepartmentByPosition[data.position_id] !== data.department_id) {
    return null;
  }
  return data;
}

export class RegistrationConflictError extends Error {}

export async function provisionRegistration(data: Registration) {
  const [existingUser, existingProfile, position] = await Promise.all([
    prisma.user.findUnique({ where: { email: data.email }, select: { id: true } }),
    prisma.b2Register.findFirst({ where: { email: data.email }, select: { id: true } }),
    prisma.d3Position.findUnique({
      where: { id: data.position_id },
      include: { department: true },
    }),
  ]);

  if (existingUser || existingProfile) {
    throw new RegistrationConflictError("Email is already registered.");
  }

  if (!position || position.departmentId !== data.department_id) {
    throw new Error("Invalid position or department.");
  }

  const resolvedRole = (await resolvePositionCcrRole(position.id, position.title)) ?? "STAFF";
  const passwordHash = await hashPassword(data.password);
  const deptCode = (position.department?.code ?? "CCR").toUpperCase();
  const employeeId = `AND-${deptCode}-${Date.now().toString().slice(-6)}`;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: data.email,
        passwordHash,
        role: resolvedRole,
        isActive: true,
      },
    });

    const profile = await tx.b2Register.create({
      data: {
        authUserId: user.id,
        employeeId,
        fullName: data.full_name,
        email: data.email,
        phone: data.phone,
        employmentStatus: data.employment_status,
        positionId: data.position_id,
        departmentId: data.department_id,
        isActive: true,
        registrationStatus: "APPROVED",
        resolvedRole,
        approvedAt: new Date(),
        appRole: resolvedRole === "MANAGEMENT" ? "MANAGER" : "EMPLOYEE",
      },
    });

    return {
      employee_id: profile.employeeId ?? employeeId,
      app_role: resolvedRole,
      employee_uuid: profile.id,
    };
  });

  return created;
}
