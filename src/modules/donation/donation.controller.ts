import { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db";
import {
  BLOOD_GROUPS,
  DONATION_STATUSES,
  IDonationRequest,
} from "./donation.interface";

const donations = () => getDB().collection("donationRequests");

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
      return { error: `${key} দেওয়া আবশ্যক` };
    }
    data[key] = value.trim();
  }

  if (!BLOOD_GROUPS.includes(data.bloodGroup))
    return { error: "Blood group অবৈধ" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.donationDate))
    return { error: "তারিখের ফরম্যাট অবৈধ" };
  if (!/^\d{2}:\d{2}$/.test(data.donationTime))
    return { error: "সময়ের ফরম্যাট অবৈধ" };

  return { data };
};

const getPaging = (req: Request) => {
  const page = Math.max(parseInt(String(req.query.page ?? "1")) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(String(req.query.limit ?? "10")) || 10, 1),
    50,
  );
  return { page, limit };
};

const isOwnerOrAdmin = (req: Request, doc: { requesterEmail: string }) =>
  doc.requesterEmail === req.user!.email || req.user!.role === "admin";

// POST /api/donations
export const createDonation = async (req: Request, res: Response) => {
  const { data, error } = validateFields(req.body);
  if (error || !data) return res.status(400).json({ message: error });

  // requester-এর নাম ও email database থেকে নেওয়া হয়, body থেকে নয়
  const requester = await getDB()
    .collection("user")
    .findOne({ email: req.user!.email }, { projection: { name: 1, email: 1 } });

  if (!requester)
    return res.status(404).json({ message: "User পাওয়া যায়নি" });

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

  const result = await donations().insertOne(doc);
  res
    .status(201)
    .json({ message: "Donation request তৈরি হয়েছে", id: result.insertedId });
};

// GET /api/donations/my?page=1&limit=10&status=pending
export const getMyDonations = async (req: Request, res: Response) => {
  const { page, limit } = getPaging(req);
  const filter: Record<string, unknown> = { requesterEmail: req.user!.email };

  const status = String(req.query.status ?? "");
  if ((DONATION_STATUSES as readonly string[]).includes(status))
    filter.status = status;

  const [requests, total] = await Promise.all([
    donations()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    donations().countDocuments(filter),
  ]);

  res.json({
    requests,
    total,
    page,
    totalPages: Math.max(Math.ceil(total / limit), 1),
  });
};

// GET /api/donations?page=1&limit=10&status=pending  (admin ও volunteer)
export const getAllDonations = async (req: Request, res: Response) => {
  const { page, limit } = getPaging(req);
  const filter: Record<string, unknown> = {};

  const status = String(req.query.status ?? "");
  if ((DONATION_STATUSES as readonly string[]).includes(status))
    filter.status = status;

  const [requests, total] = await Promise.all([
    donations()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    donations().countDocuments(filter),
  ]);

  res.json({
    requests,
    total,
    page,
    totalPages: Math.max(Math.ceil(total / limit), 1),
  });
};

// GET /api/donations/:id
export const getDonationById = async (req: Request, res: Response) => {
  const _id = toObjectId(String(req.params.id));
  if (!_id) return res.status(400).json({ message: "ID অবৈধ" });

  const doc = await donations().findOne({ _id });
  if (!doc) return res.status(404).json({ message: "Request পাওয়া যায়নি" });

  res.json(doc);
};

// PATCH /api/donations/:id  (শুধু মালিক বা admin, এবং শুধু pending/inprogress অবস্থায়)
export const updateDonation = async (req: Request, res: Response) => {
  const _id = toObjectId(String(req.params.id));
  if (!_id) return res.status(400).json({ message: "ID অবৈধ" });

  const doc = await donations().findOne({ _id });
  if (!doc) return res.status(404).json({ message: "Request পাওয়া যায়নি" });

  if (!isOwnerOrAdmin(req, doc as unknown as { requesterEmail: string })) {
    return res
      .status(403)
      .json({ message: "এই request বদলানোর অনুমতি আপনার নেই" });
  }

  if (doc.status === "done" || doc.status === "canceled") {
    return res
      .status(400)
      .json({ message: "সম্পন্ন বা বাতিল request edit করা যায় না" });
  }

  const { data, error } = validateFields(req.body);
  if (error || !data) return res.status(400).json({ message: error });

  await donations().updateOne(
    { _id },
    { $set: { ...data, updatedAt: new Date() } },
  );
  res.json({ message: "Request আপডেট হয়েছে" });
};

// DELETE /api/donations/:id
export const deleteDonation = async (req: Request, res: Response) => {
  const _id = toObjectId(String(req.params.id));
  if (!_id) return res.status(400).json({ message: "ID অবৈধ" });

  const doc = await donations().findOne({ _id });
  if (!doc) return res.status(404).json({ message: "Request পাওয়া যায়নি" });

  if (!isOwnerOrAdmin(req, doc as unknown as { requesterEmail: string })) {
    return res
      .status(403)
      .json({ message: "এই request মোছার অনুমতি আপনার নেই" });
  }

  await donations().deleteOne({ _id });
  res.json({ message: "Request মুছে ফেলা হয়েছে" });
};

// PATCH /api/donations/:id/status   body: { status: "done" | "canceled" }
// মালিক, admin ও volunteer পারবে। শুধু inprogress থেকে done বা canceled
export const updateDonationStatus = async (req: Request, res: Response) => {
  const _id = toObjectId(String(req.params.id));
  if (!_id) return res.status(400).json({ message: "ID অবৈধ" });

  const { status } = req.body as { status?: string };
  if (status !== "done" && status !== "canceled") {
    return res
      .status(400)
      .json({ message: "status শুধু done বা canceled হতে পারে" });
  }

  const doc = await donations().findOne({ _id });
  if (!doc) return res.status(404).json({ message: "Request পাওয়া যায়নি" });

  const role = req.user!.role;
  const allowed =
    doc.requesterEmail === req.user!.email ||
    role === "admin" ||
    role === "volunteer";

  if (!allowed) {
    return res.status(403).json({ message: "status বদলানোর অনুমতি আপনার নেই" });
  }

  if (doc.status !== "inprogress") {
    return res
      .status(400)
      .json({ message: "শুধু inprogress অবস্থায় status বদলানো যায়" });
  }

  await donations().updateOne(
    { _id },
    { $set: { status, updatedAt: new Date() } },
  );
  res.json({ message: `Status এখন ${status}` });
};

// GET /api/donations/public?page=1&limit=9   (login ছাড়াই, শুধু pending)
export const getPublicDonations = async (req: Request, res: Response) => {
  const { page, limit } = getPaging(req);
  const filter = { status: "pending" };

  const [requests, total] = await Promise.all([
    donations()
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
    donations().countDocuments(filter),
  ]);

  res.json({
    requests,
    total,
    page,
    totalPages: Math.max(Math.ceil(total / limit), 1),
  });
};

// POST /api/donations/:id/donate
// pending থেকে inprogress। donor-এর তথ্য database থেকে নেওয়া হয়
export const donateToRequest = async (req: Request, res: Response) => {
  const _id = toObjectId(String(req.params.id));
  if (!_id) return res.status(400).json({ message: "ID অবৈধ" });

  const donor = await getDB()
    .collection("user")
    .findOne({ email: req.user!.email }, { projection: { name: 1, email: 1 } });

  if (!donor) return res.status(404).json({ message: "User পাওয়া যায়নি" });

  // একটিমাত্র atomic আপডেট: শর্ত না মিললে কিছুই বদলাবে না
  const updated = await donations().findOneAndUpdate(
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
    // কেন ব্যর্থ হলো তা বোঝানোর জন্য
    const doc = await donations().findOne({ _id });
    if (!doc) return res.status(404).json({ message: "Request পাওয়া যায়নি" });
    if (doc.requesterEmail === donor.email) {
      return res
        .status(400)
        .json({ message: "নিজের request-এ নিজে donate করা যায় না" });
    }
    return res.status(409).json({ message: "এই request এখন আর pending নেই" });
  }

  res.json({ message: "Donation নিশ্চিত হয়েছে" });
};
