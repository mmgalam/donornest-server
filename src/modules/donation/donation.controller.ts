import { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db";
import {
  BLOOD_GROUPS,
  DONATION_STATUSES,
  IDonationRequest,
} from "./donation.interface";

const getDonationsCol = async () =>
  (await connectDB()).collection("donationRequests");

const toObjectId = (id: string) =>
  /^[a-f\d]{24}$/i.test(id) ? new ObjectId(id) : null;

const FIELDS = [
  "recipientName",
  "recipientDistrict",
  "recipientUpazila",
  "hospitalName",
  "fullAddress",
  "bloodGroup",
  "donationDate",
  "donationTime",
  "requestMessage",
] as const;

// ফর্মের তথ্য যাচাই। status বা requester কখনো body থেকে নেওয়া হয় না
const validateFields = (
  body: unknown,
): { data?: Record<string, string>; error?: string } => {
  const data: Record<string, string> = {};
  const input = (body ?? {}) as Record<string, unknown>;

  for (const key of FIELDS) {
    const value = input[key];
    if (typeof value !== "string" || !value.trim()) {
      return { error: `${key} is required.` };
    }
    data[key] = value.trim();
  }

  if (!BLOOD_GROUPS.includes(data.bloodGroup)) {
    return { error: "Invalid blood group." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.donationDate)) {
    return { error: "Invalid date format." };
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.donationTime)) {
    return { error: "Invalid time format." };
  }

  return { data };
};

const getPaging = (req: Request) => {
  const page = Math.max(parseInt(String(req.query.page ?? "1"), 10) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(String(req.query.limit ?? "10"), 10) || 10, 1),
    50,
  );
  return { page, limit };
};

const isOwnerOrAdmin = (req: Request, doc: { requesterEmail: string }) =>
  doc.requesterEmail === req.user!.email || req.user!.role === "admin";

// POST /api/donations
export const createDonation = async (req: Request, res: Response) => {
  try {
    const { data, error } = validateFields(req.body);
    if (error || !data) return res.status(400).json({ message: error });

    const db = await connectDB();
    // requester-এর নাম ও email database থেকে নেওয়া হয়, body থেকে নয়
    const requester = await db
      .collection("user")
      .findOne(
        { email: req.user!.email },
        { projection: { name: 1, email: 1 } },
      );

    if (!requester) {
      return res.status(404).json({ message: "User not found." });
    }

    const now = new Date();
    const doc = {
      requesterName: requester.name as string,
      requesterEmail: requester.email as string,
      ...data,
      status: "pending",
      donorName: null,
      donorEmail: null,
      createdAt: now,
      updatedAt: now,
    } as unknown as IDonationRequest;

    const result = await db.collection("donationRequests").insertOne(doc);
    return res
      .status(201)
      .json({ message: "Donation request created.", id: result.insertedId });
  } catch (error) {
    console.error("createDonation error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// GET /api/donations/my?page=1&limit=10&status=pending
export const getMyDonations = async (req: Request, res: Response) => {
  try {
    const { page, limit } = getPaging(req);
    const filter: Record<string, unknown> = { requesterEmail: req.user!.email };

    const status = String(req.query.status ?? "");
    if ((DONATION_STATUSES as readonly string[]).includes(status)) {
      filter.status = status;
    }

    const col = await getDonationsCol();
    const [requests, total] = await Promise.all([
      col
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      col.countDocuments(filter),
    ]);

    return res.json({
      requests,
      total,
      page,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (error) {
    console.error("getMyDonations error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// GET /api/donations?page=1&limit=10&status=pending  (admin ও volunteer)
export const getAllDonations = async (req: Request, res: Response) => {
  try {
    const { page, limit } = getPaging(req);
    const filter: Record<string, unknown> = {};

    const status = String(req.query.status ?? "");
    if ((DONATION_STATUSES as readonly string[]).includes(status)) {
      filter.status = status;
    }

    const col = await getDonationsCol();
    const [requests, total] = await Promise.all([
      col
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      col.countDocuments(filter),
    ]);

    return res.json({
      requests,
      total,
      page,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (error) {
    console.error("getAllDonations error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// GET /api/donations/:id
export const getDonationById = async (req: Request, res: Response) => {
  try {
    const _id = toObjectId(String(req.params.id));
    if (!_id) return res.status(400).json({ message: "Invalid request ID." });

    const col = await getDonationsCol();
    const doc = await col.findOne({ _id });
    if (!doc) {
      return res.status(404).json({ message: "Donation request not found." });
    }

    return res.json(doc);
  } catch (error) {
    console.error("getDonationById error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// PATCH /api/donations/:id  (শুধু মালিক বা admin, এবং শুধু pending/inprogress অবস্থায়)
export const updateDonation = async (req: Request, res: Response) => {
  try {
    const _id = toObjectId(String(req.params.id));
    if (!_id) return res.status(400).json({ message: "Invalid request ID." });

    const col = await getDonationsCol();
    const doc = await col.findOne({ _id });
    if (!doc) {
      return res.status(404).json({ message: "Donation request not found." });
    }

    if (!isOwnerOrAdmin(req, doc as unknown as { requesterEmail: string })) {
      return res
        .status(403)
        .json({ message: "You do not have permission to edit this request." });
    }

    if (doc.status === "done" || doc.status === "canceled") {
      return res.status(400).json({
        message: "Completed or canceled requests cannot be edited.",
      });
    }

    const { data, error } = validateFields(req.body);
    if (error || !data) return res.status(400).json({ message: error });

    await col.updateOne({ _id }, { $set: { ...data, updatedAt: new Date() } });
    return res.json({ message: "Donation request updated." });
  } catch (error) {
    console.error("updateDonation error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// DELETE /api/donations/:id
export const deleteDonation = async (req: Request, res: Response) => {
  try {
    const _id = toObjectId(String(req.params.id));
    if (!_id) return res.status(400).json({ message: "Invalid request ID." });

    const col = await getDonationsCol();
    const doc = await col.findOne({ _id });
    if (!doc) {
      return res.status(404).json({ message: "Donation request not found." });
    }

    if (!isOwnerOrAdmin(req, doc as unknown as { requesterEmail: string })) {
      return res.status(403).json({
        message: "You do not have permission to delete this request.",
      });
    }

    await col.deleteOne({ _id });
    return res.json({ message: "Donation request deleted." });
  } catch (error) {
    console.error("deleteDonation error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// PATCH /api/donations/:id/status   body: { status: "done" | "canceled" }
// মালিক, admin ও volunteer পারবে। শুধু inprogress থেকে done বা canceled
export const updateDonationStatus = async (req: Request, res: Response) => {
  try {
    const _id = toObjectId(String(req.params.id));
    if (!_id) return res.status(400).json({ message: "Invalid request ID." });

    const { status } = req.body as { status?: string };
    if (status !== "done" && status !== "canceled") {
      return res
        .status(400)
        .json({ message: "Status can only be set to done or canceled." });
    }

    const col = await getDonationsCol();
    const doc = await col.findOne({ _id });
    if (!doc) {
      return res.status(404).json({ message: "Donation request not found." });
    }

    const role = req.user!.role;
    const allowed =
      doc.requesterEmail === req.user!.email ||
      role === "admin" ||
      role === "volunteer";

    if (!allowed) {
      return res.status(403).json({
        message: "You do not have permission to update this status.",
      });
    }

    const result = await col.updateOne(
      { _id, status: "inprogress" },
      { $set: { status, updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) {
      return res.status(400).json({
        message: "Status can only be changed while the request is in progress.",
      });
    }

    return res.json({ message: `Status updated to ${status}.` });
  } catch (error) {
    console.error("updateDonationStatus error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// GET /api/donations/public?page=1&limit=9   (login ছাড়াই, শুধু pending)
export const getPublicDonations = async (req: Request, res: Response) => {
  try {
    const { page, limit } = getPaging(req);
    const filter = { status: "pending" };

    const col = await getDonationsCol();
    const [requests, total] = await Promise.all([
      col
        .find(filter, {
          projection: {
            recipientName: 1,
            recipientDistrict: 1,
            recipientUpazila: 1,
            hospitalName: 1,
            bloodGroup: 1,
            donationDate: 1,
            donationTime: 1,
          },
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      col.countDocuments(filter),
    ]);

    return res.json({
      requests,
      total,
      page,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (error) {
    console.error("getPublicDonations error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// POST /api/donations/:id/donate
// pending থেকে inprogress। donor-এর তথ্য database থেকে নেওয়া হয়
export const donateToRequest = async (req: Request, res: Response) => {
  try {
    const _id = toObjectId(String(req.params.id));
    if (!_id) return res.status(400).json({ message: "Invalid request ID." });

    const db = await connectDB();
    const donor = await db
      .collection("user")
      .findOne(
        { email: req.user!.email },
        { projection: { name: 1, email: 1 } },
      );

    if (!donor) {
      return res.status(404).json({ message: "User not found." });
    }

    const col = db.collection("donationRequests");

    // একটিমাত্র atomic আপডেট: শর্ত না মিললে কিছুই বদলাবে না
    const updated = await col.findOneAndUpdate(
      { _id, status: "pending", requesterEmail: { $ne: donor.email } },
      {
        $set: {
          status: "inprogress",
          donorName: donor.name as string,
          donorEmail: donor.email as string,
          updatedAt: new Date(),
        },
      },
    );

    if (!updated) {
      const doc = await col.findOne({ _id });
      if (!doc) {
        return res.status(404).json({ message: "Donation request not found." });
      }
      if (doc.requesterEmail === donor.email) {
        return res
          .status(400)
          .json({ message: "You cannot donate to your own request." });
      }
      return res
        .status(409)
        .json({ message: "This request is no longer pending." });
    }

    return res.json({ message: "Donation confirmed." });
  } catch (error) {
    console.error("donateToRequest error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};
