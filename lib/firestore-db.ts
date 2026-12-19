import { 
  getFirestoreDb, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  collection, 
  writeBatch,
  serverTimestamp 
} from '@/lib/firebase';
import { onSnapshot, getDocsFromServer } from 'firebase/firestore';
import { 
  ServiceCMS, 
  ProjectCRM, 
  Lead, 
  Client, 
  TeamMemberCMS, 
  FAQItemCMS, 
  FeatureCMS, 
  PortfolioItemCMS, 
  TimelineCMS, 
  HeroStatCMS, 
  TechStackCMS, 
  CoreValueCMS, 
  ProcessStepCMS, 
  AgencySettingsCMS, 
  OpenSourceProjectCMS,
  AdminUserCMS,
  JobListingCMS
} from '@/lib/crm-store';

/**
 * Deep sanitizer to strip non-serializable Firestore Timestamps, toJSON methods, 
 * and convert any Timestamp or Date field into a plain ISO string or primitive value 
 * so React Server Components can safely pass data to Client Components.
 */
export function sanitizeFirestoreData<T>(obj: any): T {
  if (obj === null || obj === undefined) return obj;

  // Handle Firestore Timestamp (has seconds/nanoseconds or toDate method)
  if (typeof obj === 'object' && (typeof obj.toDate === 'function' || ('seconds' in obj && typeof obj.seconds === 'number'))) {
    if (typeof obj.toDate === 'function') {
      try {
        return obj.toDate().toISOString() as any;
      } catch (e) {}
    }
    if (typeof obj.seconds === 'number') {
      return new Date(obj.seconds * 1000).toISOString() as any;
    }
  }

  // Handle JS Date
  if (obj instanceof Date) {
    return obj.toISOString() as any;
  }

  // Handle Arrays
  if (Array.isArray(obj)) {
    return obj.map(item => sanitizeFirestoreData(item)) as any;
  }

  // Handle Plain Objects
  if (typeof obj === 'object') {
    const plainObj: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (typeof val === 'function') continue;
      plainObj[key] = sanitizeFirestoreData(val);
    }
    return plainObj as T;
  }

  return obj;
}

/**
 * Generic Firestore collection fetcher using getDocs snapshot
 */
export async function fetchFirestoreCollection<T>(collectionName: string): Promise<T[]> {
  try {
    const db = getFirestoreDb();
    if (!db) return [];

    const colRef = collection(db, collectionName);
    const snapshot = await getDocs(colRef).catch(() => null);
    if (!snapshot || snapshot.empty) return [];

    const items: T[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      const rawItem = {
        id: docSnap.id,
        ...data
      };
      items.push(sanitizeFirestoreData<T>(rawItem));
    });

    return items;
  } catch (error) {
    console.warn(`Firestore read error on '${collectionName}':`, error);
    return [];
  }
}

/**
 * Generic Firestore document fetcher using getDoc snapshot
 */
export async function fetchFirestoreDoc<T>(collectionName: string, docId: string): Promise<T | null> {
  try {
    const db = getFirestoreDb();
    if (!db) return null;

    const docRef = doc(db, collectionName, docId);
    const snap = await getDoc(docRef).catch(() => null);
    if (!snap || !snap.exists()) return null;

    const rawItem = {
      id: snap.id,
      ...snap.data()
    };
    return sanitizeFirestoreData<T>(rawItem);
  } catch (error) {
    console.warn(`Firestore read doc error on '${collectionName}/${docId}':`, error);
    return null;
  }
}

/**
 * Generic Firestore document creator/updater
 */
export async function saveFirestoreDoc<T extends Record<string, any>>(
  collectionName: string, 
  docId: string, 
  data: T
): Promise<T> {
  const db = getFirestoreDb();
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, collectionName, docId);
  const payload = {
    ...data,
    id: docId,
    _updatedAt: serverTimestamp()
  };

  await setDoc(docRef, payload, { merge: true });
  return sanitizeFirestoreData<T>(payload);
}

/**
 * Bulk Firestore batch creator/updater (up to 500 writes per commit)
 */
export async function saveFirestoreBatch(
  collectionName: string,
  entries: Array<{ id: string; data: Record<string, any> }>
): Promise<void> {
  if (entries.length === 0) return;
  const db = getFirestoreDb();
  if (!db) throw new Error('Firestore not initialized');

  const chunkSize = 250;
  for (let i = 0; i < entries.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = entries.slice(i, i + chunkSize);
    for (const entry of slice) {
      const docRef = doc(db, collectionName, entry.id);
      batch.set(
        docRef,
        {
          ...entry.data,
          id: entry.id,
          _updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  }
}

/**
 * Generic Firestore document deleter
 */
export async function deleteFirestoreDocument(collectionName: string, docId: string): Promise<boolean> {
  const db = getFirestoreDb();
  if (!db) return false;

  try {
    const { deleteDoc } = await import('firebase/firestore');
    const docRef = doc(db, collectionName, docId);
    await deleteDoc(docRef);
    return true;
  } catch (error) {
    console.error(`Firestore delete error on '${collectionName}/${docId}':`, error);
    return false;
  }
}

/**
 * Real-time Firestore collection snapshot listener
 */
export function subscribeFirestoreCollection<T>(
  collectionName: string,
  callback: (items: T[]) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) {
    callback([]);
    return () => {};
  }

  try {
    const colRef = collection(db, collectionName);
    const unsubscribe = onSnapshot(
      colRef,
      (snapshot) => {
        const items: T[] = [];
        snapshot.forEach((docSnap) => {
          const rawItem = { id: docSnap.id, ...docSnap.data() };
          items.push(sanitizeFirestoreData<T>(rawItem));
        });
        callback(items);
      },
      (error) => {
        console.warn(`Firestore snapshot subscription error on '${collectionName}':`, error);
        callback([]);
      }
    );
    return unsubscribe;
  } catch (error) {
    console.warn(`Firestore snapshot setup error on '${collectionName}':`, error);
    callback([]);
    return () => {};
  }
}

/**
 * Real-time Firestore document snapshot listener
 */
export function subscribeFirestoreDoc<T>(
  collectionName: string,
  docId: string,
  callback: (item: T | null) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) {
    callback(null);
    return () => {};
  }

  try {
    const docRef = doc(db, collectionName, docId);
    const unsubscribe = onSnapshot(
      docRef,
      (snap) => {
        if (!snap.exists()) {
          callback(null);
          return;
        }
        const rawItem = { id: snap.id, ...snap.data() };
        callback(sanitizeFirestoreData<T>(rawItem));
      },
      (error) => {
        console.warn(`Firestore doc snapshot error on '${collectionName}/${docId}':`, error);
        callback(null);
      }
    );
    return unsubscribe;
  } catch (error) {
    console.warn(`Firestore doc snapshot setup error on '${collectionName}/${docId}':`, error);
    callback(null);
    return () => {};
  }
}

/* ============================================================================
   DIRECT CLOUD FIRESTORE SNAPSHOT & COLLECTION FETCHERS (PURE FIRESTORE)
   ============================================================================ */

export async function getFirestoreServices(): Promise<ServiceCMS[]> {
  return await fetchFirestoreCollection<ServiceCMS>('services');
}

export async function getFirestoreProjects(): Promise<ProjectCRM[]> {
  const items = await fetchFirestoreCollection<ProjectCRM>('projects');
  return items.map(p => ({
    id: p.id || `proj-${Math.random().toString(36).substring(2, 9)}`,
    title: p.title || 'Untitled Project',
    clientName: p.clientName || 'Private Client',
    clientEmail: p.clientEmail || '',
    category: p.category || 'App Development',
    techStack: Array.isArray(p.techStack) ? p.techStack : [],
    status: (((p.status as any) === 'in_progress' ? 'in_development' : p.status) || 'in_development') as ProjectCRM['status'],
    budget: p.budget || '₹1,50,000',
    progress: typeof p.progress === 'number' ? p.progress : 50,
    startDate: p.startDate || new Date().toISOString().split('T')[0],
    deadline: p.deadline || '',
    image: p.image || '/assets/img/services/soft.png',
    featured: p.featured ?? true,
    showInHeader: p.showInHeader ?? false,
    github: p.github || '',
    desc: p.desc || '',
    bullets: Array.isArray(p.bullets) ? p.bullets : []
  }));
}

export async function getFirestoreTechStack(): Promise<TechStackCMS[]> {
  return await fetchFirestoreCollection<TechStackCMS>('techStack');
}

export const JOB_ARCHIVE_MAX_AGE_DAYS = 30;
export const JOB_ARCHIVE_MAX_AGE_MS = JOB_ARCHIVE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;

export function isJobOlderThanMaxAge(postedAt?: string, nowMs = Date.now()): boolean {
  if (!postedAt) return false;
  const postedMs = new Date(postedAt).getTime();
  if (Number.isNaN(postedMs)) return false;
  return nowMs - postedMs > JOB_ARCHIVE_MAX_AGE_MS;
}

export async function getFirestoreJobs(): Promise<JobListingCMS[]> {
  const items = await fetchFirestoreCollection<JobListingCMS>('jobs');
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const newlyExpiredIds: string[] = [];

  const normalized = items
    .map((job) => {
      const postedAt = job.postedAt || nowIso;
      const rawStatus = (job.status || 'active') as JobListingCMS['status'];
      const expired = rawStatus !== 'archived' && isJobOlderThanMaxAge(postedAt, nowMs);

      if (expired && job.id) {
        newlyExpiredIds.push(job.id);
      }

      return {
        id: job.id || `job-${Math.random().toString(36).substring(2, 9)}`,
        title: job.title || 'Software Engineer',
        company: job.company || 'Technology Partner',
        companyLogo: job.companyLogo || '',
        location: job.location || 'Remote',
        workplaceType: (job.workplaceType || 'Remote') as JobListingCMS['workplaceType'],
        jobType: (job.jobType || 'Full-Time') as JobListingCMS['jobType'],
        category: job.category || 'Software Engineering',
        experienceLevel: job.experienceLevel || 'Mid-Senior',
        salary: job.salary || '',
        description: job.description || '',
        fullDescription: job.fullDescription || job.description || '',
        highlights: Array.isArray(job.highlights) ? job.highlights : [],
        skills: Array.isArray(job.skills) ? job.skills : [],
        applyUrl: job.applyUrl || '/contact',
        source: job.source || 'Live Market Feed',
        sourceType: (job.sourceType || 'market_feed') as JobListingCMS['sourceType'],
        aiCurated: Boolean(job.aiCurated),
        featured: Boolean(job.featured),
        status: (expired ? 'archived' : rawStatus) as JobListingCMS['status'],
        postedAt,
        syncedAt: job.syncedAt || nowIso,
        archivedAt: expired ? nowIso : job.archivedAt || '',
      };
    })
    .sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
    });

  if (newlyExpiredIds.length > 0) {
    await saveFirestoreBatch(
      'jobs',
      newlyExpiredIds.map((id) => ({
        id,
        data: { status: 'archived', featured: false, archivedAt: nowIso },
      }))
    ).catch((err) => {
      console.warn('Auto-archive batch update warning:', err);
    });
  }

  return normalized;
}

export async function getFirestoreTeam(): Promise<TeamMemberCMS[]> {
  return await fetchFirestoreCollection<TeamMemberCMS>('team');
}

export async function getFirestoreFAQs(): Promise<FAQItemCMS[]> {
  return await fetchFirestoreCollection<FAQItemCMS>('faqs');
}

export async function getFirestoreFeatures(): Promise<FeatureCMS[]> {
  return await fetchFirestoreCollection<FeatureCMS>('features');
}

export async function getFirestorePortfolio(): Promise<PortfolioItemCMS[]> {
  return await fetchFirestoreCollection<PortfolioItemCMS>('portfolio');
}

export async function getFirestoreTimeline(): Promise<TimelineCMS[]> {
  return await fetchFirestoreCollection<TimelineCMS>('timeline');
}

export async function getFirestoreOpenSource(): Promise<OpenSourceProjectCMS[]> {
  return await fetchFirestoreCollection<OpenSourceProjectCMS>('openSourceProjects');
}

export async function getFirestoreStats(): Promise<HeroStatCMS[]> {
  return await fetchFirestoreCollection<HeroStatCMS>('heroStats');
}

export async function getFirestoreValues(): Promise<CoreValueCMS[]> {
  return await fetchFirestoreCollection<CoreValueCMS>('values');
}

export async function getFirestoreProcess(): Promise<ProcessStepCMS[]> {
  return await fetchFirestoreCollection<ProcessStepCMS>('processSteps');
}

export async function getFirestoreSettings(): Promise<AgencySettingsCMS> {
  const settingsDoc = await fetchFirestoreDoc<AgencySettingsCMS>('settings', 'agency');
  return settingsDoc || {
    agencyName: "Innovateria Software Solutions",
    adminEmail: "innovateria.in@gmail.com",
    phone: "+91-7762974716",
    address: "Bangalore & Mysore, India / Remote",
    passcode: "123456",
    socials: {
      github: "https://github.com/VnjVibhash",
      facebook: "https://facebook.com/Vivekajee",
      whatsapp: "https://wa.me/917762974716",
      twitter: "https://twitter.com/Vnjvibhash",
      linkedin: "https://linkedin.com/in/Vivekajee",
      instagram: "https://instagram.com/Vivekajee",
      portfolioUrl: "https://vivekajee.com",
      website: "https://vivekajee.com"
    }
  };
}

export const FIRESTORE_COLLECTIONS = [
  'services',
  'projects',
  'techStack',
  'jobs',
  'team',
  'faqs',
  'features',
  'portfolio',
  'timeline',
  'openSourceProjects',
  'heroStats',
  'values',
  'processSteps',
  'settings',
  'leads',
  'clients',
  'users',
] as const;

export interface FirestoreDatabaseExport {
  exportedAt: string;
  projectId: string;
  databaseId: string;
  totalCollections: number;
  totalDocuments: number;
  counts: Record<string, number>;
  collections: Record<string, Record<string, any>[]>;
}

/**
 * Exports all configured Firestore collections into a unified JSON structure.
 */
export async function exportFirestoreDatabase(): Promise<FirestoreDatabaseExport> {
  const db = getFirestoreDb();
  if (!db) {
    throw new Error('Cloud Firestore is not initialized.');
  }

  // Verify live reachability to Cloud Firestore server before assembling backup
  await getDocsFromServer(collection(db, 'services'));

  const entries = await Promise.all(
    FIRESTORE_COLLECTIONS.map(async (name) => {
      const snapshot = await getDocsFromServer(collection(db, name));
      const docs: Record<string, any>[] = [];
      snapshot.forEach((docSnap) => {
        docs.push(sanitizeFirestoreData<Record<string, any>>({ id: docSnap.id, ...docSnap.data() }));
      });
      return [name, docs] as const;
    })
  );

  const counts: Record<string, number> = {};
  const collections: Record<string, Record<string, any>[]> = {};
  let totalDocuments = 0;

  for (const [name, docs] of entries) {
    counts[name] = docs.length;
    collections[name] = docs;
    totalDocuments += docs.length;
  }

  return {
    exportedAt: new Date().toISOString(),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'innovateria',
    databaseId: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || 'default',
    totalCollections: FIRESTORE_COLLECTIONS.length,
    totalDocuments,
    counts,
    collections,
  };
}
