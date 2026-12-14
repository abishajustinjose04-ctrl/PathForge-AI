import type express from "express";

interface RateBucket {
  count: number;
  resetAtMs: number;
}

export function createRateLimiter(options: {
  name: string;
  windowMs: number;
  maxRequests: number;
}) {
  const buckets = new Map<string, RateBucket>();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAtMs <= now) {
        buckets.delete(key);
      }
    }
  }, Math.max(30_000, options.windowMs));
  cleanupTimer.unref?.();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const uid = req.authUser?.uid;
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = uid ? `${options.name}:uid:${uid}` : `${options.name}:ip:${ip}`;

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAtMs <= now) {
      bucket = {
        count: 0,
        resetAtMs: now + options.windowMs,
      };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, options.maxRequests - bucket.count);
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAtMs - now) / 1000));

    res.setHeader("RateLimit-Limit", String(options.maxRequests));
    res.setHeader("RateLimit-Remaining", String(remaining));

    if (bucket.count > options.maxRequests) {
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
      });
    }

    return next();
  };
}
