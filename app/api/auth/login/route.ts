import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiError, checkOrigin } from "@/lib/server/http";
import { prisma } from "@/lib/prisma";
import { verifyPassword, hashPassword, createSessionToken } from "@/lib/server/auth";

export async function POST(request: NextRequest) {
  const originError = checkOrigin(request);
  if (originError) return originError;

  try {
    const body = await request.json();
    if (typeof body.email !== "string" || typeof body.password !== "string" || !body.email.trim() || !body.password) {
      return apiError("Email and password are required.", 400, "INVALID_LOGIN");
    }

    const email = body.email.trim().toLowerCase();
    const cookieStore = await cookies();

    // Authenticate against Neon Postgres (users + b2_register)
    let user = await prisma.user.findUnique({
      where: { email },
    });

    const profile = await prisma.b2Register.findFirst({
      where: user ? { OR: [{ authUserId: user.id }, { email }] } : { email },
    });

    let isValid = false;
    if (user && user.passwordHash) {
      isValid = await verifyPassword(body.password, user.passwordHash);
    } else if (profile?.password) {
      const isBcrypt = /^\$2[aby]\$\d{2}\$/.test(profile.password);
      isValid = isBcrypt
        ? await verifyPassword(body.password, profile.password)
        : body.password === profile.password;
      if (isValid && !user) {
        const passwordHash = isBcrypt ? profile.password : await hashPassword(body.password);
        user = await prisma.user
          .create({
            data: {
              id: profile.authUserId || profile.id,
              email,
              passwordHash,
              role: profile.resolvedRole || "STAFF",
              isActive: profile.isActive !== false,
            },
          })
          .catch(() => null);
      }
    }

    if (!user || !isValid || !user.isActive) {
      return apiError("Invalid email or password.", 401, "LOGIN_FAILED");
    }

    const rawRole = String(profile?.resolvedRole || user.role || "STAFF").toUpperCase();
    const isAllowedCcrRole = ["STAFF", "MANAGEMENT", "MANAGER"].includes(rawRole);

    if (
      profile &&
      (profile.isActive === false ||
        !["APPROVED", "PROVISIONED"].includes(String(profile.registrationStatus)) ||
        !isAllowedCcrRole)
    ) {
      return apiError("Account has not been provisioned for CCR access.", 403, "CCR_ACCESS_DENIED");
    }

    const resolvedRole = rawRole === "MANAGEMENT" || rawRole === "MANAGER" ? "MANAGEMENT" : "STAFF";

    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      role: resolvedRole,
      employeeId: profile?.employeeId,
      fullName: profile?.fullName,
    });

    cookieStore.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: "/",
    });

    return NextResponse.json(
      { data: { redirect_to: "/", app_role: resolvedRole } },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return apiError("Login could not be processed.", 400, "LOGIN_FAILED");
  }
}
