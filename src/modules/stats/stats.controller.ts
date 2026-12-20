import { Request, Response } from "express";
import { getDB } from "../../config/db";

export const getStats = async (_req: Request, res: Response) => {
  const db = getDB();

  const [totalDonors, totalRequests, funding] = await Promise.all([
    db.collection("user").countDocuments({ role: "donor" }),
    db.collection("donationRequests").countDocuments(),
    // ধাপ 10-এ funding তৈরি হলে এখানে স্বয়ংক্রিয়ভাবে যোগফল আসবে
    db
      .collection("fundings")
      .aggregate([{ $group: { _id: null, total: { $sum: "$amount" } } }])
      .toArray(),
  ]);

  res.json({
    totalDonors,
    totalRequests,
    totalFunding: (funding[0]?.total as number | undefined) ?? 0,
  });
};
