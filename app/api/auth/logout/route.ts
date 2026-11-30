import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { apiError, checkOrigin } from "@/lib/server/http";

export async function POST(request: NextRequest) {
  const originError = checkOrigin(request);
  if (originError) return originError;

  const cookieStore = await cookies();
  cookieStore.delete?.("auth_token");
  cookieStore.delete?.("session_token");

  try {
    const client = createClient(cookieStore);
    if (client && client.auth && typeof client.auth.signOut === "function") {
      await client.auth.signOut({ scope: "local" });
    }
  } catch {
    // Ignore Supabase signout if client is not configured
  }

  return NextResponse.json({ data: { success: true } }, { headers: { "Cache-Control": "no-store" } });
}
