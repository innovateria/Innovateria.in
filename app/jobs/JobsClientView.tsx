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
  Building2,
  Globe,
  ArrowRight,
  Star,
  Bookmark,
  SlidersHorizontal,
  LayoutGrid,
  List,
  DollarSign,
  RotateCcw,
} from 'lucide-react';
import { JobListingCMS } from '@/lib/crm-store';
import { useSavedJobs } from '@/lib/use-saved-jobs';

interface JobsClientViewProps {
  initialJobs: JobListingCMS[];
}

type SortMode = 'newest' | 'featured' | 'title';
type ViewMode = 'grid' | 'list';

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
  const [selectedJobType, setSelectedJobType] = useState('All');
  const [selectedSkill, setSelectedSkill] = useState('');
  const [onlySalary, setOnlySalary] = useState(false);
  const [onlyGemini, setOnlyGemini] = useState(false);
  const [tabMode, setTabMode] = useState<'all' | 'saved'>('all');
  const [sortBy, setSortBy] = useState<SortMode>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { savedIds, toggleSaveJob, isJobSaved } = useSavedJobs();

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

  const jobTypes = useMemo(() => {
    const types = new Set(activeJobs.map((j) => j.jobType || 'Full-Time'));
    return ['All', ...Array.from(types)];
  }, [activeJobs]);

  const trendingSkills = useMemo(() => {
    const freq = new Map<string, number>();
    for (const job of activeJobs) {
      for (const skill of job.skills || []) {
        const clean = skill.trim();
        if (clean) freq.set(clean, (freq.get(clean) || 0) + 1);
      }
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name]) => name);
  }, [activeJobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const skillFilter = selectedSkill.toLowerCase().trim();

    const list = activeJobs.filter((job) => {
      if (tabMode === 'saved' && !savedIds.includes(job.id)) return false;
      if (selectedCategory !== 'All' && job.category !== selectedCategory) return false;
      if (selectedWorkplace !== 'All' && job.workplaceType !== selectedWorkplace) return false;
      if (selectedJobType !== 'All' && job.jobType !== selectedJobType) return false;
      if (onlySalary && !(job.salary || '').trim()) return false;
      if (onlyGemini && !job.aiCurated) return false;

      if (skillFilter) {
        const hasSkill = (job.skills || []).some((s) => s.toLowerCase() === skillFilter);
        if (!hasSkill) return false;
      }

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

    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'featured') {
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
      }
      return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
    });
  }, [
    activeJobs,
    tabMode,
    savedIds,
    selectedCategory,
    selectedWorkplace,
    selectedJobType,
    onlySalary,
    onlyGemini,
    selectedSkill,
    searchQuery,
    sortBy,
  ]);

  const hasActiveFilters = Boolean(
    searchQuery ||
    selectedCategory !== 'All' ||
    selectedWorkplace !== 'All' ||
    selectedJobType !== 'All' ||
    selectedSkill ||
    onlySalary ||
    onlyGemini ||
    tabMode === 'saved'
  );

  const resetAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedWorkplace('All');
    setSelectedJobType('All');
    setSelectedSkill('');
    setOnlySalary(false);
    setOnlyGemini(false);
    setTabMode('all');
  };

  const stats = useMemo(() => {
    const remoteCount = activeJobs.filter((j) => j.workplaceType === 'Remote').length;
    const hybridCount = activeJobs.filter((j) => j.workplaceType === 'Hybrid').length;
    const salaryCount = activeJobs.filter((j) => Boolean((j.salary || '').trim())).length;
    const sourcesCount = new Set(activeJobs.map((j) => j.source)).size;
    const latestSync = activeJobs[0]?.syncedAt ? formatRelativeDate(activeJobs[0].syncedAt) : 'Live';
    return {
      total: activeJobs.length,
      remote: remoteCount,
      hybrid: hybridCount,
      withSalary: salaryCount,
      sources: sourcesCount,
      latestSync,
    };
  }, [activeJobs]);

  return (
    <div className="min-h-screen bg-[color:var(--bg-primary)] text-[color:var(--text-primary)] transition-colors duration-300 selection:bg-brand-500/30">
      {/* ======= COMPACT JOB-FIRST COMMAND HEADER ======= */}
      <section className="relative pt-6 sm:pt-8 pb-5 border-b border-[color:var(--border-color)] bg-gradient-to-b from-brand-500/[0.05] to-transparent">
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 2xl:px-16 space-y-4">
          {/* Top Compact Strip: Title + Inline Market Telemetry + Quick Toggles */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Tech <span className="text-gradient-brand">Jobs Board</span>
                </h1>
                <span className="inline-flex items-center space-x-1.5 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full text-emerald-400 text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{stats.total} Live Roles</span>
                </span>
                <span className="text-xs text-[color:var(--text-muted)] font-mono">
                  • Synced {stats.latestSync}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[color:var(--text-secondary)]">
                Instant access to verified market openings—search, filter, and click any role to open its complete JD.
              </p>
            </div>

            {/* Quick Power-User Toggles */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() =>
                  setSelectedWorkplace(selectedWorkplace === 'Remote' ? 'All' : 'Remote')
                }
                className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${selectedWorkplace === 'Remote'
                  ? 'bg-gradient-brand text-white border-transparent shadow-md'
                  : 'glass-card border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]'
                  }`}
              >
                <Globe size={13} />
                <span>Remote ({stats.remote})</span>
              </button>

              <button
                onClick={() =>
                  setSelectedWorkplace(selectedWorkplace === 'Hybrid' ? 'All' : 'Hybrid')
                }
                className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${selectedWorkplace === 'Hybrid'
                  ? 'bg-gradient-brand text-white border-transparent shadow-md'
                  : 'glass-card border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]'
                  }`}
              >
                <Briefcase size={13} />
                <span>Hybrid ({stats.hybrid})</span>
              </button>

              <button
                onClick={() => setOnlySalary(!onlySalary)}
                className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${onlySalary
                  ? 'bg-gradient-brand text-white border-transparent shadow-md'
                  : 'glass-card border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]'
                  }`}
              >
                <DollarSign size={13} />
                <span>With Salary ({stats.withSalary})</span>
              </button>

              <button
                onClick={() => setTabMode(tabMode === 'all' ? 'saved' : 'all')}
                className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${tabMode === 'saved'
                  ? 'bg-gradient-brand text-white border-transparent shadow-md'
                  : 'glass-card border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]'
                  }`}
              >
                <Bookmark size={13} className={tabMode === 'saved' ? 'fill-white' : ''} />
                <span>Saved ({savedIds.length})</span>
              </button>
            </div>
          </div>

          {/* Full-Width Interactive Search + Quick Domain Selector */}
          <div className="glass-card p-2 rounded-2xl border border-[color:var(--border-color)] shadow-lg flex flex-col md:flex-row gap-2">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-500"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by title, company, location, or skill (e.g. React, Cyber Security, Python, Remote)..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[color:var(--card-inner-bg)] border border-transparent text-[color:var(--text-primary)] text-xs sm:text-sm placeholder-[color:var(--text-muted)] focus:outline-none focus:border-brand-500 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter by domain"
                className="w-full md:w-56 px-3.5 py-2.5 rounded-xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] text-xs font-semibold text-[color:var(--text-primary)] focus:outline-none focus:border-brand-500"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? `All Domains (${activeJobs.length})` : cat}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  onClick={resetAllFilters}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl bg-brand-500/15 hover:bg-brand-500/25 text-brand-400 border border-brand-500/30 text-xs font-bold shrink-0 cursor-pointer transition-colors"
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Wrapped Skill Quick-Chips (No horizontal clipping) */}
          {trendingSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[color:var(--text-muted)] mr-1">
                Quick Skills:
              </span>
              {trendingSkills.map((skill) => {
                const active = selectedSkill.toLowerCase() === skill.toLowerCase();
                return (
                  <button
                    key={skill}
                    onClick={() => setSelectedSkill(active ? '' : skill)}
                    className={`text-[11px] px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer border ${active
                      ? 'bg-gradient-brand text-white border-transparent shadow-sm'
                      : 'bg-[color:var(--card-inner-bg)] text-[color:var(--text-secondary)] border-[color:var(--border-color)] hover:border-brand-500/50'
                      }`}
                  >
                    {skill}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ======= INTERACTIVE WORKSPACE (SIDEBAR + LIVE BOARD) ======= */}
      <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 2xl:px-16 py-6 sm:py-8">
        {/* Mobile Filter Drawer Trigger */}
        <div className="flex lg:hidden items-center justify-between gap-3 mb-5">
          <button
            onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            className="inline-flex items-center space-x-2 glass-card px-4 py-2.5 rounded-xl border border-[color:var(--border-color)] text-xs font-bold"
          >
            <SlidersHorizontal size={15} className="text-brand-500" />
            <span>{mobileFiltersOpen ? 'Hide Filters' : 'Show Filters'}</span>
          </button>

          <span className="text-xs text-[color:var(--text-muted)] font-mono">
            {filteredJobs.length} / {activeJobs.length} roles
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT INTERACTIVE FILTER SIDEBAR (Sticky on desktop while job posts scroll) */}
          <aside
            className={`lg:col-span-3 space-y-5 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto pr-0.5 ${mobileFiltersOpen ? 'block' : 'hidden lg:block'
              }`}
          >
            <div className="glass-card rounded-3xl p-5 border border-[color:var(--border-color)] space-y-6">
              <div className="flex items-center justify-between border-b border-[color:var(--border-color)] pb-3">
                <div className="flex items-center space-x-2">
                  <SlidersHorizontal size={15} className="text-brand-500" />
                  <h2 className="text-sm font-bold">Smart Filters</h2>
                </div>
                {hasActiveFilters && (
                  <button
                    onClick={resetAllFilters}
                    className="inline-flex items-center space-x-1 text-[11px] font-bold text-brand-400 hover:text-white cursor-pointer"
                  >
                    <RotateCcw size={11} />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Quick Switches */}
              <div className="space-y-2.5">
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] cursor-pointer text-xs">
                  <span className="flex items-center space-x-2 font-medium">
                    <DollarSign size={14} className="text-emerald-400" />
                    <span>Salary Disclosed</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={onlySalary}
                    onChange={(e) => setOnlySalary(e.target.checked)}
                    className="accent-brand-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 rounded-xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] cursor-pointer text-xs">
                  <span className="flex items-center space-x-2 font-medium">
                    <Sparkles size={14} className="text-amber-400" />
                    <span>Gemini Curated</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={onlyGemini}
                    onChange={(e) => setOnlyGemini(e.target.checked)}
                    className="accent-brand-500"
                  />
                </label>
              </div>

              {/* Workplace Mode */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--text-muted)] block">
                  Workplace Mode
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['All', 'Remote', 'Hybrid', 'On-site'] as const).map((wp) => {
                    const count =
                      wp === 'All'
                        ? activeJobs.length
                        : activeJobs.filter((j) => j.workplaceType === wp).length;
                    return (
                      <button
                        key={wp}
                        onClick={() => setSelectedWorkplace(wp)}
                        className={`text-xs px-3 py-2 rounded-xl font-semibold transition-all cursor-pointer flex items-center justify-between border ${selectedWorkplace === wp
                          ? 'bg-gradient-brand text-white border-transparent shadow-md'
                          : 'bg-[color:var(--card-inner-bg)] border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:border-brand-500/40'
                          }`}
                      >
                        <span>{wp}</span>
                        <span className="text-[10px] opacity-80">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Employment Type */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--text-muted)] block">
                  Employment Type
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {jobTypes.map((jt) => (
                    <button
                      key={jt}
                      onClick={() => setSelectedJobType(jt)}
                      className={`text-[11px] px-3 py-1.5 rounded-xl font-semibold transition-all cursor-pointer border ${selectedJobType === jt
                        ? 'bg-gradient-brand text-white border-transparent'
                        : 'bg-[color:var(--card-inner-bg)] border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:border-brand-500/40'
                        }`}
                    >
                      {jt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Categories */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--text-muted)] block">
                  Engineering Domain
                </span>
                <div className="space-y-1">
                  {categories.map((cat) => {
                    const count =
                      cat === 'All'
                        ? activeJobs.length
                        : activeJobs.filter((j) => j.category === cat).length;
                    return (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`w-full text-xs px-3 py-2 rounded-xl font-medium transition-all cursor-pointer flex items-center justify-between ${selectedCategory === cat
                          ? 'bg-brand-500/20 text-brand-400 border border-brand-500/40 font-bold'
                          : 'hover:bg-[color:var(--card-inner-bg)] text-[color:var(--text-secondary)] border border-transparent'
                          }`}
                      >
                        <span className="truncate">{cat}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-[color:var(--card-inner-bg)] text-[color:var(--text-muted)]">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </aside>

          {/* RIGHT MAIN JOB FEED */}
          <div className="lg:col-span-9 space-y-5">
            {/* Toolbar: Active Filter Chips + Sort + Grid/List Switch */}
            <div className="glass-card lg:sticky lg:top-24 z-20 bg-[color:var(--card-bg)] backdrop-blur-xl p-3.5 sm:px-5 rounded-2xl border border-[color:var(--border-color)] shadow-lg flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[color:var(--text-secondary)]">
                  Showing <strong className="text-[color:var(--text-primary)]">{filteredJobs.length}</strong>{' '}
                  {filteredJobs.length === 1 ? 'opening' : 'openings'}
                </span>

                {selectedSkill && (
                  <button
                    onClick={() => setSelectedSkill('')}
                    className="inline-flex items-center space-x-1 text-[11px] px-2.5 py-1 rounded-full bg-brand-500/15 text-brand-400 border border-brand-500/30 cursor-pointer"
                  >
                    <span>Skill: {selectedSkill}</span>
                    <X size={11} />
                  </button>
                )}
                {selectedCategory !== 'All' && (
                  <button
                    onClick={() => setSelectedCategory('All')}
                    className="inline-flex items-center space-x-1 text-[11px] px-2.5 py-1 rounded-full bg-brand-500/15 text-brand-400 border border-brand-500/30 cursor-pointer"
                  >
                    <span>{selectedCategory}</span>
                    <X size={11} />
                  </button>
                )}
                {tabMode === 'saved' && (
                  <button
                    onClick={() => setTabMode('all')}
                    className="inline-flex items-center space-x-1 text-[11px] px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 cursor-pointer"
                  >
                    <span>Saved Only</span>
                    <X size={11} />
                  </button>
                )}
              </div>

              <div className="flex items-center space-x-2.5">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortMode)}
                  aria-label="Sort jobs"
                  className="px-3 py-1.5 rounded-xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] text-xs font-semibold text-[color:var(--text-primary)] focus:outline-none focus:border-brand-500"
                >
                  <option value="newest">Sort: Newest First</option>
                  <option value="featured">Sort: Featured First</option>
                  <option value="title">Sort: Title (A-Z)</option>
                </select>

                <div className="flex items-center bg-[color:var(--card-inner-bg)] p-1 rounded-xl border border-[color:var(--border-color)]">
                  <button
                    onClick={() => setViewMode('grid')}
                    title="Grid View"
                    aria-label="Grid View"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${viewMode === 'grid'
                      ? 'bg-gradient-brand text-white'
                      : 'text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]'
                      }`}
                  >
                    <LayoutGrid size={14} />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    title="List View"
                    aria-label="List View"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${viewMode === 'list'
                      ? 'bg-gradient-brand text-white'
                      : 'text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]'
                      }`}
                  >
                    <List size={14} />
                  </button>
                </div>
              </div>
            </div>

            {/* Jobs Grid / List */}
            {filteredJobs.length > 0 ? (
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5'
                    : 'space-y-4'
                }
              >
                {filteredJobs.map((job) => {
                  const saved = isJobSaved(job.id);
                  return (
                    <Link
                      key={job.id}
                      href={`/jobs/${job.id}`}
                      className={`glass-card glass-card-hover rounded-3xl p-5 sm:p-6 border border-[color:var(--border-color)] bg-[color:var(--card-bg)] group cursor-pointer relative overflow-hidden transition-all duration-300 ${viewMode === 'list'
                        ? 'flex flex-col md:flex-row md:items-center justify-between gap-5'
                        : 'flex flex-col justify-between space-y-4'
                        }`}
                    >
                      <div className="absolute top-0 right-0 w-24 h-24 bg-brand-500/5 rounded-full blur-xl group-hover:bg-brand-500/15 transition-all pointer-events-none" />

                      <div
                        className={`relative z-10 ${viewMode === 'list' ? 'flex-1 space-y-3' : 'space-y-3.5'
                          }`}
                      >
                        {/* Top Badges & Bookmark */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-[10px] font-bold text-brand-500 dark:text-brand-400 uppercase tracking-wider bg-brand-500/10 px-2.5 py-0.5 rounded-md border border-brand-500/20 truncate">
                              {job.category}
                            </span>
                            {job.aiCurated && (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20">
                                <Sparkles size={10} />
                                <span>Gemini</span>
                              </span>
                            )}
                            {job.featured && (
                              <Star size={12} className="text-amber-400 fill-amber-400" />
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleSaveJob(job.id);
                            }}
                            title={saved ? 'Remove from saved' : 'Save job'}
                            aria-label={saved ? 'Remove from saved' : 'Save job'}
                            className={`p-1.5 rounded-xl border transition-all shrink-0 cursor-pointer ${saved
                              ? 'bg-brand-500/20 border-brand-500/40 text-brand-400'
                              : 'bg-[color:var(--card-inner-bg)] border-[color:var(--border-color)] text-[color:var(--text-muted)] hover:text-brand-400'
                              }`}
                          >
                            <Bookmark size={14} className={saved ? 'fill-brand-400' : ''} />
                          </button>
                        </div>

                        {/* Logo + Title */}
                        <div className="flex items-start space-x-3.5">
                          <div className="w-11 h-11 rounded-2xl bg-[color:var(--card-inner-bg)] border border-[color:var(--border-color)] flex items-center justify-center shrink-0 overflow-hidden">
                            {job.companyLogo ? (
                              <img
                                src={job.companyLogo}
                                alt={job.company}
                                className="w-7 h-7 object-contain"
                              />
                            ) : (
                              <Building2 size={18} className="text-brand-500" />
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

                        {/* Meta Pills */}
                        <div className="flex flex-wrap gap-2 text-[11px] text-[color:var(--text-muted)]">
                          <span className="inline-flex items-center space-x-1 bg-[color:var(--card-inner-bg)] px-2.5 py-1 rounded-lg border border-[color:var(--border-color)]">
                            <MapPin size={11} className="text-brand-500 shrink-0" />
                            <span className="truncate max-w-[150px]">{job.location}</span>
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

                        <p className="text-xs text-[color:var(--text-secondary)] line-clamp-2 leading-relaxed">
                          {job.description}
                        </p>

                        {job.skills && job.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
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

                      {/* Card Footer / Right Column in List Mode */}
                      <div
                        className={`relative z-10 flex items-center justify-between gap-3 ${viewMode === 'list'
                          ? 'md:flex-col md:items-end md:justify-center md:min-w-[180px] pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-[color:var(--border-color)] md:pl-5'
                          : 'pt-3 border-t border-[color:var(--border-color)]'
                          }`}
                      >
                        <div className={`text-[11px] min-w-0 ${viewMode === 'list' ? 'md:text-right' : ''}`}>
                          {job.salary ? (
                            <span className="font-bold text-emerald-400 block truncate">
                              {job.salary}
                            </span>
                          ) : (
                            <span className="text-[color:var(--text-muted)] truncate block">
                              {job.experienceLevel || job.jobType}
                            </span>
                          )}
                          <span className="text-[10px] text-[color:var(--text-muted)] block truncate">
                            via {job.source}
                          </span>
                        </div>

                        <span className="inline-flex items-center space-x-1.5 bg-gradient-brand text-white text-xs font-bold px-4 py-2 rounded-xl shadow-md group-hover:scale-[1.03] transition-all shrink-0">
                          <span>View Full JD</span>
                          <ArrowRight size={12} />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="glass-card rounded-3xl p-12 text-center border border-[color:var(--border-color)] space-y-4">
                <Briefcase size={36} className="mx-auto text-brand-500 opacity-70" />
                <h3 className="text-lg font-bold">
                  {tabMode === 'saved'
                    ? 'No saved jobs in your shortlist yet'
                    : 'No matching job openings found'}
                </h3>
                <p className="text-xs text-[color:var(--text-muted)] max-w-md mx-auto">
                  {tabMode === 'saved'
                    ? 'Click the bookmark icon on any job card to save it here for quick comparison.'
                    : 'Try clearing some filters or searching for another skill or company.'}
                </p>
                <button
                  onClick={resetAllFilters}
                  className="px-5 py-2 rounded-full bg-brand-500/20 text-brand-400 border border-brand-500/30 text-xs font-bold hover:bg-brand-500 hover:text-white transition-all cursor-pointer"
                >
                  {tabMode === 'saved' ? 'Browse All Jobs' : 'Reset All Filters'}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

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
