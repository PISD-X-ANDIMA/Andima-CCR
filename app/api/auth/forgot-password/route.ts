import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, checkOrigin } from "@/lib/server/http";

export async function POST(request: NextRequest) {
  const originError = checkOrigin(request);
  if (originError) return originError;

  try {
    const body = await request.json();
    if (typeof body.email !== "string" || !body.email.trim()) {
      return apiError("Email is required.", 400, "INVALID_REQUEST");
    }

    const email = body.email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return apiError("Invalid email format.", 400, "INVALID_EMAIL");
    }

    // Attempt to verify user existence in Neon Postgres
    try {
      const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true },
      });
      // In production, send email reset link or notify HR admin
    } catch {
      // Ignore database lookup errors for security / privacy
    }

    return NextResponse.json({
      data: {
        success: true,
        message: "If your email is registered, password reset instructions have been sent.",
      },
    });
  } catch {
    return apiError("Failed to process request.", 500, "SERVER_ERROR");
  }
}
