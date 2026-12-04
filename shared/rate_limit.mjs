// Per-IP sliding-window rate limiter for write endpoints (POST /api/shiplogs & reactions).
// ponytail: In-memory Map resets on serverless cold start; upgrade to Postgres rate bucket if multi-region strictness is needed.

export function createRateLimiter({ windowMs = 60_000, maxRequests = 30 } = {}) {
  const buckets = new Map();

  function prune(now) {
    if (buckets.size < 256) return;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }

  return {
    check(key, now = Date.now()) {
      prune(now);
      const id = String(key || 'unknown');
      const history = (buckets.get(id) || []).filter((t) => now - t < windowMs);
      if (history.length >= maxRequests) {
        const oldest = history[0];
        const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
        buckets.set(id, history);
        return { allowed: false, remaining: 0, retryAfterSec };
      }
      history.push(now);
      buckets.set(id, history);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - history.length),
        retryAfterSec: 0
      };
    },
    reset() {
      buckets.clear();
    }
  };
}
