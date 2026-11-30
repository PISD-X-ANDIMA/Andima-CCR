import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import LandingPage from "@/components/landing/LandingPage";
import { verifySessionToken } from "@/lib/server/auth";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Select Module - PT Andima Transportindo",
  description: "Landing page PT Andima Transportindo: select operational module.",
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

  // Fallback to Supabase b2_register if profile not resolved via Prisma
  if (!userFullName || !userRole) {
    try {
      const client = createClient(cookieStore);
      const { data: account } = await client
        .from("b2_register")
        .select("full_name, resolved_role, app_role")
        .or(`auth_user_id.eq.${userId},id.eq.${userId}`)
        .maybeSingle();
      if (account) {
        userFullName = userFullName || account.full_name;
        userRole = userRole || account.resolved_role || account.app_role;
      }
    } catch {
      // Database query fallback
    }
  }

  const displayName = userFullName?.trim() || userEmail?.split("@")[0] || "Andima User";
  const displayRole = userRole || "CCR User";

  return <LandingPage userName={displayName} roleLabel={displayRole} />;
}
