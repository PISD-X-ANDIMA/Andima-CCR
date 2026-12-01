import { NextRequest, NextResponse } from 'next/server';
import { apiError } from '@/lib/server/http';
import { fetchMidEscalationsFromSupabase } from '@/lib/supabaseMidApi';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') ?? undefined;
    const priority = searchParams.get('priority') ?? undefined;
    const search = searchParams.get('search') ?? undefined;
    const parsedPage = Number.parseInt(searchParams.get('page') ?? '1', 10);
    const parsedLimit = Number.parseInt(searchParams.get('limit') ?? '20', 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(100, parsedLimit) : 20;

    const result = await fetchMidEscalationsFromSupabase({
      status,
      priority,
      search,
      page,
      limit,
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('Failed to get MID escalations:', error);
    return apiError('Unable to process request.', 500, 'INTERNAL_SERVER_ERROR');
  }
}
