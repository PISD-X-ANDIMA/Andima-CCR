import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/server/auth";

const CCR_ROUTES = [
  "/sales-overview",
  "/uploaded-documents",
  "/customer-analytics",
  "/overdue-alert",
  "/data-upload",
  "/data-management",
  "/employee-report-ticket",
  "/dashboard",
  "/validation",
  "/tax-tracing",
  "/cost-exception",
  "/priority-exception",
  "/evidence",
  "/export-report",
];

function isCcrRoute(pathname: string) {
  return CCR_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isCcrRoute(pathname)) {
    const authToken = request.cookies.get("auth_token")?.value;
    if (!authToken) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      return NextResponse.redirect(loginUrl);
    }

    const session = await verifySessionToken(authToken);
    if (!session) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      return NextResponse.redirect(loginUrl);
    }

    const normalizedRole = String(session.role || "").trim().toUpperCase();
    if (normalizedRole !== "MANAGEMENT" && normalizedRole !== "MANAGER") {
      const deniedUrl = request.nextUrl.clone();
      deniedUrl.pathname = "/";
      deniedUrl.search = "?denied=ccr";
      return NextResponse.redirect(deniedUrl);
    }
  }

  const response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
