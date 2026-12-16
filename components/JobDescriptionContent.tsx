import React from 'react';

interface JobDescriptionContentProps {
  fullDescription?: string;
  summary?: string;
}

function isLikelyHeading(line: string): boolean {
  if (line.length > 75 || line.startsWith('•') || line.startsWith('-')) return false;
  if (line.endsWith(':')) return true;
  if (/[.!?]$/.test(line)) return false;
  const wordCount = line.split(/\s+/).length;
  return wordCount <= 8 && /^[A-Z0-9]/.test(line);
}

export default function JobDescriptionContent({
  fullDescription,
  summary,
}: JobDescriptionContentProps) {
  const rawText = (fullDescription || summary || '').trim();
  if (!rawText) {
    return (
      <p className="text-xs sm:text-sm text-[color:var(--text-secondary)]">
        Full job details are available via the official application link below.
      </p>
    );
  }

  const lines = rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-3 text-xs sm:text-sm text-[color:var(--text-secondary)] leading-relaxed">
      {lines.map((line, idx) => {
        if (/^[•\-*]\s*/.test(line)) {
          const bulletText = line.replace(/^[•\-*]\s*/, '').trim();
          return (
            <div key={idx} className="flex items-start space-x-2.5 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0 mt-2" />
              <span>{bulletText}</span>
            </div>
          );
        }

        if (isLikelyHeading(line)) {
          return (
            <h5
              key={idx}
              className="text-sm sm:text-base font-bold text-[color:var(--text-primary)] pt-2"
            >
              {line}
            </h5>
          );
        }

        return <p key={idx}>{line}</p>;
      })}
    </div>
  );
}
