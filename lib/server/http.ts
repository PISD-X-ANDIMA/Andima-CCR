import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken } from "@/lib/server/auth";

export function apiError(message: string, status: number, code: string) {
  return NextResponse.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
}

export function checkOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return origin && origin !== request.nextUrl.origin ? apiError("Invalid request origin.", 403, "INVALID_ORIGIN") : null;
}

export interface AuthUser {
  id: string;
  email?: string;
  role?: string;
  employee_id?: string | null;
  full_name?: string | null;
}

export async function requireSession() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("auth_token")?.value || cookieStore.get("session_token")?.value;

    if (token) {
      const session = await verifySessionToken(token);
      if (session) {
        return {
          client: {} as any,
          user: {
            id: session.userId,
            email: session.email,
            role: session.role,
            employee_id: session.employeeId,
            full_name: session.fullName,
          } as AuthUser,
          error: null,
        };
      }
    }

    return { client: null as never, user: null, error: apiError("Authentication is required.", 401, "UNAUTHENTICATED") };
  } catch (error) {
    console.error("Session configuration error:", error instanceof Error ? error.message : error);
    return {
      client: null as never,
      user: null,
      error: apiError("Authentication service is not configured.", 503, "AUTH_CONFIGURATION_MISSING"),
    };
  }
}
