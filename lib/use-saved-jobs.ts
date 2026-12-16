'use client';

import { useSyncExternalStore, useCallback, useMemo } from 'react';

const SAVED_JOBS_STORAGE_KEY = 'innovateria-saved-jobs';
const SAVED_JOBS_EVENT = 'innovateria-saved-jobs-change';
const EMPTY_SNAPSHOT = '[]';

function subscribe(callback: () => void) {
  const handleChange = () => callback();
  window.addEventListener('storage', handleChange);
  window.addEventListener(SAVED_JOBS_EVENT, handleChange);
  return () => {
    window.removeEventListener('storage', handleChange);
    window.removeEventListener(SAVED_JOBS_EVENT, handleChange);
  };
}

function getSnapshot(): string {
  try {
    return window.localStorage.getItem(SAVED_JOBS_STORAGE_KEY) || EMPTY_SNAPSHOT;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function getServerSnapshot(): string {
  return EMPTY_SNAPSHOT;
}

export function useSavedJobs() {
  const rawSnapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const savedIds = useMemo(() => {
    try {
      const parsed = JSON.parse(rawSnapshot);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }, [rawSnapshot]);

  const toggleSaveJob = useCallback((jobId: string) => {
    try {
      const currentRaw = window.localStorage.getItem(SAVED_JOBS_STORAGE_KEY) || EMPTY_SNAPSHOT;
      const parsed = JSON.parse(currentRaw);
      const current: string[] = Array.isArray(parsed) ? parsed.map(String) : [];
      const next = current.includes(jobId)
        ? current.filter((id) => id !== jobId)
        : [...current, jobId];
      window.localStorage.setItem(SAVED_JOBS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(SAVED_JOBS_EVENT));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const isJobSaved = useCallback((jobId: string) => savedIds.includes(jobId), [savedIds]);

  return { savedIds, toggleSaveJob, isJobSaved };
}
