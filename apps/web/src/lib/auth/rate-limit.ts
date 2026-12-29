interface RateLimitBucket {
  timestamps: number[];
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __kyroAuthRateLimits?: Map<string, RateLimitBucket>;
};

function getBuckets(): Map<string, RateLimitBucket> {
  if (!globalForRateLimit.__kyroAuthRateLimits) {
    globalForRateLimit.__kyroAuthRateLimits = new Map();
  }
  return globalForRateLimit.__kyroAuthRateLimits;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const buckets = getBuckets();

  // Opportunistic pruning if map grows large in long-lived processes
  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      const fresh = v.timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) {
        buckets.delete(k);
      } else {
        v.timestamps = fresh;
      }
    }
  }

  const bucket = buckets.get(key) ?? { timestamps: [] };
  const active = bucket.timestamps.filter((t) => now - t < windowMs);

  if (active.length >= limit) {
    const oldest = active[0] ?? now;
    const retryAfterMs = Math.max(1000, windowMs - (now - oldest));
    bucket.timestamps = active;
    buckets.set(key, bucket);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  active.push(now);
  bucket.timestamps = active;
  buckets.set(key, bucket);

  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSeconds: 0,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
