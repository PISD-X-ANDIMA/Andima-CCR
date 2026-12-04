import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/server/http";
import { canUseCcr, getCcrProfile } from "@/lib/server/authorization";
import { fetchCustomerFullData } from "@/lib/customerApi";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ customerId: string }> }
) {
  const session = await requireSession();
  if (session.error) return session.error;

  const profile = await getCcrProfile(session.client, session.user!.id, { includeOrgDetails: false });
  if (!canUseCcr(profile)) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "CCR access is required." } },
      { status: 403 }
    );
  }

  try {
    const { customerId } = await context.params;
    const data = await fetchCustomerFullData(customerId);
    if (!data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Customer not found." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Failed to fetch full customer data:", error);
    return NextResponse.json(
      { error: { code: "DATABASE_ERROR", message: "Unable to load customer full data." } },
      { status: 500 }
    );
  }
}
