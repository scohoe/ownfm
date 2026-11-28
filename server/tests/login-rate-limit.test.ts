import { describe, expect, it } from "vitest";
import { LoginRateLimiter } from "../src/services/loginRateLimit.js";

describe("LoginRateLimiter", () => {
  it("allows the configured failures, then returns a Retry-After window", () => {
    let now = 1_000;
    const limiter = new LoginRateLimiter({
      maxAttempts: 2,
      windowMs: 10_000,
      now: () => now,
    });
    const key = LoginRateLimiter.key("127.0.0.1", "Admin");

    expect(limiter.retryAfter(key)).toBe(0);
    limiter.recordFailure(key);
    expect(limiter.retryAfter(key)).toBe(0);
    limiter.recordFailure(key);
    expect(limiter.retryAfter(key)).toBe(10);

    now = 10_999;
    expect(limiter.retryAfter(key)).toBe(1);
    now = 11_000;
    expect(limiter.retryAfter(key)).toBe(0);
  });

  it("resets failures after a successful login", () => {
    const limiter = new LoginRateLimiter({ maxAttempts: 2, windowMs: 60_000 });
    const key = LoginRateLimiter.key("127.0.0.1", "admin");

    limiter.recordFailure(key);
    limiter.reset(key);
    limiter.recordFailure(key);

    expect(limiter.retryAfter(key)).toBe(0);
  });

  it("keeps identities and client addresses independent", () => {
    const limiter = new LoginRateLimiter({ maxAttempts: 1, windowMs: 60_000 });
    const first = LoginRateLimiter.key("127.0.0.1", "admin");
    const otherUser = LoginRateLimiter.key("127.0.0.1", "listener");
    const otherIp = LoginRateLimiter.key("192.0.2.1", "admin");

    limiter.recordFailure(first);

    expect(limiter.retryAfter(first)).toBeGreaterThan(0);
    expect(limiter.retryAfter(otherUser)).toBe(0);
    expect(limiter.retryAfter(otherIp)).toBe(0);
  });

  it("bounds stored buckets under many unique identities", () => {
    const limiter = new LoginRateLimiter({ maxAttempts: 1, maxBuckets: 2, windowMs: 60_000 });
    for (let i = 0; i < 10; i++) {
      limiter.recordFailure(LoginRateLimiter.key(`192.0.2.${i}`, "admin"));
    }

    // Old buckets are evicted rather than allowing unbounded memory growth.
    expect(limiter.retryAfter(LoginRateLimiter.key("192.0.2.0", "admin"))).toBe(0);
    expect(limiter.retryAfter(LoginRateLimiter.key("192.0.2.9", "admin"))).toBeGreaterThan(0);
  });
});
