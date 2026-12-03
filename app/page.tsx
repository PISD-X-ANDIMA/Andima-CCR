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
  let supabaseClient: ReturnType<typeof createClient> | null = null;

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

  // 2. Fallback to Supabase auth session only if no valid internal token
  if (!userId) {
    try {
      supabaseClient = createClient(cookieStore);
      const { data: { user } } = await supabaseClient.auth.getUser();
      if (user) {
        userId = user.id;
        userEmail = user.email ?? null;
        const metaName = (user.user_metadata as { full_name?: unknown } | undefined)?.full_name;
        if (typeof metaName === "string" && metaName.trim()) {
          userFullName = metaName.trim();
        }
      }
    } catch {
      // Supabase unconfigured or offline
    }
  }

  // If not authenticated, redirect to login
  if (!userId) {
    redirect("/login");
  }

  // 3. Only hit DB if name or role was not already resolved from session/metadata,
  // and run Neon + Supabase lookups in parallel with a short timeout cap so "/" renders fast.
  if (!userFullName || !userRole) {
    type ProfileSummary = { fullName?: string | null; role?: string | null } | null;

    const resolveFromNeon = async (): Promise<ProfileSummary> => {
      try {
        const profile = await prisma.b2Register.findFirst({
          where: {
            OR: [{ authUserId: userId }, { id: userId }, ...(userEmail ? [{ email: userEmail }] : [])],
          },
          select: { fullName: true, resolvedRole: true },
        });
        return profile ? { fullName: profile.fullName, role: profile.resolvedRole } : null;
      } catch {
        return null;
      }
    };

    const resolveFromSupabase = async (): Promise<ProfileSummary> => {
      try {
        const client = supabaseClient ?? createClient(cookieStore);
        const { data: account } = await client
          .from("b2_register")
          .select("full_name, resolved_role, app_role")
          .or(`auth_user_id.eq.${userId},id.eq.${userId}`)
          .maybeSingle();
        return account
          ? { fullName: account.full_name, role: account.resolved_role || account.app_role }
          : null;
      } catch {
        return null;
      }
    };

    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200));
    const settled = await Promise.race([
      Promise.allSettled([resolveFromNeon(), resolveFromSupabase()]),
      timeout,
    ]);

    if (Array.isArray(settled)) {
      for (const result of settled) {
        if (result.status === "fulfilled" && result.value) {
          if (!userFullName && result.value.fullName) userFullName = result.value.fullName;
          if (!userRole && result.value.role) userRole = result.value.role;
        }
      }
    }
  }

  const displayName = userFullName?.trim() || userEmail?.split("@")[0] || "Andima User";
  const displayRole = userRole || "CCR User";

  return <LandingPage userName={displayName} roleLabel={displayRole} />;
}
