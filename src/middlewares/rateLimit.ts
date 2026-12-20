import { Request, Response, NextFunction } from "express";

type Entry = { count: number; resetAt: number };

// প্রতি IP থেকে নির্দিষ্ট সময়ে সর্বোচ্চ কতবার ডাকা যাবে
export const rateLimit = (maxRequests: number, windowMs: number) => {
  const hits = new Map<string, Entry>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = req.ip ?? "unknown";

    // পুরোনো রেকর্ড মাঝে মাঝে সাফ করা
    if (hits.size > 5000) {
      for (const [key, value] of hits) {
        if (value.resetAt < now) hits.delete(key);
      }
    }

    const entry = hits.get(ip);

    if (!entry || entry.resetAt < now) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= maxRequests) {
      return res
        .status(429)
        .json({
          message:
            "অনেক বেশি প্রশ্ন করা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।",
        });
    }

    entry.count += 1;
    next();
  };
};
