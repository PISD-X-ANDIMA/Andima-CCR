import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import LandingPage from "@/components/landing/LandingPage";
import { verifySessionToken } from "@/lib/server/auth";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Pilih Modul - PT Andima Transportindo",
  description: "Landing page PT Andima Transportindo: pilih modul operasional.",
};

export default async function RootPage() {
  const cookieStore = await cookies();
  const authToken = cookieStore.get("auth_token")?.value;

  let userId: string | null = null;
  let userEmail: string | null = null;
  let userFullName: string | null = null;
  let userRole: string | null = null;

  // 1. Verify internal session token from Neon auth
  if (authToken) {
    const session = await verifySessionToken(authToken);
    if (session) {
      userId = session.userId;
      userEmail = session.email;
      userFullName = session.fullName ?? null;
      userRole = session.role;
    }
  }

  // 2. Fallback to Supabase auth session if no internal token
  if (!userId) {
    try {
      const client = createClient(cookieStore);
      const { data: { user } } = await client.auth.getUser();
      if (user) {
        userId = user.id;
        userEmail = user.email ?? null;
      }
    } catch {
      // Supabase unconfigured or offline
    }
  }

  // If not authenticated, redirect to login
  if (!userId) {
    redirect("/login");
  }

  // Lookup profile name & role in Neon Postgres if available
  try {
    const profile = await prisma.b2Register.findFirst({
      where: {
        OR: [{ authUserId: userId }, { id: userId }, ...(userEmail ? [{ email: userEmail }] : [])],
      },
    });

    if (profile) {
      userFullName = profile.fullName || userFullName;
      userRole = profile.resolvedRole || userRole;
    }
  } catch {
    // Database query fallback
  }

  const displayName = userFullName?.trim() || userEmail?.split("@")[0] || "Andima User";
  const displayRole = userRole || "CCR User";

  return <LandingPage userName={displayName} roleLabel={displayRole} />;
}
