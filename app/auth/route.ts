import { redirect } from "next/navigation";
import { NextRequest } from "next/server";

function safePath(value: string | null) {
  return value?.startsWith("/") && !value.startsWith("//") ? value : "/login";
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const next = safePath(searchParams.get("next"));
  redirect(next);
}
