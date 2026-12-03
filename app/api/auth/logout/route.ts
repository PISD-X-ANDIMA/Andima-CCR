import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { checkOrigin } from "@/lib/server/http";

export async function POST(request: NextRequest) {
  const originError = checkOrigin(request);
  if (originError) return originError;

  const cookieStore = await cookies();
  cookieStore.delete?.("auth_token");
  cookieStore.delete?.("session_token");

  const response = NextResponse.json({ data: { success: true } }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.delete("auth_token");
  response.cookies.delete("session_token");
  return response;
}
