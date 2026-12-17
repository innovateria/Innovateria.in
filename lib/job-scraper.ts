import crypto from 'crypto';
import { JobListingCMS } from '@/lib/crm-store';
import { getFirestoreJobs, isJobOlderThanMaxAge, saveFirestoreBatch } from '@/lib/firestore-db';

export interface JobSyncOptions {
  query?: string;
  location?: string;
  limit?: number;
  useGeminiSearch?: boolean;
  useMarketFeeds?: boolean;
  enrichWithGemini?: boolean;
}

export interface JobSyncResult {
  success: boolean;
  geminiConfigured: boolean;
  geminiSearchUsed: boolean;
  geminiEnrichmentUsed: boolean;
  geminiGroundedCount: number;
  marketFeedCount: number;
  addedCount: number;
  updatedCount: number;
  archivedCount: number;
  totalSynced: number;
  sourcesUsed: string[];
  warnings: string[];
  syncedAt: string;
  jobs: JobListingCMS[];
}

interface RawScrapedJob {
  title: string;
  company: string;
  companyLogo?: string;
  location: string;
  workplaceType: JobListingCMS['workplaceType'];
  jobType: JobListingCMS['jobType'];
  category: string;
  experienceLevel: string;
  salary?: string;
  rawDescription: string;
  tags: string[];
  applyUrl: string;
  source: string;
  sourceType: JobListingCMS['sourceType'];
  postedAt: string;
  highlights?: string[];
}

const KNOWN_TECH_SKILLS = [
  'Next.js',
  'React',
  'TypeScript',
  'JavaScript',
  'Node.js',
  'Python',
  'Django',
  'FastAPI',
  'Flutter',
  'React Native',
  'Android',
  'Kotlin',
  'Swift',
  'iOS',
  'Java',
  'Spring Boot',
  'Go',
  'Rust',
  'PHP',
  'Laravel',
  'Firebase',
  'PostgreSQL',
  'MongoDB',
  'MySQL',
  'Redis',
  'GraphQL',
  'AWS',
  'GCP',
  'Azure',
  'Docker',
  'Kubernetes',
  'Terraform',
  'CI/CD',
  'Tailwind CSS',
  'AI',
  'LLM',
  'Machine Learning',
  'Figma',
  'UI/UX',
  'SEO',
  'Digital Marketing',
];

const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
  'gemini-3-flash-preview',
];

async function callGeminiWithFallback(
  apiKey: string,
  body: Record<string, any>,
  timeoutMs = 20000
): Promise<{ payload: any; model: string }> {
  let lastError = 'Gemini request failed';

  for (const model of GEMINI_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const payload = await res.json();
        return { payload, model };
      }

      const errText = await res.text().catch(() => '');
      lastError = `HTTP ${res.status} on ${model}: ${errText.slice(0, 140)}`;
      if (![404, 429, 500, 503].includes(res.status)) {
        break;
      }
    } catch (err: any) {
      lastError = `${model} error: ${err?.message || 'Timeout'}`;
    }
  }

  throw new Error(lastError);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/â€™|â€˜/g, "'")
    .replace(/â€œ|â€/g, '"')
    .replace(/â€”/g, '—')
    .replace(/â€“/g, '–');
}

function stripHtml(raw: string): string {
  const decoded = decodeHtmlEntities(raw || '');
  return decoded
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(h[1-6])>/gi, '\n\n')
    .replace(/<(h[1-6])[^>]*>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|ul|ol)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatFullDescription(text: string, maxLength = 12000): string {
  const cleaned = (text || '').trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trimEnd()}\n\n...`;
}

function truncateSummary(text: string, maxLength = 260): string {
  const singleLine = text.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLength) return singleLine;
  const clipped = singleLine.slice(0, maxLength);
  const lastPeriod = clipped.lastIndexOf('.');
  if (lastPeriod > 100) return clipped.slice(0, lastPeriod + 1);
  return `${clipped.trimEnd()}...`;
}

function extractHighlightsFromText(text: string): string[] {
  const lines = text
    .split('\n')
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 24 && line.length <= 160);

  const unique: string[] = [];
  for (const line of lines) {
    if (!unique.some((existing) => existing.toLowerCase() === line.toLowerCase())) {
      unique.push(line);
    }
    if (unique.length >= 3) break;
  }
  return unique;
}

function normalizeCategory(rawCategory: string, title: string, tags: string[]): string {
  const titleLower = title.toLowerCase();
  const haystack = `${rawCategory} ${title} ${tags.join(' ')}`.toLowerCase();

  if (/\b(flutter|android|ios|swift|kotlin|react native|mobile app|mobile developer|mobile engineer)\b/i.test(haystack)) {
    return 'Mobile Development';
  }
  if (
    /\b(bank|banking|fintech|treasury|kyc|kyb|aml|credit risk|risk rating|wealth management|financial analyst|finance &|accounts payable|accounting manager|accounting specialist|financial accountant|controlling manager|it auditor|payments|cfo|chief financial officer)\b/i.test(
      haystack
    )
  ) {
    return 'Banking & Finance';
  }
  if (/\b(ui\/ux|ux|ui designer|product designer|figma|graphic designer|visual designer|brand designer|motion designer|design)\b/i.test(titleLower) || /\bdesign\b/i.test(rawCategory)) {
    return 'UI/UX & Design';
  }
  if (/\b(seo|digital marketing|growth marketing|content marketing|performance marketing|social media|marketing manager|copywriter)\b/i.test(haystack)) {
    return 'Marketing & SEO';
  }
  if (/\b(product manager|technical product|project manager|scrum|qa|sdet|quality assurance|test engineer|automation tester|testing)\b/i.test(haystack)) {
    return 'Product & QA';
  }
  if (/\b(ai|ml|machine learning|llm|genai|artificial intelligence|data scientist|data engineer|data analyst)\b/i.test(haystack)) {
    return 'AI & Data';
  }
  if (/\b(devops|sre|cloud|kubernetes|docker|aws|terraform|cybersecurity|security engineer|information security)\b/i.test(haystack)) {
    return 'DevOps & Cloud';
  }
  if (/\b(frontend|front-end|react|next\.js|vue|angular|ui engineer|web developer|three\.js|wordpress)\b/i.test(haystack)) {
    return 'Frontend & Web';
  }
  if (/\b(backend|back-end|node\.js|django|laravel|golang|java|api|microservices|full-stack|fullstack|full stack)\b/i.test(haystack)) {
    return 'Backend & Full-Stack';
  }
  return 'Software Engineering';
}

function inferExperienceLevel(title: string, fallback = 'Mid-Senior'): string {
  const lower = title.toLowerCase();
  if (/(intern|trainee|graduate|fresher)/i.test(lower)) return 'Entry / Intern';
  if (/(junior|jr\.|associate)/i.test(lower)) return 'Junior (1-2 yrs)';
  if (/(staff|principal|architect|director|head|vp|lead)/i.test(lower)) return 'Lead / Principal';
  if (/(senior|sr\.|iii|ii)/i.test(lower)) return 'Senior (3-6+ yrs)';
  return fallback;
}

function normalizeJobType(raw?: string): JobListingCMS['jobType'] {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('part')) return 'Part-Time';
  if (lower.includes('contract') || lower.includes('b2b')) return 'Contract';
  if (lower.includes('intern')) return 'Internship';
  if (lower.includes('freelance')) return 'Freelance';
  return 'Full-Time';
}

function normalizeWorkplaceType(
  location: string,
  isRemote?: boolean,
  contextText = ''
): JobListingCMS['workplaceType'] {
  const combined = `${location} ${contextText}`.toLowerCase();
  if (/\b(hybrid|remote or on-site|onsite or remote|flexible.*office)\b/i.test(combined)) {
    return 'Hybrid';
  }
  if (isRemote || /\b(remote|worldwide|anywhere|homeoffice)\b/i.test(location.toLowerCase())) {
    return 'Remote';
  }
  return 'On-site';
}

function extractSkills(title: string, tags: string[], plainDesc: string): string[] {
  const combined = `${title} ${tags.join(' ')} ${plainDesc.slice(0, 1400)}`.toLowerCase();
  const matched = new Set<string>();

  for (const tag of tags) {
    const cleaned = tag.trim();
    if (cleaned.length >= 2 && cleaned.length <= 24) {
      matched.add(cleaned);
    }
  }

  for (const skill of KNOWN_TECH_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped.toLowerCase()}($|[^a-z0-9])`, 'i');
    if (regex.test(combined)) {
      matched.add(skill);
    }
  }

  return Array.from(matched).slice(0, 6);
}

function createStableJobId(applyUrl: string, company: string, title: string): string {
  const key = (applyUrl || `${company}::${title}`).trim().toLowerCase();
  const hash = crypto.createHash('sha1').update(key).digest('hex').slice(0, 12);
  return `job-${hash}`;
}

function isTechRelevant(job: RawScrapedJob, customQuery?: string): boolean {
  const title = job.title.toLowerCase();
  const titleAndTags = `${job.title} ${job.company} ${job.tags.join(' ')}`.toLowerCase();

  // Exclude unrelated medical/retail/logistics roles even if tagged broadly
  if (
    /\b(nurse|therapist|lawyer|legal|cashier|warehouse|driver|office assistant|filialleiter|niederlassungsleiter|werkstudent|working student|mechanical|hydraulic|chemical|civil engineer|interpreter|custodian)\b/i.test(
      title
    ) &&
    !/\bsoftware\b/i.test(title)
  ) {
    return false;
  }

  if (customQuery && customQuery.trim().length > 1) {
    const tokens = customQuery
      .toLowerCase()
      .split(/[\s,]+/)
      .filter((t) => t.length >= 2);
    if (tokens.some((tok) => titleAndTags.includes(tok))) return true;
  }

  return /\b(software|developer|programmer|engineer|engineering|full[- ]?stack|frontend|front[- ]?end|backend|back[- ]?end|web developer|wordpress|react|next\.?js|node\.?js|typescript|javascript|python|java|flutter|android|ios|swift|kotlin|react native|mobile|cloud|devops|sre|platform engineer|ai\b|ml\b|machine learning|llm|genai|data engineer|data scientist|data analyst|qa\b|sdet|quality assurance|automation tester|test engineer|ui\/ux|ux designer|ui designer|product designer|graphic designer|visual designer|brand designer|seo|digital marketing|content marketing|growth marketing|performance marketing|marketing manager|product manager|product owner|scrum master|solutions architect|cybersecurity|security engineer|bank|banking|fintech|finance|financial|treasury|payment|payments|kyc|kyb|aml|credit risk|risk rating|wealth management|accounting|accountant|controlling|it auditor|cfo)\b/i.test(
    `${title} ${job.company.toLowerCase()}`
  );
}

function mapRemotiveItem(item: any): RawScrapedJob {
  const plainDesc = stripHtml(item.description || '');
  const tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
  const location = item.candidate_required_location || 'Remote / Worldwide';
  return {
    title: String(item.title || '').trim(),
    company: String(item.company_name || 'Hiring Partner').trim(),
    companyLogo: item.company_logo || '',
    location,
    workplaceType: normalizeWorkplaceType(
      location,
      true,
      `${item.title || ''} ${tags.join(' ')} ${plainDesc.slice(0, 800)}`
    ),
    jobType: normalizeJobType(item.job_type),
    category: normalizeCategory(item.category || '', item.title || '', tags),
    experienceLevel: inferExperienceLevel(item.title || ''),
    salary: item.salary ? String(item.salary).trim() : '',
    rawDescription: plainDesc,
    tags,
    applyUrl: String(item.url || '').trim(),
    source: 'Remotive',
    sourceType: 'market_feed',
    postedAt: item.publication_date
      ? new Date(item.publication_date).toISOString()
      : new Date().toISOString(),
  };
}

async function fetchRemotiveJobs(query?: string): Promise<RawScrapedJob[]> {
  const params = new URLSearchParams({ limit: '40' });
  if (query && query.trim()) {
    params.set('search', query.trim());
  }
  const res = await fetch(`https://remotive.com/api/remote-jobs?${params.toString()}`, {
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Remotive responded with HTTP ${res.status}`);
  const data = await res.json();
  const items = Array.isArray(data?.jobs) ? data.jobs : [];
  return items.map(mapRemotiveItem);
}

async function fetchArbeitnowJobs(): Promise<RawScrapedJob[]> {
  const pages = await Promise.allSettled(
    [1, 2, 3, 4, 5].map(async (page) => {
      const res = await fetch(`https://www.arbeitnow.com/api/job-board-api?page=${page}`, {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.data) ? data.data : [];
    })
  );

  const items = pages.flatMap((p) => (p.status === 'fulfilled' ? p.value : []));
  if (items.length === 0) throw new Error('Arbeitnow returned no items');

  return items.map((item: any): RawScrapedJob => {
    const plainDesc = stripHtml(item.description || '');
    const tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
    const jobTypes = Array.isArray(item.job_types) ? item.job_types.join(' ') : '';
    const location = item.location || (item.remote ? 'Remote' : 'Global');
    const title = String(item.title || '').trim();
    const company = String(item.company_name || 'Hiring Partner').trim();
    const postedTimestamp =
      typeof item.created_at === 'number' ? item.created_at * 1000 : Date.now();
    const workplaceType = normalizeWorkplaceType(
      location,
      Boolean(item.remote),
      `${title} ${tags.join(' ')} ${plainDesc.slice(0, 1400)}`
    );

    return {
      title,
      company,
      companyLogo: '',
      location: item.remote && !/remote/i.test(location) ? `${location} (Remote)` : location,
      workplaceType,
      jobType: normalizeJobType(jobTypes),
      category: normalizeCategory(company, title, tags),
      experienceLevel: inferExperienceLevel(title),
      salary: '',
      rawDescription: plainDesc,
      tags,
      applyUrl: String(item.url || '').trim(),
      source: 'Arbeitnow',
      sourceType: 'market_feed',
      postedAt: new Date(postedTimestamp).toISOString(),
    };
  });
}

async function fetchHimalayasJobs(): Promise<RawScrapedJob[]> {
  const pages = await Promise.allSettled(
    [0, 20, 40].map(async (offset) => {
      const res = await fetch(`https://himalayas.app/jobs/api?limit=20&offset=${offset}`, {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.jobs) ? data.jobs : [];
    })
  );

  const items = pages.flatMap((p) => (p.status === 'fulfilled' ? p.value : []));
  if (items.length === 0) throw new Error('Himalayas returned no items');

  return items.map((item: any): RawScrapedJob => {
    const plainDesc = stripHtml(item.description || item.excerpt || '');
    const categories = Array.isArray(item.categories) ? item.categories.map(String) : [];
    const seniority = Array.isArray(item.seniority) ? item.seniority.join(', ') : '';
    const locations = Array.isArray(item.locationRestrictions) && item.locationRestrictions.length > 0
      ? `Remote (${item.locationRestrictions.slice(0, 2).join(', ')})`
      : 'Remote / Worldwide';

    let salary = '';
    if (item.minSalary && item.maxSalary) {
      const curr = item.currency || 'USD';
      salary = `${curr} ${Number(item.minSalary).toLocaleString()} - ${Number(item.maxSalary).toLocaleString()}`;
    }

    const postedTimestamp =
      typeof item.pubDate === 'number'
        ? item.pubDate * 1000
        : item.updatedAt
        ? new Date(item.updatedAt).getTime()
        : Date.now();

    return {
      title: String(item.title || '').trim(),
      company: String(item.companyName || 'Hiring Partner').trim(),
      companyLogo: item.companyLogo || '',
      location: locations,
      workplaceType: normalizeWorkplaceType(
        locations,
        true,
        `${item.title || ''} ${categories.join(' ')} ${plainDesc.slice(0, 800)}`
      ),
      jobType: normalizeJobType(item.employmentType),
      category: normalizeCategory(categories.join(' '), item.title || '', categories),
      experienceLevel: inferExperienceLevel(item.title || '', seniority || 'Mid-Senior'),
      salary,
      rawDescription: plainDesc,
      tags: categories.map((c: string) => c.replace(/-/g, ' ')),
      applyUrl: String(item.applicationLink || item.guid || '').trim(),
      source: 'Himalayas',
      sourceType: 'market_feed',
      postedAt: new Date(postedTimestamp).toISOString(),
    };
  });
}

async function fetchRemoteOkJobs(): Promise<RawScrapedJob[]> {
  const res = await fetch('https://remoteok.com/api', {
    signal: AbortSignal.timeout(10000),
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Innovateria-JobBoard/1.0',
    },
  });
  if (!res.ok) throw new Error(`RemoteOK responded with HTTP ${res.status}`);

  const data = await res.json();
  const items = Array.isArray(data) ? data.slice(1) : [];

  return items
    .filter((item: any) => item?.position && item?.company && (item?.apply_url || item?.url))
    .map((item: any): RawScrapedJob => {
      const plainDesc = stripHtml(item.description || '');
      const tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
      const location = String(item.location || 'Remote / Worldwide').trim() || 'Remote / Worldwide';

      let salary = '';
      if (item.salary_min && item.salary_max) {
        salary = `$${Number(item.salary_min).toLocaleString()} - $${Number(item.salary_max).toLocaleString()}`;
      }

      const postedAt = item.date
        ? new Date(item.date).toISOString()
        : typeof item.epoch === 'number'
        ? new Date(item.epoch * 1000).toISOString()
        : new Date().toISOString();

      return {
        title: String(item.position).trim(),
        company: String(item.company).trim(),
        companyLogo: item.company_logo || '',
        location,
        workplaceType: normalizeWorkplaceType(
          location,
          true,
          `${item.position || ''} ${tags.join(' ')} ${plainDesc.slice(0, 800)}`
        ),
        jobType: 'Full-Time',
        category: normalizeCategory(tags.join(' '), item.position || '', tags),
        experienceLevel: inferExperienceLevel(item.position || ''),
        salary,
        rawDescription: plainDesc,
        tags,
        applyUrl: String(item.apply_url || item.url).trim(),
        source: 'RemoteOK',
        sourceType: 'market_feed',
        postedAt,
      };
    });
}

async function fetchJobicyJobs(): Promise<RawScrapedJob[]> {
  const res = await fetch('https://jobicy.com/api/v2/remote-jobs?count=50', {
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Jobicy responded with HTTP ${res.status}`);

  const data = await res.json();
  const items = Array.isArray(data?.jobs) ? data.jobs : [];

  return items
    .filter((item: any) => item?.jobTitle && item?.companyName && item?.url)
    .map((item: any): RawScrapedJob => {
      const plainDesc = stripHtml(item.jobDescription || item.jobExcerpt || '');
      const industries = Array.isArray(item.jobIndustry) ? item.jobIndustry.map(String) : [];
      const jobTypes = Array.isArray(item.jobType) ? item.jobType.join(' ') : String(item.jobType || '');
      const location = String(item.jobGeo || 'Remote / Worldwide').trim() || 'Remote / Worldwide';

      return {
        title: String(item.jobTitle).trim(),
        company: String(item.companyName).trim(),
        companyLogo: item.companyLogo || '',
        location: /remote|anywhere|worldwide/i.test(location) ? location : `Remote (${location})`,
        workplaceType: normalizeWorkplaceType(
          location,
          true,
          `${item.jobTitle || ''} ${industries.join(' ')} ${plainDesc.slice(0, 800)}`
        ),
        jobType: normalizeJobType(jobTypes),
        category: normalizeCategory(industries.join(' '), item.jobTitle || '', industries),
        experienceLevel: inferExperienceLevel(item.jobTitle || '', String(item.jobLevel || 'Mid-Senior')),
        salary: '',
        rawDescription: plainDesc,
        tags: industries,
        applyUrl: String(item.url).trim(),
        source: 'Jobicy',
        sourceType: 'market_feed',
        postedAt: item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString(),
      };
    });
}

function extractJsonBlock(text: string): any {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const firstBracket = candidate.indexOf('[');
  const firstBrace = candidate.indexOf('{');
  const start =
    firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)
      ? firstBracket
      : firstBrace;
  if (start === -1) return null;
  const sliced = candidate.slice(start);
  try {
    return JSON.parse(sliced);
  } catch {
    return null;
  }
}

async function fetchGeminiGroundedJobs(
  apiKey: string,
  query?: string,
  location?: string
): Promise<RawScrapedJob[]> {
  const focusQuery =
    query?.trim() ||
    'Software Engineer, Next.js Developer, Flutter Developer, AI Engineer, Full-Stack Developer, DevOps';
  const targetLocation = location?.trim() || 'India & Remote Global';

  const prompt = `Search the web for 8 real, currently open tech job postings matching: "${focusQuery}" in "${targetLocation}".
Return ONLY a JSON array (no markdown commentary) where each element has:
{
  "title": string,
  "company": string,
  "location": string,
  "workplaceType": "Remote" | "Hybrid" | "On-site",
  "jobType": "Full-Time" | "Part-Time" | "Contract" | "Internship" | "Freelance",
  "category": string,
  "experienceLevel": string,
  "salary": string,
  "summary": string,
  "highlights": string[],
  "skills": string[],
  "applyUrl": string,
  "source": string,
  "postedAt": string
}
Only include real jobs with valid HTTPS applyUrl links found in search results.`;

  const { payload } = await callGeminiWithFallback(
    apiKey,
    {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }],
      generationConfig: {
        temperature: 0.2,
      },
    },
    20000
  );
  const rawText: string =
    payload?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p.text || '')
      .join('\n') || '';

  const parsed = extractJsonBlock(rawText);
  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.jobs) ? parsed.jobs : [];

  return list
    .filter((item: any) => item?.title && item?.company && /^https?:\/\//i.test(item?.applyUrl || ''))
    .map((item: any): RawScrapedJob => ({
      title: String(item.title).trim(),
      company: String(item.company).trim(),
      companyLogo: '',
      location: String(item.location || targetLocation).trim(),
      workplaceType: normalizeWorkplaceType(String(item.workplaceType || item.location || 'Remote')),
      jobType: normalizeJobType(item.jobType),
      category: normalizeCategory(item.category || '', item.title || '', item.skills || []),
      experienceLevel: String(item.experienceLevel || inferExperienceLevel(item.title)),
      salary: item.salary ? String(item.salary).trim() : '',
      rawDescription: String(item.summary || '').trim(),
      tags: Array.isArray(item.skills) ? item.skills.map(String) : [],
      highlights: Array.isArray(item.highlights) ? item.highlights.map(String).slice(0, 3) : [],
      applyUrl: String(item.applyUrl).trim(),
      source: `Gemini Search (${item.source || 'Web'})`,
      sourceType: 'gemini_search',
      postedAt: item.postedAt && !Number.isNaN(Date.parse(item.postedAt))
        ? new Date(item.postedAt).toISOString()
        : new Date().toISOString(),
    }));
}

async function enrichJobsWithGemini(
  apiKey: string,
  jobs: JobListingCMS[]
): Promise<{ jobs: JobListingCMS[]; enrichedCount: number }> {
  if (jobs.length === 0) return { jobs, enrichedCount: 0 };

  const chunkSize = 10;
  const activePool = jobs.filter((j) => j.status !== 'archived');
  const targetJobs = activePool.slice(0, 60);
  const byId = new Map<string, any>();

  for (let i = 0; i < targetJobs.length; i += chunkSize) {
    const chunk = targetJobs.slice(i, i + chunkSize);
    const compactInput = chunk.map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      category: j.category,
      skills: j.skills,
      description: j.description.slice(0, 360),
    }));

    const prompt = `You are a technical recruiter AI for Innovateria. Clean and standardize these job listings into concise, candidate-ready summaries.
For each job id in the input array, return JSON with:
{
  "items": [
    {
      "id": string,
      "category": "Software Engineering" | "Mobile Development" | "Frontend & Web" | "Backend & Full-Stack" | "AI & Data" | "DevOps & Cloud" | "UI/UX & Design" | "Marketing & SEO" | "Product & QA" | "Banking & Finance",
      "experienceLevel": string,
      "description": "Concise 2-sentence overview under 230 chars",
      "highlights": ["3 short crisp bullet highlights"],
      "skills": ["Up to 6 core tech skills"]
    }
  ]
}
Input: ${JSON.stringify(compactInput)}`;

    try {
      const { payload } = await callGeminiWithFallback(
        apiKey,
        {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        },
        25000
      );

      const rawText: string = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = extractJsonBlock(rawText);
      const enrichedItems: any[] = Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed)
        ? parsed
        : [];

      for (const item of enrichedItems) {
        if (item?.id) byId.set(String(item.id), item);
      }
    } catch {
      // Continue remaining chunks if a single batch fails transiently
    }
  }

  let enrichedCount = 0;
  const updated = jobs.map((job) => {
    const match = byId.get(job.id);
    if (!match) return job;
    enrichedCount += 1;
    return {
      ...job,
      category: match.category || job.category,
      experienceLevel: match.experienceLevel || job.experienceLevel,
      description: match.description ? truncateSummary(String(match.description), 260) : job.description,
      highlights:
        Array.isArray(match.highlights) && match.highlights.length > 0
          ? match.highlights.map(String).slice(0, 3)
          : job.highlights,
      skills:
        Array.isArray(match.skills) && match.skills.length > 0
          ? match.skills.map(String).slice(0, 6)
          : job.skills,
      aiCurated: true,
    };
  });

  return { jobs: updated, enrichedCount };
}

export async function syncLatestMarketJobs(options: JobSyncOptions = {}): Promise<JobSyncResult> {
  const {
    query = '',
    location = '',
    limit = 0,
    useGeminiSearch = true,
    useMarketFeeds = true,
    enrichWithGemini = true,
  } = options;

  const syncNowMs = Date.now();
  const syncedAt = new Date(syncNowMs).toISOString();
  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  const geminiConfigured = Boolean(geminiApiKey);
  const warnings: string[] = [];
  const sourcesUsed: string[] = [];
  const rawPool: RawScrapedJob[] = [];

  let geminiSearchUsed = false;
  let geminiGroundedCount = 0;

  if (useGeminiSearch) {
    if (!geminiConfigured) {
      warnings.push(
        'GEMINI_API_KEY is not configured in .env.local; synced live public job feeds with smart deterministic curation. Add GEMINI_API_KEY to enable Gemini Search Grounding & AI enrichment.'
      );
    } else {
      try {
        const grounded = await fetchGeminiGroundedJobs(geminiApiKey, query, location);
        if (grounded.length > 0) {
          rawPool.push(...grounded);
          geminiSearchUsed = true;
          geminiGroundedCount = grounded.length;
          sourcesUsed.push('Gemini Google Search');
        }
      } catch (err: any) {
        warnings.push(`Gemini Search Grounding fallback: ${err?.message || 'Request failed'}`);
      }
    }
  }

  let marketFeedCount = 0;
  if (useMarketFeeds) {
    const [remotiveRes, arbeitnowRes, himalayasRes, remoteOkRes, jobicyRes] = await Promise.allSettled([
      fetchRemotiveJobs(query),
      fetchArbeitnowJobs(),
      fetchHimalayasJobs(),
      fetchRemoteOkJobs(),
      fetchJobicyJobs(),
    ]);

    if (remotiveRes.status === 'fulfilled' && remotiveRes.value.length > 0) {
      rawPool.push(...remotiveRes.value);
      marketFeedCount += remotiveRes.value.length;
      sourcesUsed.push('Remotive');
    } else if (remotiveRes.status === 'rejected') {
      warnings.push(`Remotive feed note: ${remotiveRes.reason?.message || 'Unavailable'}`);
    }

    if (arbeitnowRes.status === 'fulfilled' && arbeitnowRes.value.length > 0) {
      rawPool.push(...arbeitnowRes.value);
      marketFeedCount += arbeitnowRes.value.length;
      sourcesUsed.push('Arbeitnow');
    } else if (arbeitnowRes.status === 'rejected') {
      warnings.push(`Arbeitnow feed note: ${arbeitnowRes.reason?.message || 'Unavailable'}`);
    }

    if (himalayasRes.status === 'fulfilled' && himalayasRes.value.length > 0) {
      rawPool.push(...himalayasRes.value);
      marketFeedCount += himalayasRes.value.length;
      sourcesUsed.push('Himalayas');
    } else if (himalayasRes.status === 'rejected') {
      warnings.push(`Himalayas feed note: ${himalayasRes.reason?.message || 'Unavailable'}`);
    }

    if (remoteOkRes.status === 'fulfilled' && remoteOkRes.value.length > 0) {
      rawPool.push(...remoteOkRes.value);
      marketFeedCount += remoteOkRes.value.length;
      sourcesUsed.push('RemoteOK');
    } else if (remoteOkRes.status === 'rejected') {
      warnings.push(`RemoteOK feed note: ${remoteOkRes.reason?.message || 'Unavailable'}`);
    }

    if (jobicyRes.status === 'fulfilled' && jobicyRes.value.length > 0) {
      rawPool.push(...jobicyRes.value);
      marketFeedCount += jobicyRes.value.length;
      sourcesUsed.push('Jobicy');
    } else if (jobicyRes.status === 'rejected') {
      warnings.push(`Jobicy feed note: ${jobicyRes.reason?.message || 'Unavailable'}`);
    }
  }

  // Filter for valid, tech/digital-agency relevant roles and deduplicate
  const dedupedMap = new Map<string, JobListingCMS>();
  const locationTokens = location
    .toLowerCase()
    .split(/[,&/|]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && t !== 'global');

  for (const raw of rawPool) {
    if (!raw.title || !raw.company || !raw.applyUrl) continue;
    if (raw.sourceType !== 'gemini_search' && !isTechRelevant(raw, query)) continue;
    if (locationTokens.length > 0) {
      const locHaystack = `${raw.location} ${raw.workplaceType}`.toLowerCase();
      const matchesLocation = locationTokens.some((tok) => {
        if (tok === 'remote' && (raw.workplaceType === 'Remote' || /worldwide|anywhere/i.test(locHaystack))) {
          return true;
        }
        return locHaystack.includes(tok);
      });
      if (!matchesLocation) continue;
    }

    const id = createStableJobId(raw.applyUrl, raw.company, raw.title);
    if (dedupedMap.has(id)) continue;

    const skills = extractSkills(raw.title, raw.tags, raw.rawDescription);
    const highlights =
      raw.highlights && raw.highlights.length > 0
        ? raw.highlights
        : extractHighlightsFromText(raw.rawDescription);
    const expired = isJobOlderThanMaxAge(raw.postedAt, syncNowMs);

    dedupedMap.set(id, {
      id,
      title: raw.title,
      company: raw.company,
      companyLogo: raw.companyLogo || '',
      location: raw.location || 'Remote',
      workplaceType: raw.workplaceType,
      jobType: raw.jobType,
      category: raw.category,
      experienceLevel: raw.experienceLevel || 'Mid-Senior',
      salary: raw.salary || '',
      description: truncateSummary(raw.rawDescription || `${raw.title} role at ${raw.company}.`),
      fullDescription: formatFullDescription(
        raw.rawDescription || `${raw.title} role at ${raw.company}.`
      ),
      highlights:
        highlights.length > 0
          ? highlights
          : [
              `Apply directly via ${raw.source} with verified role link`,
              skills.length > 0
                ? `Core stack includes ${skills.slice(0, 3).join(', ')}`
                : `${raw.category} opportunity (${raw.workplaceType})`,
            ],
      skills,
      applyUrl: raw.applyUrl,
      source: raw.source,
      sourceType: raw.sourceType,
      aiCurated: raw.sourceType === 'gemini_search',
      featured: !expired && (raw.sourceType === 'gemini_search' || Boolean(raw.salary)),
      status: expired ? 'archived' : 'active',
      postedAt: raw.postedAt,
      syncedAt,
      ...(expired ? { archivedAt: syncedAt } : {}),
    });
  }

  // Balance jobs across EVERY engineering/digital category (round-robin per category),
  // pushing ALL deduplicated jobs to Firestore when limit <= 0.
  const allCandidates = Array.from(dedupedMap.values()).sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    const scoreA = (a.sourceType === 'gemini_search' ? 2 : 0) + (a.salary ? 1 : 0);
    const scoreB = (b.sourceType === 'gemini_search' ? 2 : 0) + (b.salary ? 1 : 0);
    if (scoreA !== scoreB) return scoreB - scoreA;
    return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
  });

  const maxItems = limit && limit > 0 ? Math.min(limit, 1000) : allCandidates.length;
  let curatedJobs: JobListingCMS[] = [];
  const geminiBucket = allCandidates.filter((j) => j.sourceType === 'gemini_search');
  curatedJobs.push(...geminiBucket.slice(0, maxItems));
  const usedIds = new Set(curatedJobs.map((j) => j.id));

  const categoryBuckets = new Map<string, JobListingCMS[]>();
  for (const job of allCandidates) {
    if (usedIds.has(job.id)) continue;
    const arr = categoryBuckets.get(job.category) || [];
    arr.push(job);
    categoryBuckets.set(job.category, arr);
  }

  const bucketsList = Array.from(categoryBuckets.values());
  let round = 0;
  while (curatedJobs.length < maxItems && bucketsList.some((b) => b.length > round)) {
    for (const bucket of bucketsList) {
      if (bucket[round] && curatedJobs.length < maxItems) {
        curatedJobs.push(bucket[round]);
      }
    }
    round += 1;
  }

  let geminiEnrichmentUsed = false;
  if (enrichWithGemini && geminiConfigured && curatedJobs.length > 0) {
    try {
      const enriched = await enrichJobsWithGemini(geminiApiKey, curatedJobs);
      curatedJobs = enriched.jobs;
      geminiEnrichmentUsed = enriched.enrichedCount > 0;
    } catch (err: any) {
      warnings.push(`Gemini AI enrichment note: ${err?.message || 'Skipped'}`);
    }
  }

  const existingJobs = await getFirestoreJobs();
  const existingMap = new Map(existingJobs.map((j) => [j.id, j]));

  let addedCount = 0;
  let updatedCount = 0;
  let archivedCount = 0;

  for (const job of curatedJobs) {
    const prev = existingMap.get(job.id);
    if (prev) {
      updatedCount += 1;
    } else {
      addedCount += 1;
    }
    if (job.status === 'archived' && (!prev || prev.status !== 'archived')) {
      archivedCount += 1;
    }
  }

  // Persist all synced jobs efficiently using Firestore WriteBatch
  await saveFirestoreBatch(
    'jobs',
    curatedJobs.map((job) => ({ id: job.id, data: job }))
  );

  // Archive any remaining stored jobs whose opening date (postedAt) is older than 30 days
  const syncedIds = new Set(curatedJobs.map((j) => j.id));
  const overdueExisting = existingJobs.filter(
    (job) => !syncedIds.has(job.id) && job.status !== 'archived' && isJobOlderThanMaxAge(job.postedAt, syncNowMs)
  );
  if (overdueExisting.length > 0) {
    archivedCount += overdueExisting.length;
    await saveFirestoreBatch(
      'jobs',
      overdueExisting.map((job) => ({
        id: job.id,
        data: {
          status: 'archived',
          featured: false,
          archivedAt: syncedAt,
        },
      }))
    );
  }

  return {
    success: true,
    geminiConfigured,
    geminiSearchUsed,
    geminiEnrichmentUsed,
    geminiGroundedCount,
    marketFeedCount,
    addedCount,
    updatedCount,
    archivedCount,
    totalSynced: curatedJobs.length,
    sourcesUsed,
    warnings,
    syncedAt,
    jobs: curatedJobs,
  };
}
