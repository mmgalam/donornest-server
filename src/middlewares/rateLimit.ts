import { Request, Response, NextFunction } from "express";

type Entry = { count: number; resetAt: number };

const getClientIp = (req: Request): string => {
  const vercelIp = req.headers["x-vercel-forwarded-for"];
  if (typeof vercelIp === "string" && vercelIp.trim().length > 0) {
    return vercelIp.split(",")[0]!.trim();
  }

  const forwarded = req.headers["x-forwarded-for"];
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0]!.split(",")[0]!.trim();
  }
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    return forwarded.split(",")[0]!.trim();
  }

  return req.ip || req.socket?.remoteAddress || "unknown";
};

// প্রতি IP থেকে নির্দিষ্ট সময়ে সর্বোচ্চ কতবার ডাকা যাবে
export const rateLimit = (maxRequests: number, windowMs: number) => {
  const hits = new Map<string, Entry>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = getClientIp(req);

    // পুরোনো রেকর্ড মাঝে মাঝে সাফ করা
    if (hits.size > 5000) {
      for (const [key, value] of hits) {
        if (value.resetAt <= now) hits.delete(key);
      }
    }

    const entry = hits.get(ip);

    if (!entry || entry.resetAt <= now) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((entry.resetAt - now) / 1000),
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        message: `Too many requests. Please try again in ${retryAfterSec} seconds.`,
      });
    }

    entry.count += 1;
    return next();
  };
};
