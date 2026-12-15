import type { Metadata } from 'next';
import { getFirestoreJobs } from '@/lib/firestore-db';
import JobsClientView from './JobsClientView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Latest Tech Jobs & Market Openings | Innovateria',
  description:
    'Explore live software engineering, Next.js, React, Flutter, Android, AI/ML, DevOps, and digital marketing job openings curated from market feeds and Gemini AI.',
  alternates: { canonical: 'https://innovateria.in/jobs' },
  openGraph: {
    title: 'Latest Tech Jobs & Market Openings | Innovateria',
    description:
      'Live software engineering, mobile app, cloud, AI, and remote tech job opportunities updated continuously.',
    url: 'https://innovateria.in/jobs',
    type: 'website',
  },
};

export default async function JobsPage() {
  const jobs = await getFirestoreJobs();

  return <JobsClientView initialJobs={jobs} />;
}
