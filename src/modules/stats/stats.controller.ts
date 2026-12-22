import { Request, Response } from "express";
import { connectDB } from "../../config/db";

export const getStats = async (_req: Request, res: Response) => {
  try {
    const db = await connectDB();

    const [totalDonors, totalRequests, funding] = await Promise.all([
      db.collection("user").countDocuments({ role: "donor" }),
      db.collection("donationRequests").countDocuments(),
      db
        .collection("fundings")
        .aggregate([{ $group: { _id: null, total: { $sum: "$amount" } } }])
        .toArray(),
    ]);

    return res.json({
      totalDonors,
      totalRequests,
      totalFunding: (funding[0]?.total as number | undefined) ?? 0,
    });
  } catch (error) {
    console.error("getStats error:", error);
    return res.status(500).json({ message: "Failed to load statistics." });
  }
};

type Period = "daily" | "weekly" | "monthly";

const PERIODS: Period[] = ["daily", "weekly", "monthly"];
const BUCKET_COUNT: Record<Period, number> = {
  daily: 14,
  weekly: 12,
  monthly: 12,
};
const UNIT: Record<Period, "day" | "week" | "month"> = {
  daily: "day",
  weekly: "week",
  monthly: "month",
};

// বাংলাদেশ UTC+6 (Daylight Saving নেই), তাই স্থির পার্থক্য ধরা যায়
const OFFSET = 6 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// কোনো সময়ের বাংলাদেশি দিন/সপ্তাহ/মাসের শুরু (সোমবার থেকে সপ্তাহ)
const startOf = (period: Period, date: Date): Date => {
  const s = new Date(date.getTime() + OFFSET);
  let startUtc: number;

  if (period === "monthly") {
    startUtc = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 1);
  } else {
    const day = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
    startUtc = period === "daily" ? day : day - ((s.getUTCDay() + 6) % 7) * DAY;
  }

  return new Date(startUtc - OFFSET);
};

const previous = (period: Period, start: Date): Date => {
  if (period === "daily") return new Date(start.getTime() - DAY);
  if (period === "weekly") return new Date(start.getTime() - 7 * DAY);

  const s = new Date(start.getTime() + OFFSET);
  return new Date(
    Date.UTC(s.getUTCFullYear(), s.getUTCMonth() - 1, 1) - OFFSET,
  );
};

const labelOf = (period: Period, start: Date): string => {
  const s = new Date(start.getTime() + OFFSET);
  const month = MONTHS[s.getUTCMonth()];
  return period === "monthly"
    ? `${month} ${s.getUTCFullYear()}`
    : `${s.getUTCDate()} ${month}`;
};

// GET /api/stats/charts?period=daily
export const getChartData = async (req: Request, res: Response) => {
  try {
    const requested = String(req.query.period ?? "daily") as Period;
    const period: Period = PERIODS.includes(requested) ? requested : "daily";

    // শেষ N টি সময়-খণ্ড (bucket) তৈরি, যাতে খালি দিনও ০ হিসেবে দেখা যায়
    const buckets: Date[] = [];
    let cursor = startOf(period, new Date());
    for (let i = 0; i < BUCKET_COUNT[period]; i++) {
      buckets.unshift(cursor);
      cursor = previous(period, cursor);
    }

    const dateTrunc =
      period === "weekly"
        ? {
            date: "$createdAt",
            unit: UNIT[period],
            timezone: "Asia/Dhaka",
            startOfWeek: "monday",
          }
        : { date: "$createdAt", unit: UNIT[period], timezone: "Asia/Dhaka" };

    const db = await connectDB();
    const collection = db.collection("donationRequests");

    const [rows, statusRows] = await Promise.all([
      collection
        .aggregate([
          { $match: { createdAt: { $gte: buckets[0] } } },
          { $group: { _id: { $dateTrunc: dateTrunc }, count: { $sum: 1 } } },
        ])
        .toArray(),
      collection
        .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
        .toArray(),
    ]);

    const counts = new Map<number, number>();
    for (const r of rows) {
      if (r._id instanceof Date) {
        counts.set(r._id.getTime(), r.count as number);
      }
    }

    const series = buckets.map((b) => ({
      label: labelOf(period, b),
      count: counts.get(b.getTime()) ?? 0,
    }));

    const byStatus: Record<string, number> = {
      pending: 0,
      inprogress: 0,
      done: 0,
      canceled: 0,
    };
    for (const row of statusRows) {
      if (typeof row._id === "string") {
        byStatus[row._id] = row.count as number;
      }
    }

    return res.json({ period, series, byStatus });
  } catch (error) {
    console.error("getChartData error:", error);
    return res.status(500).json({ message: "Failed to load chart data." });
  }
};
