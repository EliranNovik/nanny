type LiveRequestCacheEntry = {
  job: Record<string, unknown> | null;
  freelancers: unknown[];
  savedAt: number;
};

const CACHE_TTL_MS = 5 * 60_000;
const cache = new Map<string, LiveRequestCacheEntry>();

export function readLiveRequestCache(jobId: string | null | undefined): LiveRequestCacheEntry | null {
  if (!jobId) return null;
  const entry = cache.get(jobId);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > CACHE_TTL_MS) {
    cache.delete(jobId);
    return null;
  }
  return entry;
}

export function writeLiveRequestCache(
  jobId: string,
  job: Record<string, unknown> | null,
  freelancers: unknown[],
): void {
  cache.set(jobId, {
    job,
    freelancers,
    savedAt: Date.now(),
  });
}
