'use client';

import { useState, useEffect } from 'react';
import {
  Briefcase,
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
  Star,
  ExternalLink,
  Search,
  MapPin,
  X,
  CheckCircle2,
  AlertCircle,
  Archive,
  Edit3,
} from 'lucide-react';
import { JobListingCMS } from '@/lib/crm-store';

interface SyncTelemetry {
  geminiConfigured: boolean;
  geminiSearchUsed: boolean;
  geminiEnrichmentUsed: boolean;
  geminiGroundedCount: number;
  marketFeedCount: number;
  addedCount: number;
  updatedCount: number;
  archivedCount?: number;
  totalSynced: number;
  sourcesUsed: string[];
  warnings: string[];
  syncedAt: string;
}

const JOB_CATEGORIES = [
  'Software Engineering',
  'Mobile Development',
  'Frontend & Web',
  'Backend & Full-Stack',
  'AI & Data',
  'DevOps & Cloud',
  'UI/UX & Design',
  'Marketing & SEO',
  'Product & QA',
  'Banking & Finance',
];

const EMPTY_FORM = {
  title: '',
  company: 'Innovateria',
  location: 'Remote / India',
  workplaceType: 'Remote' as JobListingCMS['workplaceType'],
  jobType: 'Full-Time' as JobListingCMS['jobType'],
  category: 'Software Engineering',
  experienceLevel: 'Mid-Senior',
  salary: '',
  description: '',
  fullDescription: '',
  highlights: '',
  skills: 'Next.js, TypeScript, Firebase',
  applyUrl: '/contact',
  source: 'Innovateria Careers',
  featured: false,
};

export default function AdminJobsPage() {
  const [jobs, setJobs] = useState<JobListingCMS[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [syncTelemetry, setSyncTelemetry] = useState<SyncTelemetry | null>(null);
  const [syncError, setSyncError] = useState('');

  // Sync query controls (leave empty to sync balanced jobs across all 9 fields)
  const [syncQuery, setSyncQuery] = useState('');
  const [syncLocation, setSyncLocation] = useState('');
  const [syncLimit, setSyncLimit] = useState(0);

  // Filter
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingJob, setEditingJob] = useState<JobListingCMS | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const fetchJobs = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/jobs');
      const data = await res.json();
      if (data.success) {
        setJobs(data.jobs || []);
        setGeminiConfigured(Boolean(data.geminiConfigured));
      }
    } catch (err) {
      console.error('Error fetching admin jobs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  const handleSyncLatestJobs = async () => {
    try {
      setSyncing(true);
      setSyncError('');
      setSyncTelemetry(null);

      const res = await fetch('/api/admin/jobs/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: syncQuery,
          location: syncLocation,
          limit: syncLimit,
          useGeminiSearch: true,
          useMarketFeeds: true,
          enrichWithGemini: true,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setSyncError(data.error || 'Failed to sync jobs');
      } else {
        setSyncTelemetry(data);
        setGeminiConfigured(Boolean(data.geminiConfigured));
        await fetchJobs();
      }
    } catch (err: any) {
      setSyncError(err?.message || 'Network error syncing jobs');
    } finally {
      setSyncing(false);
    }
  };

  const openCreateModal = () => {
    setEditingJob(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEditModal = (job: JobListingCMS) => {
    setEditingJob(job);
    setForm({
      title: job.title,
      company: job.company,
      location: job.location,
      workplaceType: job.workplaceType,
      jobType: job.jobType,
      category: job.category,
      experienceLevel: job.experienceLevel || 'Mid-Senior',
      salary: job.salary || '',
      description: job.description,
      fullDescription: job.fullDescription || job.description,
      highlights: (job.highlights || []).join('\n'),
      skills: (job.skills || []).join(', '),
      applyUrl: job.applyUrl,
      source: job.source,
      featured: job.featured,
    });
    setShowModal(true);
  };

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...(editingJob ? { id: editingJob.id } : {}),
      ...form,
      highlights: form.highlights
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      skills: form.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      sourceType: editingJob ? editingJob.sourceType : 'manual',
    };

    try {
      const res = await fetch('/api/admin/jobs', {
        method: editingJob ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setShowModal(false);
        setEditingJob(null);
        await fetchJobs();
      }
    } catch (err) {
      console.error('Error saving job:', err);
    }
  };

  const handleToggleField = async (job: JobListingCMS, field: 'featured' | 'status') => {
    const updates =
      field === 'featured'
        ? { id: job.id, featured: !job.featured }
        : { id: job.id, status: job.status === 'archived' ? 'active' : 'archived' };

    try {
      const res = await fetch('/api/admin/jobs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) await fetchJobs();
    } catch (err) {
      console.error('Error toggling job field:', err);
    }
  };

  const handleDeleteJob = async (id: string) => {
    if (!confirm('Remove this job listing from Firestore?')) return;
    try {
      const res = await fetch(`/api/admin/jobs?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) await fetchJobs();
    } catch (err) {
      console.error('Error deleting job:', err);
    }
  };

  const activeCount = jobs.filter((j) => j.status !== 'archived').length;
  const archivedCount = jobs.filter((j) => j.status === 'archived').length;

  const filteredJobs = jobs.filter((job) => {
    if (statusFilter === 'active' && job.status === 'archived') return false;
    if (statusFilter === 'archived' && job.status !== 'archived') return false;
    const q = searchFilter.toLowerCase().trim();
    if (!q) return true;
    return [job.title, job.company, job.location, job.category, job.source, ...(job.skills || [])]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="h-full overflow-y-auto pr-1 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center space-x-2">
            <Briefcase size={24} className="text-brand-500" />
            <span>Market Jobs &amp; Gemini Scraper CMS</span>
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            Fetch live market openings via Gemini Search Grounding + public job feeds, curate with AI, and manage internal careers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center space-x-1.5 text-[11px] font-bold px-3 py-1.5 rounded-xl border ${
              geminiConfigured
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
            }`}
          >
            <Sparkles size={13} />
            <span>
              {geminiConfigured
                ? 'Gemini AI Active'
                : 'Live Feeds Ready (Add GEMINI_API_KEY for AI Search)'}
            </span>
          </span>

          <button
            onClick={openCreateModal}
            className="inline-flex items-center space-x-2 bg-gradient-brand text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg shadow-brand-500/20 hover:opacity-90 transition-all"
          >
            <Plus size={15} />
            <span>Post Custom Job</span>
          </button>
        </div>
      </div>

      {/* Gemini & Live Feed Sync Panel */}
      <div className="glass-card rounded-3xl p-5 border border-brand-500/30 bg-gradient-to-r from-brand-500/10 via-blue-600/5 to-transparent space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 space-y-1">
            <label className="text-[11px] font-semibold text-gray-300 block">
              Target Roles / Keywords
            </label>
            <input
              type="text"
              value={syncQuery}
              onChange={(e) => setSyncQuery(e.target.value)}
              placeholder="e.g. Next.js, Flutter, AI Engineer, React"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F17]/80 border border-white/10 text-xs text-white focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="text-[11px] font-semibold text-gray-300 block">
              Location Filter (Optional)
            </label>
            <input
              type="text"
              value={syncLocation}
              onChange={(e) => setSyncLocation(e.target.value)}
              placeholder="e.g. India, Remote, Worldwide"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F17]/80 border border-white/10 text-xs text-white focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="text-[11px] font-semibold text-gray-300 block">Sync Scope</label>
            <select
              value={syncLimit}
              onChange={(e) => setSyncLimit(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0B0F17]/80 border border-white/10 text-xs text-white focus:outline-none focus:border-brand-500"
            >
              <option value={0}>Sync ALL Fetched Jobs</option>
              <option value={45}>Top 45 Jobs</option>
              <option value={80}>Top 80 Jobs</option>
              <option value={150}>Top 150 Jobs</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              onClick={handleSyncLatestJobs}
              disabled={syncing}
              className="w-full inline-flex items-center justify-center space-x-2 bg-gradient-brand text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-brand-500/25 hover:opacity-90 disabled:opacity-60 transition-all"
            >
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              <span>{syncing ? 'Syncing...' : 'Sync Market Jobs'}</span>
            </button>
          </div>
        </div>

        {syncError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center space-x-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{syncError}</span>
          </div>
        )}

        {syncTelemetry && (
          <div className="p-4 rounded-2xl bg-[#0B0F17]/70 border border-white/10 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-400 font-semibold">
              <div className="flex items-center space-x-2">
                <CheckCircle2 size={15} />
                <span>
                  Synced {syncTelemetry.totalSynced} jobs ({syncTelemetry.addedCount} new,{' '}
                  {syncTelemetry.updatedCount} refreshed
                  {syncTelemetry.archivedCount ? `, ${syncTelemetry.archivedCount} archived >30d` : ''})
                </span>
              </div>
              <span className="text-[11px] text-gray-400">
                Sources: {syncTelemetry.sourcesUsed.join(', ') || 'None'}
              </span>
            </div>

            {syncTelemetry.warnings.length > 0 && (
              <div className="text-[11px] text-amber-300/90 space-y-1 pt-1">
                {syncTelemetry.warnings.map((w, idx) => (
                  <p key={idx}>• {w}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Search Bar & Active/Archived Tabs */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              statusFilter === 'all'
                ? 'bg-gradient-brand text-white border-transparent'
                : 'bg-white/5 border-white/10 text-gray-300 hover:text-white'
            }`}
          >
            All ({jobs.length})
          </button>
          <button
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              statusFilter === 'active'
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                : 'bg-white/5 border-white/10 text-gray-300 hover:text-white'
            }`}
          >
            Active ≤30d ({activeCount})
          </button>
          <button
            onClick={() => setStatusFilter('archived')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              statusFilter === 'archived'
                ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                : 'bg-white/5 border-white/10 text-gray-300 hover:text-white'
            }`}
          >
            Archived &gt;30d ({archivedCount})
          </button>
        </div>

        <div className="relative w-full lg:w-80">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Filter stored jobs..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white focus:outline-none focus:border-brand-500"
          />
        </div>
      </div>

      {/* Jobs Grid */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pb-6">
          {filteredJobs.map((job) => (
            <div
              key={job.id}
              className={`glass-card rounded-2xl p-5 border flex flex-col justify-between space-y-4 ${
                job.status === 'archived'
                  ? 'border-white/5 opacity-60'
                  : 'border-white/10 hover:border-brand-500/40'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-400 bg-brand-500/10 px-2.5 py-0.5 rounded-md border border-brand-500/20 truncate">
                    {job.category}
                  </span>
                  <div className="flex items-center space-x-1.5 text-[10px]">
                    {job.status === 'archived' && (
                      <span className="px-2 py-0.5 rounded-md bg-gray-500/20 text-gray-300 border border-gray-500/30 font-semibold">
                        Archived
                      </span>
                    )}
                    {job.aiCurated && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
                        Gemini
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-white/5 text-gray-300 border border-white/10">
                      {job.source}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold text-white line-clamp-1">{job.title}</h3>
                  <p className="text-xs text-brand-400 font-semibold">
                    {job.company} • {job.workplaceType}
                  </p>
                  <p className="text-[11px] text-gray-400 flex items-center space-x-1 mt-1">
                    <MapPin size={11} />
                    <span className="truncate">{job.location}</span>
                  </p>
                </div>

                <p className="text-xs text-gray-300 line-clamp-2 leading-relaxed">
                  {job.description}
                </p>

                <div className="flex flex-wrap gap-1">
                  {(job.skills || []).slice(0, 4).map((skill, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-300"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/10">
                <a
                  href={job.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1 text-xs text-brand-400 hover:text-white"
                >
                  <span>Apply Link</span>
                  <ExternalLink size={12} />
                </a>

                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={() => handleToggleField(job, 'featured')}
                    title={job.featured ? 'Unfeature' : 'Mark Featured'}
                    className={`p-1.5 rounded-lg border transition-colors ${
                      job.featured
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                        : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
                    }`}
                  >
                    <Star size={14} className={job.featured ? 'fill-amber-400' : ''} />
                  </button>
                  <button
                    onClick={() => handleToggleField(job, 'status')}
                    title={job.status === 'archived' ? 'Restore Active' : 'Archive Job'}
                    className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-white transition-colors"
                  >
                    <Archive size={14} />
                  </button>
                  <button
                    onClick={() => openEditModal(job)}
                    title="Edit Job"
                    className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-white transition-colors"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    onClick={() => handleDeleteJob(job.id)}
                    title="Delete Job"
                    className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Job Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveJob}
            className="glass-card w-full max-w-2xl rounded-3xl border border-white/15 bg-[#0E1422] p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-lg font-bold text-white">
                {editingJob ? 'Edit Job Listing' : 'Post New Job Opening'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Job Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Company *</label>
                <input
                  required
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0F17] border border-white/10 text-white"
                >
                  {JOB_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Location</label>
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Workplace Type</label>
                <select
                  value={form.workplaceType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      workplaceType: e.target.value as JobListingCMS['workplaceType'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0F17] border border-white/10 text-white"
                >
                  <option value="Remote">Remote</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="On-site">On-site</option>
                </select>
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Employment Type</label>
                <select
                  value={form.jobType}
                  onChange={(e) =>
                    setForm({ ...form, jobType: e.target.value as JobListingCMS['jobType'] })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0F17] border border-white/10 text-white"
                >
                  <option value="Full-Time">Full-Time</option>
                  <option value="Part-Time">Part-Time</option>
                  <option value="Contract">Contract</option>
                  <option value="Internship">Internship</option>
                  <option value="Freelance">Freelance</option>
                </select>
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Salary / Range</label>
                <input
                  value={form.salary}
                  onChange={(e) => setForm({ ...form, salary: e.target.value })}
                  placeholder="e.g. ₹10-18 LPA or $80k-$110k"
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Apply URL</label>
                <input
                  value={form.applyUrl}
                  onChange={(e) => setForm({ ...form, applyUrl: e.target.value })}
                  placeholder="https://... or /contact"
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Skills (comma separated)</label>
                <input
                  value={form.skills}
                  onChange={(e) => setForm({ ...form, skills: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Short Card Summary *</label>
                <textarea
                  required
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Complete Job Description (Full JD)</label>
                <textarea
                  rows={5}
                  value={form.fullDescription}
                  onChange={(e) => setForm({ ...form, fullDescription: e.target.value })}
                  placeholder="Full responsibilities, requirements, qualifications, and benefits..."
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Key Highlights (one per line)</label>
                <textarea
                  rows={3}
                  value={form.highlights}
                  onChange={(e) => setForm({ ...form, highlights: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                />
              </div>
              <label className="inline-flex items-center space-x-2 text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                />
                <span>Feature this job at the top of the Jobs board</span>
              </label>
            </div>

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl bg-white/5 text-xs text-gray-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-gradient-brand text-white text-xs font-bold"
              >
                {editingJob ? 'Save Changes' : 'Publish Job'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
