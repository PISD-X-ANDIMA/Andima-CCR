import { NextRequest, NextResponse } from "next/server";
import { fetchMidFinanceOverview, parseMidPeriodRange } from "@/lib/server/midSalesOverviewApi";

export const dynamic = "force-dynamic";

function midJsonError(message: string, status: number, code: string) {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const startParam = searchParams.get("start_period");
    const endParam = searchParams.get("end_period");

    if (startParam !== null || endParam !== null) {
      const parsed = parseMidPeriodRange(startParam, endParam);
      if (!parsed.ok) {
        return midJsonError(parsed.message, 400, parsed.code);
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
    return midJsonError("Unable to load Finance Overview data.", 503, "DATABASE_ERROR");
  }
}
