import { NextResponse } from 'next/server';
import { getFirestoreJobs } from '@/lib/firestore-db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = (searchParams.get('category') || '').trim().toLowerCase();
    const workplace = (searchParams.get('workplace') || '').trim().toLowerCase();
    const search = (searchParams.get('search') || '').trim().toLowerCase();

    const allJobs = await getFirestoreJobs();
    const activeJobs = allJobs.filter((job) => job.status !== 'archived');

    const filtered = activeJobs.filter((job) => {
      if (category && category !== 'all' && job.category.toLowerCase() !== category) {
        return false;
      }
      if (workplace && workplace !== 'all' && job.workplaceType.toLowerCase() !== workplace) {
        return false;
      }
      if (search) {
        const haystack = [
          job.title,
          job.company,
          job.location,
          job.category,
          job.description,
          ...(job.skills || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    return NextResponse.json({
      success: true,
      count: filtered.length,
      jobs: filtered,
    });
  } catch (err) {
    console.error('Error fetching public jobs:', err);
    return NextResponse.json({ success: false, error: 'Failed to fetch jobs' }, { status: 500 });
  }
}
