interface LoginBucket {
  failures: number;
  resetAt: number;
}

export interface LoginRateLimiterOptions {
  maxAttempts?: number;
  windowMs?: number;
  maxBuckets?: number;
  now?: () => number;
}

/**
 * Process-local fixed-window limiter for failed logins. Compose runs one server
 * process; multi-replica deployments should move this state to a shared store.
 */
export class LoginRateLimiter {
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly maxBuckets: number;
  private readonly now: () => number;
  private readonly buckets = new Map<string, LoginBucket>();
  private nextSweepAt = 0;

  constructor(options: LoginRateLimiterOptions = {}) {
    this.maxAttempts = Math.max(1, Math.floor(options.maxAttempts ?? 5));
    this.windowMs = Math.max(1_000, options.windowMs ?? 15 * 60 * 1000);
    this.maxBuckets = Math.max(1, Math.floor(options.maxBuckets ?? 10_000));
    this.now = options.now ?? Date.now;
  }

  static key(ip: string, username: string): string {
    return `${ip.slice(0, 128)}\u0000${username.trim().toLowerCase().slice(0, 254)}`;
  }

  retryAfter(key: string, now = this.now()): number {
    this.sweep(now);
    const bucket = this.buckets.get(key);
    if (!bucket) return 0;
    if (bucket.resetAt <= now) {
      this.buckets.delete(key);
      return 0;
    }
    if (bucket.failures < this.maxAttempts) return 0;
    return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  }

  recordFailure(key: string, now = this.now()): void {
    this.sweep(now);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.maxBuckets) this.evictOldest();
      bucket = { failures: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.failures += 1;
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  private sweep(now: number): void {
    if (now < this.nextSweepAt) return;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
    this.nextSweepAt = now + Math.min(this.windowMs, 60_000);
  }

  private evictOldest(): void {
    let oldestKey: string | undefined;
    let oldestReset = Infinity;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt < oldestReset) {
        oldestReset = bucket.resetAt;
        oldestKey = key;
      }
    }
    if (oldestKey !== undefined) this.buckets.delete(oldestKey);
  }
}
