import { NextResponse } from 'next/server';
import { syncLatestMarketJobs } from '@/lib/job-scraper';

export const dynamic = 'force-dynamic';

function isAuthorizedCron(request: Request): boolean {
  const configuredSecret = (process.env.JOBS_CRON_SECRET || process.env.CRON_SECRET || '').trim();
  if (!configuredSecret) return false;

  const authHeader = request.headers.get('authorization') || '';
  if (authHeader === `Bearer ${configuredSecret}`) return true;

  const { searchParams } = new URL(request.url);
  return searchParams.get('secret') === configuredSecret;
}

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Unauthorized cron trigger. Configure JOBS_CRON_SECRET and send Authorization: Bearer <secret>.',
      },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const result = await syncLatestMarketJobs({
      query: searchParams.get('query') || '',
      location: searchParams.get('location') || '',
      limit: Number(searchParams.get('limit')) || 24,
      useGeminiSearch: true,
      useMarketFeeds: true,
      enrichWithGemini: true,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Cron job sync error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Cron sync failed' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
