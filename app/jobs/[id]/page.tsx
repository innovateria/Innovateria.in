import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  FileText,
  Globe,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { fetchFirestoreDoc, getFirestoreJobs } from '@/lib/firestore-db';
import { JobListingCMS } from '@/lib/crm-store';
import JobDescriptionContent from '@/components/JobDescriptionContent';
import JobDetailActions from '@/components/JobDetailActions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const job = await fetchFirestoreDoc<JobListingCMS>('jobs', id);

  if (!job) {
    return {
      title: 'Job Not Found | Innovateria',
      description: 'The requested job listing could not be found.',
    };
  }

  return {
    title: `${job.title} at ${job.company} | Innovateria Jobs`,
    description: job.description || `${job.title} (${job.workplaceType}) at ${job.company}.`,
    alternates: { canonical: `https://innovateria.in/jobs/${id}` },
    openGraph: {
      title: `${job.title} at ${job.company} | Innovateria Jobs`,
      description: job.description || `${job.title} opening at ${job.company}.`,
      url: `https://innovateria.in/jobs/${id}`,
      type: 'website',
    },
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const allJobs = await getFirestoreJobs();
  const job = allJobs.find((item) => item.id === id);

  if (!job) {
    notFound();
  }

  const relatedJobs = allJobs
    .filter((item) => item.id !== job.id && item.status !== 'archived')
    .sort((a, b) => Number(b.category === job.category) - Number(a.category === job.category))
    .slice(0, 3);

  const isExternal = /^https?:\/\//i.test(job.applyUrl);
  const postedLabel = new Date(job.postedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const wordCount = (job.fullDescription || job.description || '').split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 220));

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 2xl:px-16 py-8 sm:py-12 space-y-10 sm:space-y-14">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/jobs"
          className="inline-flex items-center space-x-2 text-xs font-bold text-brand-400 hover:text-white bg-brand-500/10 hover:bg-brand-500/20 border border-brand-500/30 px-4 py-2 rounded-full transition-all"
        >
          <ArrowLeft size={14} />
          <span>Back to All Jobs</span>
        </Link>

        <JobDetailActions jobId={job.id} jobTitle={job.title} company={job.company} />
      </div>

      {job.status === 'archived' && (
        <div className="glass-card rounded-2xl p-4 border border-amber-500/30 bg-amber-500/10 text-xs text-amber-300 flex items-center justify-between gap-3">
          <span>
            <strong>Archived Opening:</strong> This job posting is over 30 days old (posted {postedLabel}) and has been moved to our stored job archive.
          </span>
          <Link href="/jobs" className="text-amber-200 underline font-bold shrink-0">
            Browse Active Jobs
          </Link>
        </div>
      )}

      {/* Header & Apply Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          <div className="glass-card rounded-3xl p-6 sm:p-8 border border-[color:var(--border-color)] space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-brand-400 uppercase tracking-wider bg-brand-500/10 border border-brand-500/20 px-3 py-1 rounded-full">
                {job.category}
              </span>
              <span className="text-xs font-semibold text-blue-400 bg-blue-500/10 border border-blue-500/20 px-3 py-1 rounded-full">
                {job.workplaceType} • {job.jobType}
              </span>
              {job.aiCurated && (
                <span className="inline-flex items-center space-x-1 text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full">
                  <Sparkles size={12} />
                  <span>Gemini Curated</span>
                </span>
              )}
            </div>

            <div className="flex items-start space-x-4">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] flex items-center justify-center shrink-0 overflow-hidden">
                {job.companyLogo ? (
                  <img
                    src={job.companyLogo}
                    alt={job.company}
                    className="w-10 h-10 object-contain"
                  />
                ) : (
                  <Building2 size={24} className="text-brand-500" />
                )}
              </div>
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-4xl font-extrabold text-[color:var(--text-primary)] tracking-tight leading-tight">
                  {job.title}
                </h1>
                <p className="text-sm sm:text-base font-semibold text-brand-400">
                  {job.company}
                </p>
                <div className="flex flex-wrap gap-3 text-xs text-[color:var(--text-muted)] pt-1">
                  <span className="inline-flex items-center space-x-1">
                    <MapPin size={13} className="text-brand-500" />
                    <span>{job.location}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1">
                    <Globe size={13} className="text-blue-400" />
                    <span>{job.workplaceType}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1">
                    <Clock size={13} className="text-emerald-400" />
                    <span>Posted {postedLabel}</span>
                  </span>
                </div>
              </div>
            </div>

            {job.description && (
              <div className="p-4 rounded-2xl bg-brand-500/5 border border-brand-500/20 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-400 block">
                  Role Overview
                </span>
                <p className="text-xs sm:text-sm text-[color:var(--text-secondary)] leading-relaxed">
                  {job.description}
                </p>
              </div>
            )}

            {/* Complete Job Description (Full JD) */}
            <div id="complete-jd" className="space-y-4 pt-4 border-t border-[color:var(--border-color)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-[color:var(--text-primary)] flex items-center space-x-2">
                  <FileText size={18} className="text-brand-500" />
                  <span>Complete Job Description</span>
                </h2>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] text-[color:var(--text-muted)]">
                  ~{readMinutes} min read
                </span>
              </div>
              <JobDescriptionContent
                fullDescription={job.fullDescription}
                summary={job.description}
              />
            </div>
          </div>
        </div>

        {/* Right Sidebar: Highlights, Skills & Direct Apply */}
        <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-28">
          <div className="glass-card rounded-3xl p-6 border border-[color:var(--border-color)] space-y-5">
            <h3 className="text-base font-bold text-[color:var(--text-primary)] border-b border-[color:var(--border-color)] pb-3">
              Position Snapshot
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-[color:var(--text-muted)]">Experience Level</span>
                <strong className="text-[color:var(--text-primary)]">
                  {job.experienceLevel || 'Mid-Senior'}
                </strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[color:var(--text-muted)]">Compensation</span>
                <strong className="text-emerald-400">
                  {job.salary || 'Competitive / Market'}
                </strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[color:var(--text-muted)]">Job Type</span>
                <strong className="text-[color:var(--text-primary)]">{job.jobType}</strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[color:var(--text-muted)]">Verified Source</span>
                <strong className="text-[color:var(--text-primary)]">{job.source}</strong>
              </div>
            </div>

            {job.highlights && job.highlights.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-[color:var(--border-color)]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--text-muted)]">
                  Key Highlights
                </h4>
                <ul className="space-y-2">
                  {job.highlights.map((item, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-[color:var(--text-secondary)] flex items-start space-x-2"
                    >
                      <CheckCircle2 size={14} className="text-brand-500 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {job.skills && job.skills.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-[color:var(--border-color)]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--text-muted)] flex items-center space-x-1.5">
                  <Cpu size={13} className="text-brand-500" />
                  <span>Required Skills</span>
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {job.skills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="text-xs px-2.5 py-1 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-400 font-semibold"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2">
              {isExternal ? (
                <a
                  href={job.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center space-x-2 bg-gradient-brand text-white py-3.5 rounded-xl text-xs font-bold shadow-lg shadow-brand-500/25 hover:opacity-90 transition-all"
                >
                  <span>Apply on {job.source}</span>
                  <ExternalLink size={14} />
                </a>
              ) : (
                <Link
                  href={job.applyUrl || '/contact'}
                  className="w-full inline-flex items-center justify-center space-x-2 bg-gradient-brand text-white py-3.5 rounded-xl text-xs font-bold shadow-lg shadow-brand-500/25 hover:opacity-90 transition-all"
                >
                  <span>Apply With Innovateria</span>
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Related Jobs */}
      {relatedJobs.length > 0 && (
        <section className="space-y-5 pt-4 border-t border-[color:var(--border-color)]">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[color:var(--text-primary)]">
              More Latest Openings
            </h2>
            <Link
              href="/jobs"
              className="text-xs font-bold text-brand-400 hover:text-white inline-flex items-center space-x-1"
            >
              <span>View All Jobs</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {relatedJobs.map((rel) => (
              <Link
                key={rel.id}
                href={`/jobs/${rel.id}`}
                className="glass-card glass-card-hover rounded-2xl p-5 border border-[color:var(--border-color)] space-y-2.5 block"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-400">
                  {rel.category} • {rel.workplaceType}
                </span>
                <h3 className="text-base font-bold text-[color:var(--text-primary)] line-clamp-1">
                  {rel.title}
                </h3>
                <p className="text-xs text-brand-400 font-semibold">{rel.company}</p>
                <p className="text-xs text-[color:var(--text-muted)] line-clamp-2">
                  {rel.description}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
