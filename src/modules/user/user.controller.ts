import { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db";

const users = () => getDB().collection("user");

// BetterAuth-এর _id ObjectId বা string, দুটোই সামলানো হলো
const idFilter = (id: string): any =>
  ObjectId.isValid(id)
    ? { $or: [{ _id: new ObjectId(id) }, { _id: id }] }
    : { _id: id };

export const getMe = async (req: Request, res: Response) => {
  const user = await users().findOne(
    { email: req.user!.email },
    {
      projection: {
        name: 1,
        email: 1,
        image: 1,
        bloodGroup: 1,
        district: 1,
        upazila: 1,
        role: 1,
        status: 1,
      },
    },
  );

  if (!user) return res.status(404).json({ message: "User পাওয়া যায়নি" });
  res.json(user);
};

// GET /api/users?status=active&page=1&limit=10
export const getAllUsers = async (req: Request, res: Response) => {
  const page = Math.max(parseInt(String(req.query.page ?? "1")) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(String(req.query.limit ?? "10")) || 10, 1),
    50,
  );
  const status = req.query.status;

  const filter: Record<string, unknown> = {};
  if (status === "active" || status === "blocked") filter.status = status;

  const [data, total] = await Promise.all([
    users()
      .find(filter, {
        projection: {
          name: 1,
          email: 1,
          image: 1,
          role: 1,
          status: 1,
          bloodGroup: 1,
          district: 1,
          upazila: 1,
        },
      })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    users().countDocuments(filter),
  ]);

  res.json({ users: data, total, page, totalPages: Math.ceil(total / limit) });
};

// PATCH /api/users/:id/status   body: { status: "active" | "blocked" }
export const updateUserStatus = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { status } = req.body;

  if (!["active", "blocked"].includes(status)) {
    return res.status(400).json({ message: "status অবৈধ" });
  }

  const target = await users().findOne(idFilter(id));
  if (!target) return res.status(404).json({ message: "User পাওয়া যায়নি" });

  if (target.email === req.user!.email) {
    return res.status(400).json({ message: "নিজের status বদলানো যাবে না" });
  }

  await users().updateOne(idFilter(id), {
    $set: { status, updatedAt: new Date() },
  });
  res.json({ message: `User এখন ${status}` });
};

// PATCH /api/users/:id/role   body: { role: "donor" | "volunteer" | "admin" }
export const updateUserRole = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { role } = req.body;

  if (!["donor", "volunteer", "admin"].includes(role)) {
    return res.status(400).json({ message: "role অবৈধ" });
  }

  const target = await users().findOne(idFilter(id));
  if (!target) return res.status(404).json({ message: "User পাওয়া যায়নি" });

  if (target.email === req.user!.email) {
    return res.status(400).json({ message: "নিজের role বদলানো যাবে না" });
  }

  await users().updateOne(idFilter(id), {
    $set: { role, updatedAt: new Date() },
  });
  res.json({ message: `User এখন ${role}` });
};

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

// PATCH /api/users/me
// শুধু নির্দিষ্ট ফিল্ড বদলানো যাবে। email, role, status কখনো নয়
export const updateMe = async (req: Request, res: Response) => {
  const { name, image, bloodGroup, district, upazila } = req.body;

  const updates: Record<string, string> = {};

  if (typeof name === "string" && name.trim()) updates.name = name.trim();
  if (typeof image === "string" && image.trim()) updates.image = image.trim();
  if (typeof district === "string" && district.trim())
    updates.district = district.trim();
  if (typeof upazila === "string" && upazila.trim())
    updates.upazila = upazila.trim();

  if (bloodGroup !== undefined) {
    if (!BLOOD_GROUPS.includes(bloodGroup)) {
      return res.status(400).json({ message: "Blood group অবৈধ" });
    }
    updates.bloodGroup = bloodGroup;
  }

  if (Object.keys(updates).length === 0) {
    return res
      .status(400)
      .json({ message: "আপডেট করার মতো কিছু পাঠানো হয়নি" });
  }

  const result = await users().updateOne(
    { email: req.user!.email },
    { $set: { ...updates, updatedAt: new Date() } },
  );

  if (result.matchedCount === 0) {
    return res.status(404).json({ message: "User পাওয়া যায়নি" });
  }

  res.json({ message: "Profile আপডেট হয়েছে" });
};

// GET /api/users/search?bloodGroup=A%2B&district=Dhaka&upazila=Savar   (public)
export const searchDonors = async (req: Request, res: Response) => {
  const { bloodGroup, district, upazila } = req.query;

  if (typeof bloodGroup !== "string" || !BLOOD_GROUPS.includes(bloodGroup)) {
    return res.status(400).json({ message: "সঠিক Blood group দিন" });
  }

  const filter: Record<string, unknown> = {
    bloodGroup,
    status: "active",
    role: { $in: ["donor", "volunteer"] },
  };

  if (typeof district === "string" && district.trim())
    filter.district = district.trim();
  if (typeof upazila === "string" && upazila.trim())
    filter.upazila = upazila.trim();

  const donors = await users()
    .find(filter, {
      projection: {
        name: 1,
        email: 1,
        image: 1,
        bloodGroup: 1,
        district: 1,
        upazila: 1,
      },
    })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  res.json({ donors, total: donors.length });
};
