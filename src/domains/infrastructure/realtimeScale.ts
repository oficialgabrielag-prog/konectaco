import crypto from 'crypto';

/**
 * Bounded O(1) LRU + TTL cache to protect server memory and DB throughput
 * under millions of concurrent requests.
 */
export class BoundedTTLCache<V> {
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;
  private readonly map = new Map<string, { value: V; expiresAt: number }>();

  constructor(options: { maxEntries?: number; defaultTtlMs?: number } = {}) {
    this.maxEntries = Math.max(10, options.maxEntries ?? 500);
    this.defaultTtlMs = Math.max(100, options.defaultTtlMs ?? 5000);
  }

  get(key: string, now = Date.now()): V | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      this.map.delete(key);
      return undefined;
    }
    // Refresh recency (LRU)
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V, ttlMs = this.defaultTtlMs, now = Date.now()): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, { value, expiresAt: now + Math.max(50, ttlMs) });
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.map.keys()) {
      if (key.startsWith(prefix)) {
        this.map.delete(key);
        removed++;
      }
    }
    return removed;
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

/**
 * Lightweight token-bucket rate limiter with bounded bucket tracking
 * so burst spikes cannot exhaust server RAM or saturate Supabase.
 */
export class TokenBucketRateLimiter {
  private readonly capacity: number;
  private readonly refillPerMs: number;
  private readonly maxTrackedKeys: number;
  private readonly buckets = new Map<string, { tokens: number; lastRefill: number }>();

  constructor(options: {
    maxRequestsPerWindow: number;
    windowMs: number;
    maxTrackedKeys?: number;
  }) {
    this.capacity = Math.max(1, options.maxRequestsPerWindow);
    this.refillPerMs = this.capacity / Math.max(1000, options.windowMs);
    this.maxTrackedKeys = Math.max(100, options.maxTrackedKeys ?? 10000);
  }

  consume(
    key: string,
    cost = 1,
    now = Date.now()
  ): { allowed: boolean; remaining: number; retryAfterSec: number } {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.maxTrackedKeys) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey !== undefined) {
          this.buckets.delete(oldestKey);
        }
      }
      bucket = { tokens: this.capacity, lastRefill: now };
    } else {
      const elapsed = Math.max(0, now - bucket.lastRefill);
      bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsed * this.refillPerMs);
      bucket.lastRefill = now;
      // Refresh LRU position
      this.buckets.delete(key);
    }

    this.buckets.set(key, bucket);

    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      return {
        allowed: true,
        remaining: Math.floor(bucket.tokens),
        retryAfterSec: 0,
      };
    }

    const deficit = cost - bucket.tokens;
    const retryAfterMs = Math.ceil(deficit / this.refillPerMs);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    };
  }
}

/**
 * Non-blocking, memory-cached, coalesced atomic JSON store.
 * Eliminates synchronous fs.readFileSync/fs.writeFileSync bottlenecks on API hot paths.
 */
export class AsyncCoalescedJsonStore<T extends Record<string, any>> {
  private readonly filePath: string;
  private readonly fallbackValue: () => T;
  private cachedData: T | null = null;
  private loadPromise: Promise<T> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushInFlight: Promise<void> | null = null;
  private updateChain: Promise<any> = Promise.resolve();
  private dirty = false;

  constructor(filePath: string, fallbackValue: () => T) {
    this.filePath = filePath;
    this.fallbackValue = fallbackValue;
  }

  async read(): Promise<T> {
    if (this.cachedData !== null) {
      return this.cachedData;
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = (async () => {
      const fsPromises = await import('fs/promises');
      const pathMod = await import('path');
      try {
        await fsPromises.mkdir(pathMod.dirname(this.filePath), { recursive: true });
        const raw = await fsPromises.readFile(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        this.cachedData = parsed && typeof parsed === 'object' ? (parsed as T) : this.fallbackValue();
      } catch {
        this.cachedData = this.fallbackValue();
      } finally {
        this.loadPromise = null;
      }
      return this.cachedData!;
    })();

    return this.loadPromise;
  }

  async update(mutator: (current: T) => T): Promise<T> {
    const run = this.updateChain.then(async () => {
      const current = await this.read();
      const next = mutator(current);
      this.cachedData = next;
      this.scheduleFlush();
      return next;
    });
    this.updateChain = run.catch(() => {});
    return run;
  }

  scheduleFlush(delayMs = 150): void {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushNow();
    }, delayMs);
  }

  async flushNow(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (!this.dirty || this.cachedData === null) return;
    if (this.flushInFlight) {
      await this.flushInFlight;
      if (this.dirty) return this.flushNow();
      return;
    }

    this.dirty = false;
    const snapshot = JSON.stringify(this.cachedData);
    this.flushInFlight = (async () => {
      const fsPromises = await import('fs/promises');
      const pathMod = await import('path');
      const dir = pathMod.dirname(this.filePath);
      const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      try {
        await fsPromises.mkdir(dir, { recursive: true });
        await fsPromises.writeFile(tmpPath, snapshot, 'utf8');
        await fsPromises.rename(tmpPath, this.filePath);
      } catch {
        // Fallback direct write if atomic rename fails across filesystems
        try {
          await fsPromises.writeFile(this.filePath, snapshot, 'utf8');
        } catch {}
        try {
          await fsPromises.unlink(tmpPath);
        } catch {}
      } finally {
        this.flushInFlight = null;
      }
    })();

    await this.flushInFlight;
  }
}
