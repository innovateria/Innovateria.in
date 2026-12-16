import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { syncLatestMarketJobs } from '@/lib/job-scraper';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crm_admin_token');
    if (!token?.value) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const result = await syncLatestMarketJobs({
      query: typeof body.query === 'string' ? body.query : '',
      location: typeof body.location === 'string' ? body.location : '',
      limit: typeof body.limit === 'number' ? body.limit : 45,
      useGeminiSearch: body.useGeminiSearch !== false,
      useMarketFeeds: body.useMarketFeeds !== false,
      enrichWithGemini: body.enrichWithGemini !== false,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Error syncing market jobs:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to sync market jobs' },
      { status: 500 }
    );
  }
}
