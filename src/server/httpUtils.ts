export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 12000,
  defaultUserAgent?: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {};
    if (defaultUserAgent) {
      headers['User-Agent'] = defaultUserAgent;
    }
    if (init.headers) {
      const incoming = new Headers(init.headers);
      incoming.forEach((value, key) => {
        headers[key] = value;
      });
    }
    return await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export interface BoundedTtlCache {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T, ttlMs: number): void;
  cachedDedupe<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T>;
  clear(): void;
}

export function createBoundedTtlCache(maxEntries = 120): BoundedTtlCache {
  const cache = new Map<string, { expiresAt: number; value: unknown }>();
  const inFlight = new Map<string, Promise<unknown>>();

  function get<T>(key: string): T | undefined {
    const existing = cache.get(key);
    if (!existing) return undefined;
    if (existing.expiresAt <= Date.now()) {
      cache.delete(key);
      return undefined;
    }
    return existing.value as T;
  }

  function set<T>(key: string, value: T, ttlMs: number): void {
    if (cache.size >= maxEntries && !cache.has(key)) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(key, { expiresAt: Date.now() + ttlMs, value });
  }

  async function cachedDedupe<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>
  ): Promise<T> {
    const hit = get<T>(key);
    if (hit !== undefined) {
      return hit;
    }

    const running = inFlight.get(key);
    if (running) {
      return running as Promise<T>;
    }

    const promise = loader()
      .then((value) => {
        set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        inFlight.delete(key);
      });

    inFlight.set(key, promise);
    return promise;
  }

  function clear(): void {
    cache.clear();
    inFlight.clear();
  }

  return { get, set, cachedDedupe, clear };
}
