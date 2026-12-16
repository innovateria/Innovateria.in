'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  Search,
  X,
  MapPin,
  Clock,
  Sparkles,
  ExternalLink,
  Building2,
  CheckCircle2,
  Globe,
  Layers,
  ArrowRight,
  Star,
  Cpu,
  FileText,
} from 'lucide-react';
import { JobListingCMS } from '@/lib/crm-store';
import JobDescriptionContent from '@/components/JobDescriptionContent';

interface JobsClientViewProps {
  initialJobs: JobListingCMS[];
}

function formatRelativeDate(isoDate: string): string {
  const time = new Date(isoDate).getTime();
  if (Number.isNaN(time)) return 'Recently';
  const diffHours = Math.max(0, Math.floor((Date.now() - time) / (1000 * 60 * 60)));
  if (diffHours < 1) return 'Just now';
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1d ago';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function JobsClientView({ initialJobs }: JobsClientViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedWorkplace, setSelectedWorkplace] = useState<'All' | 'Remote' | 'Hybrid' | 'On-site'>('All');
  const [selectedJob, setSelectedJob] = useState<JobListingCMS | null>(null);

  const activeJobs = useMemo(
    () => initialJobs.filter((job) => job.status !== 'archived'),
    [initialJobs]
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const job of activeJobs) {
      const cat = job.category || 'Software Engineering';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return ['All', ...Array.from(counts.keys()).sort()];
  }, [activeJobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return activeJobs.filter((job) => {
      if (selectedCategory !== 'All' && job.category !== selectedCategory) return false;
      if (selectedWorkplace !== 'All' && job.workplaceType !== selectedWorkplace) return false;
      if (!q) return true;

      const haystack = [
        job.title,
        job.company,
        job.location,
        job.category,
        job.description,
        job.source,
        ...(job.skills || []),
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [activeJobs, selectedCategory, selectedWorkplace, searchQuery]);

  const stats = useMemo(() => {
    const remoteCount = activeJobs.filter((j) => j.workplaceType === 'Remote').length;
    const aiCount = activeJobs.filter((j) => j.aiCurated).length;
    const sourcesCount = new Set(activeJobs.map((j) => j.source)).size;
    const latestSync = activeJobs[0]?.syncedAt ? formatRelativeDate(activeJobs[0].syncedAt) : 'Live';
    return {
      total: activeJobs.length,
      remote: remoteCount,
      aiCurated: aiCount,
      sources: sourcesCount,
      latestSync,
    };
  }, [activeJobs]);

  return (
    <div className="min-h-screen bg-[color:var(--bg-primary)] text-[color:var(--text-primary)] transition-colors duration-300 selection:bg-brand-500/30">
      {/* ======= HERO SECTION ======= */}
      <section className="relative pt-12 sm:pt-16 pb-10 overflow-hidden border-b border-[color:var(--border-color)]">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-brand-500/15 rounded-full blur-3xl -z-10 pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl -z-10 pointer-events-none" />

        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 2xl:px-16 text-center space-y-6">
          <div className="inline-flex items-center space-x-2 bg-brand-500/10 border border-brand-500/30 px-4 py-1.5 rounded-full text-brand-500 dark:text-brand-400 text-xs font-bold tracking-wider uppercase shadow-sm">
            <Sparkles size={14} />
            <span>AI-Curated Tech &amp; Digital Market Board</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight max-w-4xl mx-auto">
            Latest <span className="text-gradient-brand">Tech Jobs</span> in the Market
          </h1>

          <p className="text-sm sm:text-base text-[color:var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
            Discover verified software engineering, mobile, AI, cloud, and digital growth opportunities continuously curated from live global feeds and Gemini AI intelligence.
          </p>

          {/* Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-4xl mx-auto pt-4">
            <div className="glass-card p-4 rounded-2xl border border-[color:var(--border-color)] text-center space-y-1">
              <span className="text-2xl sm:text-3xl font-extrabold text-[color:var(--text-primary)] font-mono">
                {stats.total}
              </span>
              <span className="text-xs text-[color:var(--text-muted)] block font-medium">Active Openings</span>
            </div>
            <div className="glass-card p-4 rounded-2xl border border-[color:var(--border-color)] text-center space-y-1">
              <span className="text-2xl sm:text-3xl font-extrabold text-brand-500 dark:text-brand-400 font-mono">
                {stats.remote}
              </span>
              <span className="text-xs text-[color:var(--text-muted)] block font-medium">Remote Friendly</span>
            </div>
            <div className="glass-card p-4 rounded-2xl border border-[color:var(--border-color)] text-center space-y-1">
              <span className="text-2xl sm:text-3xl font-extrabold text-blue-500 dark:text-blue-400 font-mono">
                {stats.sources || 1}
              </span>
              <span className="text-xs text-[color:var(--text-muted)] block font-medium">Verified Sources</span>
            </div>
            <div className="glass-card p-4 rounded-2xl border border-[color:var(--border-color)] text-center space-y-1">
              <span className="text-2xl sm:text-3xl font-extrabold text-emerald-500 dark:text-emerald-400 font-mono">
                {stats.latestSync}
              </span>
              <span className="text-xs text-[color:var(--text-muted)] block font-medium">Last Market Sync</span>
            </div>
          </div>
        </div>
      </section>

      {/* ======= INTERACTIVE FILTER & JOB BOARD ======= */}
      <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 2xl:px-16 py-10 sm:py-12 space-y-8">
        <div className="glass-card p-4 sm:p-5 rounded-3xl border border-[color:var(--border-color)] shadow-2xl space-y-4">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
            {/* Search Box */}
            <div className="relative w-full lg:w-96">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, company, Next.js, Flutter, Python..."
                className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] text-[color:var(--text-primary)] text-xs sm:text-sm placeholder-[color:var(--text-muted)] focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Workplace Pills & Count */}
            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
              <div className="flex items-center space-x-1.5 bg-[color:var(--card-inner-bg)] p-1 rounded-2xl border border-[color:var(--border-color)]">
                {(['All', 'Remote', 'Hybrid', 'On-site'] as const).map((wp) => (
                  <button
                    key={wp}
                    onClick={() => setSelectedWorkplace(wp)}
                    className={`text-xs px-3 py-1.5 rounded-xl font-semibold transition-all cursor-pointer ${
                      selectedWorkplace === wp
                        ? 'bg-gradient-brand text-white shadow-md'
                        : 'text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]'
                    }`}
                  >
                    {wp}
                  </button>
                ))}
              </div>

              <div className="flex items-center space-x-2 text-xs text-[color:var(--text-muted)]">
                <span>Showing</span>
                <span className="px-2.5 py-1 rounded-lg bg-brand-500/20 text-brand-500 dark:text-brand-400 font-mono font-bold border border-brand-500/30">
                  {filteredJobs.length} of {activeJobs.length}
                </span>
              </div>
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 pt-2 border-t border-[color:var(--border-color)] scrollbar-none">
            {categories.map((cat) => {
              const count =
                cat === 'All'
                  ? activeJobs.length
                  : activeJobs.filter((j) => j.category === cat).length;

              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`text-xs px-4 py-2 rounded-xl font-semibold transition-all shrink-0 cursor-pointer flex items-center space-x-1.5 ${
                    selectedCategory === cat
                      ? 'bg-gradient-brand text-white shadow-lg shadow-brand-500/20 scale-[1.02]'
                      : 'bg-[color:var(--card-inner-bg)] hover:bg-[color:var(--surface)] text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)] border border-[color:var(--border-color)]'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                      selectedCategory === cat
                        ? 'bg-white/20 text-white'
                        : 'bg-[color:var(--card-bg)] text-[color:var(--text-muted)]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Jobs Grid */}
        {filteredJobs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
            {filteredJobs.map((job) => {
              const isExternal = /^https?:\/\//i.test(job.applyUrl);
              return (
                <div
                  key={job.id}
                  onClick={() => setSelectedJob(job)}
                  className="glass-card glass-card-hover rounded-3xl p-5 sm:p-6 border border-[color:var(--border-color)] bg-[color:var(--card-bg)] flex flex-col justify-between space-y-4 group cursor-pointer relative overflow-hidden transition-all duration-300"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-brand-500/5 rounded-full blur-xl group-hover:bg-brand-500/15 transition-all pointer-events-none" />

                  <div className="space-y-4 relative z-10">
                    {/* Top Meta Badges */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-brand-500 dark:text-brand-400 uppercase tracking-wider bg-brand-500/10 px-2.5 py-1 rounded-md border border-brand-500/20 truncate">
                        {job.category}
                      </span>

                      <div className="flex items-center space-x-1.5 shrink-0">
                        {job.aiCurated && (
                          <span
                            title="Curated with Gemini AI"
                            className="inline-flex items-center space-x-1 text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20"
                          >
                            <Sparkles size={10} />
                            <span>Gemini</span>
                          </span>
                        )}
                        {job.featured && (
                          <span className="text-amber-400" title="Featured Opening">
                            <Star size={13} className="fill-amber-400" />
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Company Header & Title */}
                    <div className="flex items-start space-x-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] flex items-center justify-center shrink-0 overflow-hidden">
                        {job.companyLogo ? (
                          <img
                            src={job.companyLogo}
                            alt={job.company}
                            className="w-8 h-8 object-contain"
                          />
                        ) : (
                          <Building2 size={20} className="text-brand-500" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="text-base sm:text-lg font-bold text-[color:var(--text-primary)] group-hover:text-brand-500 transition-colors leading-snug line-clamp-2">
                          {job.title}
                        </h3>
                        <p className="text-xs font-semibold text-brand-500 dark:text-brand-400 truncate mt-0.5">
                          {job.company}
                        </p>
                      </div>
                    </div>

                    {/* Location & Timing Pills */}
                    <div className="flex flex-wrap gap-2 text-[11px] text-[color:var(--text-muted)]">
                      <span className="inline-flex items-center space-x-1 bg-[color:var(--card-inner-bg)] px-2.5 py-1 rounded-lg border border-[color:var(--border-color)]">
                        <MapPin size={11} className="text-brand-500 shrink-0" />
                        <span className="truncate max-w-[140px]">{job.location}</span>
                      </span>
                      <span className="inline-flex items-center space-x-1 bg-[color:var(--card-inner-bg)] px-2.5 py-1 rounded-lg border border-[color:var(--border-color)]">
                        <Globe size={11} className="text-blue-400 shrink-0" />
                        <span>{job.workplaceType}</span>
                      </span>
                      <span className="inline-flex items-center space-x-1 bg-[color:var(--card-inner-bg)] px-2.5 py-1 rounded-lg border border-[color:var(--border-color)]">
                        <Clock size={11} className="text-emerald-400 shrink-0" />
                        <span>{formatRelativeDate(job.postedAt)}</span>
                      </span>
                    </div>

                    {/* Description */}
                    <p className="text-xs text-[color:var(--text-secondary)] line-clamp-3 leading-relaxed">
                      {job.description}
                    </p>

                    {/* Skills Tags */}
                    {job.skills && job.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {job.skills.slice(0, 5).map((skill, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/5 border border-[color:var(--border-color)] text-[color:var(--text-secondary)]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="pt-3 border-t border-[color:var(--border-color)] flex items-center justify-between gap-2 relative z-10">
                    <div className="text-[11px] min-w-0">
                      {job.salary ? (
                        <span className="font-bold text-emerald-400 block truncate">{job.salary}</span>
                      ) : (
                        <span className="text-[color:var(--text-muted)] truncate block">
                          {job.experienceLevel || job.jobType}
                        </span>
                      )}
                      <span className="text-[10px] text-[color:var(--text-muted)] block truncate">
                        via {job.source}
                      </span>
                    </div>

                    {isExternal ? (
                      <a
                        href={job.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center space-x-1.5 bg-gradient-brand text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-md hover:opacity-90 transition-all shrink-0"
                      >
                        <span>Apply</span>
                        <ExternalLink size={12} />
                      </a>
                    ) : (
                      <Link
                        href={job.applyUrl || '/contact'}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center space-x-1.5 bg-gradient-brand text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-md hover:opacity-90 transition-all shrink-0"
                      >
                        <span>Apply</span>
                        <ArrowRight size={12} />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="glass-card rounded-3xl p-12 text-center border border-[color:var(--border-color)] space-y-4">
            <Briefcase size={36} className="mx-auto text-brand-500 opacity-70" />
            <h3 className="text-lg font-bold">No matching job openings found</h3>
            <p className="text-xs text-[color:var(--text-muted)] max-w-md mx-auto">
              Try clearing your search query or switching to &quot;All&quot; categories and workplace types.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
                setSelectedWorkplace('All');
              }}
              className="px-5 py-2 rounded-full bg-brand-500/20 text-brand-400 border border-brand-500/30 text-xs font-bold hover:bg-brand-500 hover:text-white transition-all"
            >
              Reset Filters
            </button>
          </div>
        )}
      </section>

      {/* ======= JOB DETAILS MODAL (COMPLETE JD) ======= */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedJob(null)}
        >
          <div
            className="glass-card w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl border border-[color:var(--border-color)] bg-[color:var(--card-bg)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border-color)] p-6 sm:px-8 sm:pt-7 sm:pb-4 shrink-0">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold text-brand-400 uppercase tracking-wider bg-brand-500/10 px-2.5 py-0.5 rounded-md border border-brand-500/20">
                    {selectedJob.category}
                  </span>
                  <span className="text-[10px] font-semibold text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded-md border border-blue-500/20">
                    {selectedJob.workplaceType} • {selectedJob.jobType}
                  </span>
                  {selectedJob.aiCurated && (
                    <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-md border border-amber-500/20">
                      <Sparkles size={10} />
                      <span>Gemini Curated</span>
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[color:var(--text-primary)]">
                  {selectedJob.title}
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-brand-400">
                  {selectedJob.company} — {selectedJob.location}
                </p>
              </div>

              <button
                onClick={() => setSelectedJob(null)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[color:var(--text-muted)] hover:text-white transition-colors shrink-0"
                aria-label="Close job details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:px-8 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)]">
                  <span className="text-[10px] text-[color:var(--text-muted)] block">Experience</span>
                  <strong className="text-[color:var(--text-primary)]">
                    {selectedJob.experienceLevel || 'Mid-Senior'}
                  </strong>
                </div>
                <div className="p-3 rounded-2xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)]">
                  <span className="text-[10px] text-[color:var(--text-muted)] block">Compensation</span>
                  <strong className="text-emerald-400">
                    {selectedJob.salary || 'Competitive / Market'}
                  </strong>
                </div>
                <div className="p-3 rounded-2xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-[color:var(--text-muted)] block">Market Source</span>
                  <strong className="text-[color:var(--text-primary)]">{selectedJob.source}</strong>
                </div>
              </div>

              {selectedJob.description && (
                <div className="p-4 rounded-2xl bg-brand-500/5 border border-brand-500/20 space-y-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-400 flex items-center space-x-1.5">
                    <Layers size={13} className="text-brand-500" />
                    <span>Role Overview</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-[color:var(--text-secondary)] leading-relaxed">
                    {selectedJob.description}
                  </p>
                </div>
              )}

              {selectedJob.highlights && selectedJob.highlights.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--text-muted)]">
                    Key Highlights
                  </h4>
                  <ul className="space-y-2">
                    {selectedJob.highlights.map((item, idx) => (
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

              <div className="space-y-3 pt-2 border-t border-[color:var(--border-color)]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--text-muted)] flex items-center space-x-1.5">
                  <FileText size={13} className="text-brand-500" />
                  <span>Complete Job Description (JD)</span>
                </h4>
                <JobDescriptionContent
                  fullDescription={selectedJob.fullDescription}
                  summary={selectedJob.description}
                />
              </div>

              {selectedJob.skills && selectedJob.skills.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[color:var(--border-color)]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--text-muted)] flex items-center space-x-1.5">
                    <Cpu size={13} className="text-brand-500" />
                    <span>Required Technologies</span>
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedJob.skills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="text-xs px-3 py-1 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-400 font-semibold"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 p-5 sm:px-8 border-t border-[color:var(--border-color)] bg-[color:var(--card-bg)] shrink-0">
              <button
                onClick={() => setSelectedJob(null)}
                className="py-3 px-5 rounded-xl glass-card text-xs font-semibold text-[color:var(--text-secondary)] hover:text-white border border-[color:var(--border-color)] transition-all"
              >
                Close
              </button>
              <Link
                href={`/jobs/${selectedJob.id}`}
                className="inline-flex items-center justify-center space-x-1.5 py-3 px-5 rounded-xl glass-card text-xs font-semibold text-brand-400 hover:text-white border border-brand-500/30 transition-all"
              >
                <FileText size={13} />
                <span>Open Full Page JD</span>
              </Link>
              {/^https?:\/\//i.test(selectedJob.applyUrl) ? (
                <a
                  href={selectedJob.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center space-x-2 bg-gradient-brand text-white py-3 rounded-xl text-xs font-bold shadow-lg shadow-brand-500/25 hover:opacity-90 transition-all"
                >
                  <span>Apply on {selectedJob.source}</span>
                  <ExternalLink size={14} />
                </a>
              ) : (
                <Link
                  href={selectedJob.applyUrl || '/contact'}
                  className="flex-1 inline-flex items-center justify-center space-x-2 bg-gradient-brand text-white py-3 rounded-xl text-xs font-bold shadow-lg shadow-brand-500/25 hover:opacity-90 transition-all"
                >
                  <span>Apply with Innovateria</span>
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======= BOTTOM CTA BANNER ======= */}
      <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 2xl:px-16 pb-20 pt-4">
        <div className="glass-card rounded-3xl p-8 sm:p-12 border border-brand-500/30 text-center space-y-5 relative overflow-hidden bg-gradient-to-r from-brand-500/10 via-blue-600/10 to-indigo-600/10 shadow-2xl">
          <div className="space-y-3 max-w-2xl mx-auto">
            <span className="text-xs font-bold text-brand-500 dark:text-brand-400 uppercase tracking-widest bg-brand-500/20 px-3.5 py-1.5 rounded-full border border-brand-500/30">
              Hiring or Building a Tech Team?
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Need Dedicated Developers or Agency Engineering?
            </h2>
            <p className="text-xs sm:text-sm text-[color:var(--text-secondary)] leading-relaxed">
              Partner with Innovateria for full-cycle Android, Next.js, SaaS, and AI engineering—or submit your resume to collaborate with our core team.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/contact"
              className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 bg-gradient-brand text-white font-bold text-xs sm:text-sm px-8 py-3.5 rounded-full shadow-xl shadow-brand-500/30 hover:scale-[1.02] transition-all"
            >
              <span>Connect With Innovateria</span>
              <ArrowRight size={16} />
            </Link>
            <Link
              href="/projects"
              className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 glass-card hover:bg-[color:var(--surface)] text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] font-semibold text-xs sm:text-sm px-6 py-3.5 rounded-full border border-[color:var(--border-color)] transition-colors"
            >
              <span>Explore Our Work</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
