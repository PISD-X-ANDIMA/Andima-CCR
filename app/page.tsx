import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import LandingPage from "@/components/landing/LandingPage";
import { verifySessionToken } from "@/lib/server/auth";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Select Module - PT Andima Transportindo",
  description: "Landing page PT Andima Transportindo: select operational module.",
};

export default async function RootPage({
  searchParams,
}: {
  searchParams?: Promise<{ denied?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const cookieStore = await cookies();
  const authToken = cookieStore.get("auth_token")?.value;

  let userId: string | null = null;
  let userEmail: string | null = null;
  let userFullName: string | null = null;
  let userRole: string | null = null;

  // 1. Fast local verification of internal JWT session token
  if (authToken) {
    const session = await verifySessionToken(authToken);
    if (session) {
      userId = session.userId;
      userEmail = session.email;
      userFullName = session.fullName ?? null;
      userRole = session.role;
    }
  }

  // If not authenticated, redirect to login
  if (!userId) {
    redirect("/login");
  }

  // 2. Only hit DB if name or role was not already resolved from session,
  // with a short timeout cap so "/" renders fast.
  if (!userFullName || !userRole) {
    try {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200));
      const profile = await Promise.race([
        prisma.b2Register.findFirst({
          where: {
            OR: [{ authUserId: userId }, { id: userId }, ...(userEmail ? [{ email: userEmail }] : [])],
          },
          select: { fullName: true, resolvedRole: true },
        }),
        timeout,
      ]);

      if (profile) {
        if (!userFullName && profile.fullName) userFullName = profile.fullName;
        if (!userRole && profile.resolvedRole) userRole = profile.resolvedRole;
      }
    } catch {
      // Fall back to session / default display labels
    }
  }

  const displayName = userFullName?.trim() || userEmail?.split("@")[0] || "Andima User";
  const normalizedRole = String(userRole || "").trim().toUpperCase();
  const canAccessCcr = normalizedRole === "MANAGEMENT" || normalizedRole === "MANAGER";
  const displayRole = canAccessCcr ? "Manager" : normalizedRole === "STAFF" ? "Staff" : userRole || "User";

  return (
    <LandingPage
      userName={displayName}
      roleLabel={displayRole}
      canAccessCcr={canAccessCcr}
      accessDenied={resolvedSearchParams?.denied === "ccr"}
    />
  );
}
