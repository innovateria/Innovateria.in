'use client';

import { useState } from 'react';
import { Bookmark, Share2, Check } from 'lucide-react';
import { useSavedJobs } from '@/lib/use-saved-jobs';

interface JobDetailActionsProps {
  jobId: string;
  jobTitle: string;
  company: string;
}

export default function JobDetailActions({
  jobId,
  jobTitle,
  company,
}: JobDetailActionsProps) {
  const { isJobSaved, toggleSaveJob } = useSavedJobs();
  const [copied, setCopied] = useState(false);
  const saved = isJobSaved(jobId);

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${jobTitle} at ${company}`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy via prompt or clipboard failure ignored
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={() => toggleSaveJob(jobId)}
        className={`inline-flex items-center space-x-2 px-4 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
          saved
            ? 'bg-brand-500/20 border-brand-500/40 text-brand-400'
            : 'glass-card border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]'
        }`}
      >
        <Bookmark size={14} className={saved ? 'fill-brand-400' : ''} />
        <span>{saved ? 'Saved to Shortlist' : 'Save Job'}</span>
      </button>

      <button
        type="button"
        onClick={handleShare}
        className="inline-flex items-center space-x-2 px-4 py-2 rounded-full text-xs font-bold glass-card border border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] transition-all cursor-pointer"
      >
        {copied ? (
          <>
            <Check size={14} className="text-emerald-400" />
            <span className="text-emerald-400">Link Copied!</span>
          </>
        ) : (
          <>
            <Share2 size={14} />
            <span>Share Role</span>
          </>
        )}
      </button>
    </div>
  );
}
