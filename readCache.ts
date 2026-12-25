const CACHE_PREFIX = 'umurundi_cache_v1_';
const LIKES_PREFIX = 'umurundi_likes_v1_';

interface CacheEnvelope<T> {
  ts: number;
  data: T;
}

export function readCache<T>(key: string, maxAgeMs: number): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function readCacheStale<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    return parsed?.data ?? null;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    const envelope: CacheEnvelope<T> = { ts: Date.now(), data };
    window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAppCache(): number {
  if (typeof window === 'undefined') return 0;
  let removed = 0;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith(CACHE_PREFIX) || k.startsWith(LIKES_PREFIX))) {
        keys.push(k);
      }
    }
    for (const k of keys) {
      window.localStorage.removeItem(k);
      removed += 1;
    }
  } catch {
    // Ignore storage errors
  }
  return removed;
}

export function getCachedLikedIds(uid: string): Set<string> {
  if (typeof window === 'undefined' || !uid) return new Set();
  try {
    const raw = window.localStorage.getItem(LIKES_PREFIX + uid);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function setCachedLikedIds(uid: string, ids: Set<string>): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(
      LIKES_PREFIX + uid,
      JSON.stringify(Array.from(ids).slice(0, 300))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function isQuotaExceededError(error: unknown): boolean {
  if (!error) return false;
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : JSON.stringify(error);
  const lower = msg.toLowerCase();
  return (
    lower.includes('resource-exhausted') ||
    lower.includes('quota limit exceeded') ||
    lower.includes('quota exceeded')
  );
}

type QuotaListener = (limited: boolean) => void;
const quotaListeners = new Set<QuotaListener>();
let quotaLimitedUntil = 0;

export function markQuotaExceeded(cooldownMs = 5 * 60 * 1000): void {
  quotaLimitedUntil = Date.now() + cooldownMs;
  for (const cb of quotaListeners) cb(true);
}

export function clearQuotaExceeded(): void {
  quotaLimitedUntil = 0;
  for (const cb of quotaListeners) cb(false);
}

export function isQuotaExceededRecently(): boolean {
  return Date.now() < quotaLimitedUntil;
}

export function subscribeQuotaExceeded(cb: QuotaListener): () => void {
  quotaListeners.add(cb);
  cb(isQuotaExceededRecently());
  return () => {
    quotaListeners.delete(cb);
  };
}
