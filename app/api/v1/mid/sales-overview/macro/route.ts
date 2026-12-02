import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/server/http";
import { fetchMidSalesOverviewAnalytics, parseMidPeriodRange } from "@/lib/server/midSalesOverviewApi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const startParam = searchParams.get("start_period");
    const endParam = searchParams.get("end_period");

    const parsed = parseMidPeriodRange(startParam, endParam);
    if (!parsed.ok) {
      return apiError(parsed.message, 400, parsed.code);
    }

    const result = await fetchMidSalesOverviewAnalytics(startParam, endParam);
    return NextResponse.json(
      {
        data: {
          period: result.period,
          summary: result.summary,
          meta: {
            source: "c1_staging",
            validation_status: "validated",
          },
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Failed to get MID Sales Overview macro:", error);
    return apiError("Unable to load Sales Overview macro metrics.", 503, "DATABASE_ERROR");
  }
}
