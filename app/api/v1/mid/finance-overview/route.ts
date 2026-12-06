import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/server/http";
import { fetchMidFinanceOverview, parseMidPeriodRange } from "@/lib/server/midSalesOverviewApi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const startParam = searchParams.get("start_period");
    const endParam = searchParams.get("end_period");

    if (startParam !== null || endParam !== null) {
      const parsed = parseMidPeriodRange(startParam, endParam);
      if (!parsed.ok) {
        return apiError(parsed.message, 400, parsed.code);
      }
    }

    const result = await fetchMidFinanceOverview(startParam, endParam);
    return NextResponse.json(
      {
        data: {
          period: result.period,
          summary: result.summary,
          taxSummary: result.taxSummary,
          charts: result.charts,
          meta: {
            source: "c1_staging",
            validation_status: "validated",
          },
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Failed to get MID Finance Overview:", error);
    return apiError("Unable to load Finance Overview data.", 503, "DATABASE_ERROR");
  }
}
