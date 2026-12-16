import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { JobListingCMS } from '@/lib/crm-store';
import { getFirestoreJobs, saveFirestoreDoc, deleteFirestoreDocument } from '@/lib/firestore-db';

async function isAdminAuthorized(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get('crm_admin_token');
  return Boolean(token?.value);
}

export async function GET() {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const jobs = await getFirestoreJobs();
    return NextResponse.json({
      success: true,
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      jobs,
    });
  } catch (err) {
    console.error('Error fetching admin jobs:', err);
    return NextResponse.json({ success: false, error: 'Failed to fetch jobs' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    if (!body.title || !body.company) {
      return NextResponse.json(
        { success: false, error: 'Job title and company are required' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const id = body.id || `job-${Date.now()}`;

    const newJob: JobListingCMS = {
      id,
      title: String(body.title).trim(),
      company: String(body.company).trim(),
      companyLogo: body.companyLogo || '',
      location: String(body.location || 'Remote').trim(),
      workplaceType: body.workplaceType || 'Remote',
      jobType: body.jobType || 'Full-Time',
      category: body.category || 'Software Engineering',
      experienceLevel: body.experienceLevel || 'Mid-Senior',
      salary: body.salary || '',
      description: String(body.description || '').trim(),
      fullDescription: String(body.fullDescription || body.description || '').trim(),
      highlights: Array.isArray(body.highlights) ? body.highlights : [],
      skills: Array.isArray(body.skills) ? body.skills : [],
      applyUrl: String(body.applyUrl || '/contact').trim(),
      source: body.source || 'Innovateria Careers',
      sourceType: body.sourceType || 'manual',
      aiCurated: Boolean(body.aiCurated),
      featured: Boolean(body.featured),
      status: body.status || 'active',
      postedAt: body.postedAt || now,
      syncedAt: now,
    };

    await saveFirestoreDoc('jobs', id, newJob);
    return NextResponse.json({ success: true, job: newJob });
  } catch (error) {
    console.error('Error creating job:', error);
    return NextResponse.json({ success: false, error: 'Failed to create job' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { id, ...updates } = await request.json();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Job ID required' }, { status: 400 });
    }

    const updated = await saveFirestoreDoc('jobs', id, {
      ...updates,
      syncedAt: new Date().toISOString(),
    });
    return NextResponse.json({ success: true, job: updated });
  } catch (error) {
    console.error('Error updating job:', error);
    return NextResponse.json({ success: false, error: 'Failed to update job' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Job ID required' }, { status: 400 });
    }

    const deleted = await deleteFirestoreDocument('jobs', id);
    return NextResponse.json({ success: deleted });
  } catch (error) {
    console.error('Error deleting job:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete job' }, { status: 500 });
  }
}
