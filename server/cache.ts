interface CacheEntry<T> {
  value: T;
  fetchedAt: string;
  expiresAt: number;
}

export const CACHE_TTLS = {
  CURRENT_MS: 5 * 60 * 1000,      // 5 minutes
  HOURLY_MS: 15 * 60 * 1000,      // 15 minutes
  FORECAST_MS: 30 * 60 * 1000,    // 30 minutes
  AIR_QUALITY_MS: 15 * 60 * 1000, // 15 minutes
  LOCATION_MS: 24 * 60 * 60 * 1000, // 24 hours
  ALERTS_MS: 3 * 60 * 1000,       // 3 minutes
  HISTORY_MS: 6 * 60 * 60 * 1000, // 6 hours
  RADAR_MS: 5 * 60 * 1000,        // 5 minutes
} as const;

class MemoryTtlCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private maxEntries = 500;

  get<T>(key: string): { value: T; fetchedAt: string } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return { value: entry.value as T, fetchedAt: entry.fetchedAt };
  }

  set<T>(key: string, value: T, ttlMs: number): string {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    const fetchedAt = new Date().toISOString();
    this.store.set(key, {
      value,
      fetchedAt,
      expiresAt: Date.now() + ttlMs,
    });
    return fetchedAt;
  }
}

export const cache = new MemoryTtlCache();
