import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { apiError, checkOrigin } from "@/lib/server/http";
import { prisma } from "@/lib/prisma";
import { verifyPassword, createSessionToken } from "@/lib/server/auth";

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

    // 1. Check internal User / B2Register in Neon Postgres
    try {
      const user = await prisma.user.findUnique({
        where: { email },
      });

      if (user && user.passwordHash) {
        const isValid = await verifyPassword(body.password, user.passwordHash);
        if (isValid && user.isActive) {
          const profile = await prisma.b2Register.findFirst({
            where: { OR: [{ authUserId: user.id }, { email }] },
          });

          const resolvedRole = profile?.resolvedRole || user.role || "STAFF";

          if (profile && (profile.isActive === false || !["APPROVED", "PROVISIONED"].includes(String(profile.registrationStatus)))) {
            return apiError("Akun belum diprovision untuk akses CCR.", 403, "CCR_ACCESS_DENIED");
          }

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
            { data: { redirect_to: "/sales-overview", app_role: resolvedRole } },
            { headers: { "Cache-Control": "no-store" } }
          );
        }
      }
    } catch {
      // Prisma query failed or not available, fallback to Supabase
    }

    // 2. Fallback to Supabase auth client
    const client = createClient(cookieStore);
    const { data: authData, error } = await client.auth.signInWithPassword({
      email,
      password: body.password,
    });

    if (error) {
      return apiError(
        error.code === "email_not_confirmed" ? "Email belum dikonfirmasi." : "Email atau password salah.",
        401,
        "LOGIN_FAILED"
      );
    }

    if (typeof (client as unknown as { from?: unknown }).from !== "function") {
      return NextResponse.json(
        { data: { redirect_to: "/sales-overview" } },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const { data: profile, error: profileError } = await client
      .from("b2_register")
      .select("resolved_role, registration_status, is_active")
      .or(`auth_user_id.eq.${authData.user.id},id.eq.${authData.user.id}`)
      .maybeSingle();

    if (
      profileError ||
      !profile ||
      profile.is_active === false ||
      !["APPROVED", "PROVISIONED"].includes(String((profile as any).registrationStatus ?? (profile as any).registration_status)) ||
      !["STAFF", "MANAGEMENT"].includes(String((profile as any).resolvedRole ?? (profile as any).resolved_role))
    ) {
      await client.auth.signOut();
      return apiError("Akun belum diprovision untuk akses CCR.", 403, "CCR_ACCESS_DENIED");
    }

    return NextResponse.json(
      { data: { redirect_to: "/sales-overview", app_role: profile.resolved_role } },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return apiError("Login tidak dapat diproses.", 400, "LOGIN_FAILED");
  }
}
